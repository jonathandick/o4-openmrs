// What O3's own lockfiles say, for the part of scenario 16 that is reported and never judged:
// the packages underneath a module's own libraries, and underneath the app shell's shared
// libraries, whose version the O3 repository did not lock.
//
// O3's repositories lock with Yarn (2 or later); this site installs with npm. `lock` fetches
// each repository's lockfile at its pinned commit (refusing a file whose SHA-256 is not the one
// the module list records), works out the packages in the site's own lockfile that sit
// underneath each library and are not in the repository's, and writes them to
// `not-locked-by-o3.json` beside the site's lockfile. The build copies that list into its report.
// It is a list of what differs, not a rule: nothing here fails a build.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import {
  alternativeName,
  readJson,
  type ModuleList,
  type O3Repository,
  type OwnLibrary,
} from './site.ts';

export const notLockedFile = 'not-locked-by-o3.json';

export interface NotLocked {
  name: string;
  version: string;
  under: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function sha256Of(data: string | Buffer): string {
  return createHash('sha256').update(data).digest('hex');
}

// ---------------------------------------------------------------------------------------------
// Yarn's lockfile (version 2 or later): a two-level text format. Only the packages and versions
// it locked are read. Anything that is not that format is refused.

/** package name -> every version the lockfile locked (workspace packages left out). */
export function parseYarnLocked(text: string, where: string): Map<string, Set<string>> {
  if (!/^__metadata:\s*$/m.test(text)) {
    throw new Error(`${where} is not a Yarn 2+ lockfile (it has no __metadata section)`);
  }
  const locked = new Map<string, Set<string>>();
  let version: string | undefined;
  let resolution: string | undefined;
  let first: string | undefined;
  const finish = (): void => {
    if (first === undefined || first === '__metadata') return;
    if (version === undefined || resolution === undefined) {
      throw new Error(`${where}: the entry ${first} has no version or resolution`);
    }
    if (resolution.includes('@workspace:')) return;
    const at = resolution.indexOf('@', resolution.startsWith('@') ? 1 : 0);
    const name = at === -1 ? resolution : resolution.slice(0, at);
    const versions = locked.get(name) ?? new Set<string>();
    versions.add(version);
    locked.set(name, versions);
  };
  const unquote = (value: string): string => {
    const trimmed = value.trim();
    return trimmed.startsWith('"') && trimmed.endsWith('"')
      ? (JSON.parse(trimmed) as string)
      : trimmed;
  };
  for (const [index, line] of text.split('\n').entries()) {
    if (line.trim() === '' || line.trimStart().startsWith('#')) continue;
    const indent = line.length - line.trimStart().length;
    if (indent === 0) {
      if (!line.endsWith(':')) throw new Error(`${where}:${String(index + 1)}: not understood`);
      finish();
      first = unquote(line.slice(0, -1)).split(',')[0]?.trim();
      version = undefined;
      resolution = undefined;
    } else if (indent === 2 && first !== undefined) {
      const colon = line.indexOf(':');
      const key = line.slice(0, colon).trim();
      const value = line.slice(colon + 1);
      if (key === 'version') version = unquote(value);
      else if (key === 'resolution') resolution = unquote(value);
    }
  }
  finish();
  if (locked.size === 0) throw new Error(`${where} locks no packages`);
  return locked;
}

// ---------------------------------------------------------------------------------------------
// The site's own lockfile (npm).

export interface NpmNode {
  name?: string;
  version?: string;
  dependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
}

export type NpmPackages = Record<string, NpmNode>;

function nameOfPath(key: string): string {
  return key.slice(key.lastIndexOf('node_modules/') + 'node_modules/'.length);
}

/** The package a dependency name means for the package at `from`, as Node would find it. */
export function resolveFrom(packages: NpmPackages, from: string, name: string): string | undefined {
  let current = from;
  for (;;) {
    const key = current === '' ? `node_modules/${name}` : `${current}/node_modules/${name}`;
    if (packages[key] !== undefined) return key;
    if (current === '') return undefined;
    const cut = current.lastIndexOf('/node_modules/');
    current = cut === -1 ? '' : current.slice(0, cut);
  }
}

/** Every package underneath the one at `start`, by what it depends on, with its real name. */
export function packagesUnder(
  packages: NpmPackages,
  start: string,
): { name: string; version: string }[] {
  const seen = new Set<string>([start]);
  const queue = [start];
  const found = new Map<string, { name: string; version: string }>();
  while (queue.length > 0) {
    const key = queue.shift() as string;
    const node = packages[key];
    if (node === undefined) continue;
    for (const dep of Object.keys({ ...node.dependencies, ...node.optionalDependencies })) {
      const target = resolveFrom(packages, key, dep);
      if (target === undefined || seen.has(target)) continue;
      seen.add(target);
      const targetNode = packages[target];
      if (targetNode?.version === undefined) continue;
      const name = targetNode.name ?? nameOfPath(target);
      found.set(`${name}@${targetNode.version}`, { name, version: targetNode.version });
      queue.push(target);
    }
  }
  return [...found.values()];
}

function lockedHas(locked: Map<string, Set<string>>, name: string, version: string): boolean {
  return locked.get(name)?.has(version) ?? false;
}

export interface NotLockedInput {
  /** The site's npm lockfile, "packages" part. */
  packages: NpmPackages;
  wanted: OwnLibrary[];
  /** module or library -> its repository's name (a module without one is left out). */
  repositoryOf: Map<string, string>;
  lockedBy: Map<string, Map<string, Set<string>>>;
  /** The shared libraries, and the repository of the app shell. */
  shared: string[];
  sharedRepository: string | undefined;
}

/**
 * The packages underneath each module's own libraries, and underneath the shared libraries, that
 * the O3 repository did not lock at that version. A package counts as locked if the repository
 * locked that version anywhere, so the list errs on the side of saying less.
 */
export function notLockedByO3(input: NotLockedInput): NotLocked[] {
  const { packages } = input;
  const grouped = new Map<
    string,
    { name: string; version: string; under: string; owners: string[] }
  >();
  const add = (name: string, version: string, under: string, owner: string): void => {
    const key = `${name}\u0000${version}\u0000${under}`;
    const entry = grouped.get(key) ?? { name, version, under, owners: [] };
    entry.owners.push(owner);
    grouped.set(key, entry);
  };
  for (const dep of input.wanted) {
    const repository = input.repositoryOf.get(dep.module);
    const locked = repository === undefined ? undefined : input.lockedBy.get(repository);
    if (locked === undefined) continue;
    const top = packages[`node_modules/${dep.name}`];
    const key =
      top?.version === dep.version
        ? `node_modules/${dep.name}`
        : `node_modules/${alternativeName(dep.name, dep.version)}`;
    if (packages[key]?.version !== dep.version) continue;
    for (const below of packagesUnder(packages, key)) {
      if (!lockedHas(locked, below.name, below.version)) {
        add(below.name, below.version, `${dep.name}@${dep.version}`, dep.module);
      }
    }
  }
  const shellLocked =
    input.sharedRepository === undefined ? undefined : input.lockedBy.get(input.sharedRepository);
  const shell = 'node_modules/@openmrs/esm-app-shell';
  if (shellLocked !== undefined) {
    for (const name of input.shared) {
      const key = resolveFrom(packages, shell, name);
      const version = key === undefined ? undefined : packages[key]?.version;
      if (key === undefined || version === undefined) continue;
      for (const below of packagesUnder(packages, key)) {
        if (!lockedHas(shellLocked, below.name, below.version)) {
          add(below.name, below.version, `${name}@${version}`, 'the app shell');
        }
      }
    }
  }
  return [...grouped.values()]
    .map((entry) => ({
      name: entry.name,
      version: entry.version,
      under: `${entry.under} (${[...new Set(entry.owners)].sort().join(', ')})`,
    }))
    .sort(
      (a, b) =>
        a.name.localeCompare(b.name, 'en') ||
        a.version.localeCompare(b.version, 'en') ||
        a.under.localeCompare(b.under, 'en'),
    );
}

// ---------------------------------------------------------------------------------------------
// Fetching, writing and reading.

export function lockfileUrl(repository: O3Repository): string {
  return `https://raw.githubusercontent.com/${repository.github}/${repository.commit}/${repository.lockfile}`;
}

/** One request per lockfile, no second try. A file that is not the one recorded is refused. */
export async function fetchLocked(
  repositories: O3Repository[],
  get: (url: string) => Promise<string> = async (url) => {
    const response = await fetch(url, { signal: AbortSignal.timeout(120_000) });
    if (!response.ok) throw new Error(`GitHub answered ${String(response.status)}`);
    return response.text();
  },
): Promise<Map<string, Map<string, Set<string>>>> {
  const locked = new Map<string, Map<string, Set<string>>>();
  for (const repository of repositories) {
    const url = lockfileUrl(repository);
    let text: string;
    try {
      text = await get(url);
    } catch (error) {
      throw new Error(
        `${url} could not be fetched (${error instanceof Error ? error.message : String(error)}). Locking needs GitHub.`,
        { cause: error },
      );
    }
    const hash = sha256Of(text);
    if (hash !== repository.sha256) {
      throw new Error(
        `${url} is not the file recorded in the module list (SHA-256 ${hash}, recorded ${repository.sha256})`,
      );
    }
    locked.set(repository.name, parseYarnLocked(text, url));
  }
  return locked;
}

export interface NotLockedFile {
  /** Which package-lock.json this list was worked out from. */
  packageLockSha256: string;
  packages: NotLocked[];
}

/** Works out the list from the site's lockfile and O3's, and writes it beside them. */
export async function writeNotLocked(
  siteDir: string,
  list: ModuleList,
  wanted: OwnLibrary[],
  shared: string[],
  log: (line: string) => void,
): Promise<void> {
  const lockText = readFileSync(path.join(siteDir, 'package-lock.json'), 'utf8');
  const parsed = JSON.parse(lockText) as unknown;
  const packages =
    isRecord(parsed) && isRecord(parsed['packages']) ? parsed['packages'] : undefined;
  if (packages === undefined) throw new Error('package-lock.json has no "packages"');
  const lockedBy = await fetchLocked(list.o3Repositories);
  const repositoryOf = new Map(
    list.ownLibraries.flatMap((own) =>
      own.repository === undefined ? [] : ([[own.module, own.repository]] as [string, string][]),
    ),
  );
  const found = notLockedByO3({
    packages: packages as NpmPackages,
    // The libraries the app shell shares are handled on the shared side.
    wanted: wanted.filter((w) => !shared.includes(w.name) && !w.name.startsWith('@openmrs/')),
    repositoryOf,
    lockedBy,
    shared,
    sharedRepository: list.sharedLibrariesFrom,
  });
  const file: NotLockedFile = { packageLockSha256: sha256Of(lockText), packages: found };
  writeFileSync(path.join(siteDir, notLockedFile), `${JSON.stringify(file, null, 2)}\n`);
  log(
    `o4-assemble lock: ${String(found.length)} packages underneath whose version O3 did not lock`,
  );
}

/** The list for the build report. It must have been made from the site's present lockfile. */
export function readNotLocked(siteDir: string): NotLocked[] {
  const file = path.join(siteDir, notLockedFile);
  if (!existsSync(file)) {
    throw new Error(`${file} does not exist. Run npm run site-full:lock to make it.`);
  }
  const raw = readJson(file);
  const lock = readFileSync(path.join(siteDir, 'package-lock.json'));
  if (!isRecord(raw) || !Array.isArray(raw['packages'])) throw new Error(`${file} is not a list`);
  if (raw['packageLockSha256'] !== sha256Of(lock)) {
    throw new Error(
      `${file} was made from another package-lock.json than the site's present one. Run npm run site-full:lock.`,
    );
  }
  return (raw['packages'] as unknown[]).map((entry) => {
    if (
      !isRecord(entry) ||
      typeof entry['name'] !== 'string' ||
      typeof entry['version'] !== 'string' ||
      typeof entry['under'] !== 'string'
    ) {
      throw new Error(`${file}: each entry needs a name, a version and "under"`);
    }
    return { name: entry['name'], version: entry['version'], under: entry['under'] };
  });
}
