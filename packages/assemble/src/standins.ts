// O4's shell package, and the one option for the checks that changes what a build starts with:
//   --stand-in <O4's shell package>=<dir>   the shell is taken from the given folder instead
// (the checks' faulty shells). The folder is copied into the site's own work folder before it is
// compiled, so it finds React where an installed module finds it, in the site's node_modules, and
// so uses the one copy of React the whole app shares.
import { cpSync, existsSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import type { OwnedPackage } from './checks.ts';
import { readPackageJson } from './site.ts';

/** O4's shell package (specs/o4-shell-stage-2.md): where it is in this repo, and its name. */
const repoPackages = path.resolve(import.meta.dirname, '..', '..');
export const o4ShellDir = path.join(repoPackages, 'shell');

export function o4ShellName(): string {
  const file = path.join(o4ShellDir, 'package.json');
  if (!existsSync(file)) throw new Error(`O4's shell package is missing: ${file} does not exist`);
  const name = (JSON.parse(readFileSync(file, 'utf8')) as { name?: unknown }).name;
  if (typeof name !== 'string' || name === '') throw new Error(`${file} has no "name"`);
  return name;
}

export interface StandInOptions {
  /** Packages taken from a folder given by the caller, as "<package>=<folder>": O4's shell. */
  from: Partial<Record<string, string>>;
}

export const noStandIns: StandInOptions = { from: {} };

/** Reads the values of repeated `--stand-in <package>=<folder>` options. */
export function parseStandIns(values: string[]): StandInOptions {
  const from: StandInOptions['from'] = {};
  for (const value of values) {
    const at = value.indexOf('=');
    const name = value.slice(0, at);
    const folder = value.slice(at + 1);
    if (at <= 0 || folder === '') {
      throw new Error(`--stand-in needs <package>=<folder>, not "${value}"`);
    }
    const names: string[] = [o4ShellName()];
    if (!names.includes(name)) {
      throw new Error(`--stand-in names "${name}"; only ${names.join(', ')} can be replaced`);
    }
    if (from[name] !== undefined) throw new Error(`--stand-in names ${name} twice`);
    const dir = path.resolve(folder);
    if (!existsSync(path.join(dir, 'package.json'))) {
      throw new Error(`--stand-in ${name}: ${dir} has no package.json`);
    }
    from[name] = dir;
  }
  return { from };
}

export function copyPackage(from: string, to: string): void {
  rmSync(to, { recursive: true, force: true });
  cpSync(from, to, {
    recursive: true,
    filter: (source) => {
      const name = path.basename(source);
      return (
        source === from ||
        (name !== 'node_modules' &&
          name !== 'dist' &&
          !name.startsWith('.') &&
          !/\.test\.ts$/.test(name))
      );
    },
  });
}

/** The package's own file for a name: what its package.json says, with src/ as the fallback. */
export function entryOf(dir: string, subpath: string): string {
  const pkg = JSON.parse(readFileSync(path.join(dir, 'package.json'), 'utf8')) as {
    main?: string;
    exports?: Record<string, string>;
  };
  const target = pkg.exports?.[subpath] ?? (subpath === '.' ? pkg.main : undefined);
  if (target === undefined) throw new Error(`${dir} gives no file for "${subpath}"`);
  return path.resolve(dir, target);
}

export interface ShellPlan {
  /** For the bundler: an import name or path (exact) and the file it is taken from. */
  aliases: Record<string, string>;
  owned: OwnedPackage[];
  folders: { dir: string; name: string; version: string }[];
  report: { shell: 'o4'; shellFolder?: string };
  /** What the generated entry imports O4's shell by. */
  importName: string;
  log: string[];
}

function ownedFolder(dir: string, listed: string[]): OwnedPackage {
  const pkg = readPackageJson(dir);
  return {
    name: pkg.name,
    dir,
    kind: 'library',
    declared: new Set([
      ...Object.keys(pkg.dependencies),
      ...Object.keys(pkg.peerDependencies),
      ...Object.keys(pkg.optionalDependencies),
    ]),
    listed: new Set(listed),
  };
}

/**
 * Which shell starts the site: O4's. Its folder is copied into the site's own work folder (for
 * the reason placeLocalModules gives), and the generated entry imports it by its package name. With
 * `--stand-in <O4's shell>=<folder>` (checks only) the name is taken from that folder instead,
 * and the real shell stays reachable under its own folder's path, which is how a faulty shell
 * imports it.
 */
export function planShell(workDir: string, options: StandInOptions): ShellPlan {
  const name = o4ShellName();
  const aliases: Record<string, string> = {};
  const target = path.join(workDir, 'shell');
  const real = path.join(target, 'o4');
  copyPackage(o4ShellDir, real);
  const realPkg = readPackageJson(real);
  const owned = [ownedFolder(real, [])];
  const folders = [{ dir: real, name: realPkg.name, version: realPkg.version }];
  const given = options.from[name];
  // A faulty shell names the real one by its folder, which cannot be its own package name.
  aliases[o4ShellDir] = entryOf(real, '.');
  let entry = entryOf(real, '.');
  const log = [`o4-assemble: O4's shell (${realPkg.name} ${realPkg.version}) starts the site`];
  if (given !== undefined) {
    const dir = path.join(target, 'from-folder');
    copyPackage(given, dir);
    const pkg = readPackageJson(dir);
    owned.push(ownedFolder(dir, [realPkg.name]));
    folders.push({ dir, name: pkg.name, version: pkg.version });
    entry = entryOf(dir, '.');
    log.push(`  taken from the folder ${given} (--stand-in, for checks only)`);
  }
  aliases[`${name}$`] = entry;
  return {
    aliases,
    owned,
    folders,
    report: { shell: 'o4', ...(given === undefined ? {} : { shellFolder: given }) },
    importName: name,
    log,
  };
}
