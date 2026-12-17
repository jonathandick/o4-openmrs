// `o4-assemble lock`: works out a site's package.json and package-lock.json from its module list.
//
// The module list says what the site is made of (`modules`, `libraries`, `undeclaredDependencies`,
// `pinned`, `release`) and as of when (`librariesAsOf`). This writes the one package.json that
// follows from it, then the lockfile: every package the site installs, apart from those in
// `pinned`, at the newest version its range allows that had been published by the date (npm's
// own `--before`). Nothing else decides which versions an install picks, so running it again
// gives the same lockfile.
//
// Run it only when the module list, `pinned` or `librariesAsOf` change. The build checks that
// package.json agrees with the list and says to run it when it does not.
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  alternativeName,
  exactVersion,
  parseModuleList,
  readJson,
  wantedLibraries,
} from './site.ts';
import { writeNotLocked } from './o3-locks.ts';

export interface Pin {
  version: string;
  reason: string;
}

const registry = 'https://registry.npmjs.org/';
const dateAndTime = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function readPins(raw: unknown, where: string): Record<string, Pin> {
  const pins: Record<string, Pin> = {};
  if (raw === undefined) return pins;
  if (!isRecord(raw)) throw new Error(`${where}: "pinned" must be an object`);
  for (const [name, value] of Object.entries(raw)) {
    const version = isRecord(value) ? value['version'] : undefined;
    const reason = isRecord(value) ? value['reason'] : undefined;
    if (typeof version !== 'string' || !exactVersion.test(version)) {
      throw new Error(`${where}: pinned.${name} needs an exact "version"`);
    }
    if (typeof reason !== 'string' || reason.trim() === '') {
      throw new Error(`${where}: pinned.${name} needs a "reason"`);
    }
    pins[name] = { version, reason };
  }
  return pins;
}

export function readAsOf(raw: unknown, where: string): Date {
  if (typeof raw !== 'string' || !dateAndTime.test(raw) || Number.isNaN(Date.parse(raw))) {
    throw new Error(
      `${where}: "librariesAsOf" must be a date and time such as 2026-10-20T18:38:44Z, not ${JSON.stringify(raw)}`,
    );
  }
  return new Date(raw);
}

/**
 * The dependencies of the site's package.json. Every module and library at its exact version,
 * every pinned library, the app shell and `openmrs` at the release's core version, and the
 * libraries modules use without declaring them: at the version most of their modules need as
 * the site's own, and any other version under a name of its own (see alternativeName).
 */
export function siteDependencies(
  list: ReturnType<typeof parseModuleList>,
  pins: Record<string, Pin>,
  coreVersion: string,
): Record<string, string> {
  const dependencies: Record<string, string> = {};
  const set = (name: string, spec: string, why: string): void => {
    const existing = dependencies[name];
    if (existing !== undefined && existing !== spec) {
      throw new Error(`${name} would be ${existing} and ${spec} (${why})`);
    }
    dependencies[name] = spec;
  };
  for (const module of list.modules) {
    if (module.source.kind === 'npm') set(module.name, module.source.version, 'modules');
  }
  for (const [name, pin] of Object.entries(pins)) set(name, pin.version, 'pinned');
  for (const library of list.libraries) {
    if (!(library.name in pins)) {
      throw new Error(`The library ${library.name} must be in "pinned", which gives its version`);
    }
  }
  set('@openmrs/esm-app-shell', coreVersion, 'the release');
  set('openmrs', coreVersion, 'the release');

  // The libraries each built module uses that the app shell does not share (its undeclared
  // libraries and its ownLibraries), each at the version its own O3 repository locked.
  const wanted = new Map<string, Map<string, number>>();
  for (const entry of wantedLibraries(list)) {
    const versions = wanted.get(entry.name) ?? new Map<string, number>();
    versions.set(entry.version, (versions.get(entry.version) ?? 0) + 1);
    wanted.set(entry.name, versions);
  }
  for (const [name, versions] of wanted) {
    const already = dependencies[name];
    // The site's own copy: the version it already has, or else the one most modules need
    // (the lower version when equal).
    const top =
      already ??
      [...versions].sort(([va, ca], [vb, cb]) => cb - ca || va.localeCompare(vb, 'en'))[0]?.[0];
    if (top === undefined) continue;
    dependencies[name] = top;
    for (const version of versions.keys()) {
      if (version !== top) set(alternativeName(name, version), `npm:${name}@${version}`, 'copy');
    }
  }
  return Object.fromEntries(
    Object.entries(dependencies).sort(([a], [b]) => a.localeCompare(b, 'en')),
  );
}

function npm(args: string[], cwd: string, log: (line: string) => void): void {
  log(`o4-assemble lock: npm ${args.join(' ')}`);
  const result = spawnSync('npm', args, {
    cwd,
    stdio: ['ignore', 'inherit', 'inherit'],
    env: { ...process.env, IBM_TELEMETRY_DISABLED: 'true' },
  });
  if (result.status !== 0)
    throw new Error(`npm ${args[0] ?? ''} failed (exit ${String(result.status)})`);
}

/** When a version was published, from the registry (through npm, so a proxy setting applies). */
function publishedAt(name: string, version: string): Date {
  const result = spawnSync('npm', ['view', name, 'time', '--json', `--registry=${registry}`], {
    encoding: 'utf8',
    maxBuffer: 256 * 1024 * 1024,
  });
  if (result.status !== 0) {
    throw new Error(`the registry could not be asked about ${name}: ${result.stderr.trim()}`);
  }
  const times = JSON.parse(result.stdout) as Record<string, string>;
  const when = times[version];
  if (typeof when !== 'string') throw new Error(`pinned ${name}@${version} is not on the registry`);
  return new Date(when);
}

export async function lock(
  siteDirArg: string,
  log: (line: string) => void = console.log,
): Promise<void> {
  const siteDir = path.resolve(siteDirArg);
  const listFile = path.join(siteDir, 'modules.json');
  const raw = readJson(listFile);
  if (!isRecord(raw)) throw new Error(`${listFile}: not a JSON object`);
  const list = parseModuleList(raw, listFile, siteDir);
  const pins = readPins(raw['pinned'], listFile);
  const asOf = readAsOf(raw['librariesAsOf'], listFile);
  if (list.release === undefined) throw new Error(`${listFile}: needs a "release" file`);
  const release = readJson(path.join(siteDir, list.release));
  const coreVersion = isRecord(release) ? release['coreVersion'] : undefined;
  if (typeof coreVersion !== 'string' || !exactVersion.test(coreVersion)) {
    throw new Error(`${list.release} has no "coreVersion"`);
  }

  const dependencies = siteDependencies(list, pins, coreVersion);
  const manifestFile = path.join(siteDir, 'package.json');
  const previous = existsSync(manifestFile) ? readJson(manifestFile) : {};
  const keep = isRecord(previous) ? previous : {};
  const manifest = (deps: Record<string, string>, overrides: Record<string, string>) => ({
    name: typeof keep['name'] === 'string' ? keep['name'] : path.basename(siteDir),
    version: '0.0.0',
    private: true,
    description:
      typeof keep['description'] === 'string'
        ? keep['description']
        : 'Written by `o4-assemble lock` from modules.json. Do not edit: it is remade.',
    dependencies: deps,
    overrides,
  });

  // A pinned version published after the date cannot be installed with --before: npm refuses
  // it. Such pins are added in a second pass that keeps everything the first pass locked.
  const early: Record<string, string> = {};
  const late: Record<string, string> = {};
  for (const [name, pin] of Object.entries(pins)) {
    (publishedAt(name, pin.version) <= asOf ? early : late)[name] = pin.version;
  }
  const split = (names: Set<string>): Record<string, string> =>
    Object.fromEntries(Object.entries(dependencies).filter(([name]) => !names.has(name)));
  const lateNames = new Set(Object.keys(late));
  const overridesOf = (only: Record<string, string>): Record<string, string> =>
    Object.fromEntries(Object.entries(only).sort(([a], [b]) => a.localeCompare(b, 'en')));

  // The lockfile is worked out in an empty folder, so nothing already installed in the site
  // (npm keeps a hidden lockfile there) can decide a version.
  const work = mkdtempSync(path.join(tmpdir(), 'o4-lock-'));
  const lockFile = path.join(siteDir, 'package-lock.json');
  const workLock = path.join(work, 'package-lock.json');
  const flags = ['--ignore-scripts', '--no-audit', '--no-fund', `--registry=${registry}`];
  try {
    mkdirSync(work, { recursive: true });
    const first = manifest(split(lateNames), overridesOf(early));
    writeFileSync(path.join(work, 'package.json'), `${JSON.stringify(first, null, 2)}\n`);
    npm(['install', '--package-lock-only', `--before=${asOf.toISOString()}`, ...flags], work, log);
    if (lateNames.size > 0) {
      log(
        `o4-assemble lock: pinned after ${asOf.toISOString()}, added in a second pass: ${[...lateNames].join(', ')}`,
      );
      writeFileSync(
        path.join(work, 'package.json'),
        `${JSON.stringify(manifest(dependencies, overridesOf({ ...early, ...late })), null, 2)}\n`,
      );
      npm(['install', '--package-lock-only', ...flags], work, log);
    }
    if (!existsSync(workLock)) throw new Error('npm wrote no package-lock.json');
    writeFileSync(
      manifestFile,
      `${JSON.stringify(manifest(dependencies, overridesOf({ ...early, ...late })), null, 2)}\n`,
    );
    copyFileSync(workLock, lockFile);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
  const count = Object.keys((readJson(lockFile) as { packages: object }).packages).length - 1;
  log(`o4-assemble lock: ${String(count)} packages, as of ${asOf.toISOString()}`);

  // Scenario 16: the packages underneath the modules' own libraries and the shared libraries
  // whose version O3 did not lock, worked out from the lockfile just written.
  if (list.ownLibraries.length > 0) {
    const shellList = path.join(
      siteDir,
      'node_modules',
      '@openmrs',
      'esm-app-shell',
      'dependencies.json',
    );
    if (!existsSync(shellList)) {
      throw new Error(
        `${shellList} does not exist. Install the site first (npm run site-full:install).`,
      );
    }
    const shellDeps = readJson(shellList);
    const shared = Array.isArray(shellDeps)
      ? [
          ...new Set(
            (shellDeps as unknown[]).flatMap((entry) => {
              if (typeof entry !== 'string') return [];
              const parts = entry.split('/');
              return [entry.startsWith('@') ? parts.slice(0, 2).join('/') : (parts[0] ?? entry)];
            }),
          ),
        ]
      : [];
    await writeNotLocked(siteDir, list, wantedLibraries(list), shared, log);
  }
}
