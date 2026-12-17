// The two O4 packages that stand in for `single-spa` and `single-spa-react`
// (specs/no-single-spa-stage-1.md, "Contract: what the build side provides").
//
// Every build points O3's imports of the two packages (and of `single-spa-react/parcel`) at the
// O4 packages, by a setting of the bundler's own resolver (an alias). No O3 file is edited.
// The two checks-only options change this:
//   --real-single-spa            no alias: the real packages, for the comparison build
//   --stand-in <package>=<dir>   that package is taken from the given folder instead
//
// The O4 packages are copied into the site's own work folder before they are compiled, for the
// reason placeLocalModules gives: there they find React where an installed module finds it, in
// the site's node_modules, and so use the one copy of React the whole app shares.
import { cpSync, existsSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import type { OwnedPackage } from './checks.ts';
import { siteRequire } from './config.ts';
import { readPackageJson, slugify, type Site } from './site.ts';

export const replaceable = ['single-spa', 'single-spa-react'] as const;
export type Replaceable = (typeof replaceable)[number];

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
  /**
   * Build the comparison build: the real single-spa packages, and O3's own app shell (the only
   * build that opens a file of it).
   */
  real: boolean;
  /**
   * Packages taken from a folder given by the caller, as "<package>=<folder>": single-spa,
   * single-spa-react, or O4's shell package (for the checks' faulty shells).
   */
  from: Partial<Record<string, string>>;
}

export const noStandIns: StandInOptions = { real: false, from: {} };

/** Reads the values of repeated `--stand-in <package>=<folder>` options. */
export function parseStandIns(values: string[], real: boolean): StandInOptions {
  if (real && values.length > 0) {
    throw new Error('--real-single-spa and --stand-in cannot be used together');
  }
  const from: StandInOptions['from'] = {};
  for (const value of values) {
    const at = value.indexOf('=');
    const name = value.slice(0, at);
    const folder = value.slice(at + 1);
    if (at <= 0 || folder === '') {
      throw new Error(`--stand-in needs <package>=<folder>, not "${value}"`);
    }
    const names: string[] = [...replaceable, o4ShellName()];
    if (!names.includes(name)) {
      throw new Error(`--stand-in names "${name}"; only ${names.join(', ')} can be replaced`);
    }
    const key = name;
    if (from[key] !== undefined) throw new Error(`--stand-in names ${name} twice`);
    const dir = path.resolve(folder);
    if (!existsSync(path.join(dir, 'package.json'))) {
      throw new Error(`--stand-in ${name}: ${dir} has no package.json`);
    }
    from[key] = dir;
  }
  return { real, from };
}

/** Where the O4 packages are in this repo. */
export const o4Packages: Record<Replaceable, string> = {
  'single-spa': path.join(repoPackages, 'standin-single-spa'),
  'single-spa-react': path.join(repoPackages, 'standin-single-spa-react'),
};

export interface StandInPlan {
  /** For the bundler: an import name (exact) and the file it is taken from. */
  aliases: Record<string, string>;
  /** Folders of code compiled in for the stand-ins, as owned packages for the build's checks. */
  owned: OwnedPackage[];
  /** What is in the build report. */
  report: {
    realSingleSpa?: true;
    /** Each replaced package and the version of it that is replaced. */
    standIns?: Record<string, string>;
    /** Each package taken from a folder the caller gave, and the folder. */
    standInFolders?: Record<string, string>;
  };
  /** The name and version of each folder that holds stand-in code, for the list of packages. */
  folders: { dir: string; name: string; version: string }[];
  log: string[];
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

export function installedVersion(site: Site, name: string): string {
  const file = siteRequire(site).resolve(`${name}/package.json`);
  return readPackageJson(path.dirname(file)).version;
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

export function planStandIns(site: Site, workDir: string, options: StandInOptions): StandInPlan {
  if (options.real) {
    return {
      aliases: {},
      owned: [],
      report: { realSingleSpa: true },
      folders: [],
      log: ['o4-assemble: COMPARISON BUILD: the real single-spa and single-spa-react are used'],
    };
  }
  const aliases: Record<string, string> = {};
  const owned: OwnedPackage[] = [];
  const folders: StandInPlan['folders'] = [];
  const log: string[] = [];
  const standIns: Record<string, string> = {};
  const standInFolders: Record<string, string> = {};
  const target = path.join(workDir, 'standins');

  // The O4 packages themselves, always, so that a replacement folder can import them by name.
  const own = {} as Record<Replaceable, { dir: string; name: string; version: string }>;
  for (const name of replaceable) {
    const dir = path.join(target, slugify(name));
    copyPackage(o4Packages[name], dir);
    const pkg = readPackageJson(dir);
    own[name] = { dir, name: pkg.name, version: pkg.version };
    owned.push({
      name: pkg.name,
      dir,
      kind: 'library',
      declared: new Set([
        ...Object.keys(pkg.dependencies),
        ...Object.keys(pkg.peerDependencies),
        ...Object.keys(pkg.optionalDependencies),
      ]),
      listed: new Set(),
    });
    folders.push(own[name]);
    aliases[`${pkg.name}$`] = entryOf(dir, '.');
  }

  for (const name of replaceable) {
    standIns[name] = installedVersion(site, name);
    const given = options.from[name];
    if (given === undefined) {
      const dir = own[name].dir;
      aliases[`${name}$`] = entryOf(dir, '.');
      if (name === 'single-spa-react')
        aliases['single-spa-react/parcel$'] = entryOf(dir, './parcel');
      log.push(`  ${name} ${standIns[name]} -> ${own[name].name}`);
    } else {
      const dir = path.join(target, `from-${slugify(name)}`);
      copyPackage(given, dir);
      const pkg = readPackageJson(dir);
      owned.push({
        name: pkg.name,
        dir,
        kind: 'library',
        declared: new Set([...Object.keys(pkg.dependencies), ...Object.keys(pkg.peerDependencies)]),
        listed: new Set([own[name].name]),
      });
      folders.push({ dir, name: pkg.name, version: pkg.version });
      aliases[`${name}$`] = entryOf(dir, '.');
      if (name === 'single-spa-react') {
        const parcel = path.join(dir, 'parcel.js');
        aliases['single-spa-react/parcel$'] = existsSync(parcel)
          ? parcel
          : entryOf(own[name].dir, './parcel');
      }
      standInFolders[name] = given;
      log.push(`  ${name} ${standIns[name]} -> the folder ${given} (--stand-in, for checks only)`);
    }
  }
  return {
    aliases,
    owned,
    report: {
      standIns,
      ...(Object.keys(standInFolders).length === 0 ? {} : { standInFolders }),
    },
    folders,
    log: ['o4-assemble: single-spa and single-spa-react are taken from O4 packages:', ...log],
  };
}

export interface ShellPlan {
  /** For the bundler: an import name or path (exact) and the file it is taken from. */
  aliases: Record<string, string>;
  owned: OwnedPackage[];
  folders: { dir: string; name: string; version: string }[];
  report: { shell: 'o4' | 'o3'; shellFolder?: string };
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
 * Which shell starts the site. The comparison build keeps O3's. Every other build starts with
 * O4's: its folder is copied into the site's own work folder (for the reason placeLocalModules
 * gives), and the generated entry imports it by its package name. With
 * `--stand-in <O4's shell>=<folder>` (checks only) the name is taken from that folder instead,
 * and the real shell stays reachable under its own folder's path, which is how a faulty shell
 * imports it.
 */
export function planShell(workDir: string, options: StandInOptions): ShellPlan {
  const name = o4ShellName();
  if (options.real) {
    return {
      aliases: {},
      owned: [],
      folders: [],
      report: { shell: 'o3' },
      importName: name,
      log: ["o4-assemble: COMPARISON BUILD: O3's own app shell starts the site"],
    };
  }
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
