// Reading a site: its module list, its build settings, and the modules as installed.
//
// A site is a folder with its own npm project (package.json, package-lock.json, node_modules)
// and a module list, modules.json:
//
//   modules                 package name -> exact version (installed from npm into the site),
//                           or a path to a local folder holding a module's source (absolute, or
//                           relative to the folder that holds the list).
//   o4Packages              O4 packages that replace nothing (specs/o4-routes.md): package name ->
//                           folder (absolute, or relative to the folder that holds the list).
//                           Each becomes a local module of the site, marked as O4.
//   libraries               packages that are not modules but must be compiled with O3's module
//                           rules, each with the reason.
//   undeclaredDependencies  libraries a module imports without declaring them, per module, at
//                           exact versions, each with the reason.
//   ownLibraries            the libraries a module's (or listed library's) code uses that the app
//                           shell does not share, at the exact version the module's own O3
//                           repository locked at its release tag, per module, with the repository
//                           (a name in o3Repositories). Libraries named in undeclaredDependencies
//                           are not repeated here: their entry holds the version.
//   o3Repositories          the O3 repositories behind ownLibraries (and behind the app shell's
//                           shared libraries): GitHub name, release tag, the commit it points to,
//                           and the SHA-256 of the lockfile at that commit. `lock` reads them.
//   sharedLibrariesFrom     the name (in o3Repositories) of the repository that holds the app
//                           shell, whose lockfile decides which packages under the shared
//                           libraries O3 locked.
//   pinned                  libraries held at an exact version, each with the reason. `lock` puts
//                           them in the site's package.json as dependencies and overrides.
//   librariesAsOf           a date and time. `lock` installs every library that is not pinned at
//                           the newest version its range allows that was published by then.
//   pageTitle               the page's title and the name of the "install as app" file (default
//                           "OpenMRS"). Optional. A site may also hold a favicon.ico in its folder,
//                           which is the tab icon (default: O3's).
//   defaultLocale           the language the page starts in for a browser that states none of its
//                           own (default "en"). Optional.
//   release                 the file (relative to the site folder) that holds the release's own
//                           list of modules, `spa-assemble-config.json`. Every module in it must
//                           be built, at its version, or named under `excluded`.
//   excluded                modules the site wants but cannot build yet, each with its version,
//                           the reason and the error. Nothing is built from them. They are
//                           printed on every build and written to the build report, so an
//                           exclusion cannot go unnoticed.
//
// The functions that only look at data are pure, so they can be unit tested without a site.
import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs';
import path from 'node:path';

export const exactVersion = /^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/;

export interface Library {
  name: string;
  reason: string;
}

export interface UndeclaredDependency {
  module: string;
  name: string;
  version: string;
  reason: string;
}

/** One library of one module (or listed library) at the version its O3 repository locked. */
export interface OwnLibrary {
  module: string;
  name: string;
  version: string;
}

/** The libraries of one module, and where the versions come from. */
export interface OwnLibrariesOf {
  module: string;
  /** A name in o3Repositories, or undefined for a module whose repository publishes no lockfile. */
  repository: string | undefined;
  libraries: Record<string, string>;
}

/** An O3 repository whose lockfile decided versions. */
export interface O3Repository {
  name: string;
  /** "owner/name" on GitHub. */
  github: string;
  tag: string;
  commit: string;
  lockfile: string;
  sha256: string;
}

export interface ModuleEntry {
  name: string;
  /** An exact version from npm, or a local folder (made absolute). */
  source: { kind: 'npm'; version: string } | { kind: 'local'; dir: string };
  /** An O4 package: a local module whose routes.json has `o4Routes` (specs/o4-routes.md). */
  o4?: true;
}

/** A module the site wants but leaves out of the build, with the reason on record. */
export interface Excluded {
  name: string;
  version: string;
  reason: string;
  /** The error that led to the exclusion, as the build or the browser reported it. */
  error?: string;
}

export interface ModuleList {
  modules: ModuleEntry[];
  libraries: Library[];
  undeclared: UndeclaredDependency[];
  excluded: Excluded[];
  /** Each module's own libraries (see ownLibraries above), as listed. */
  ownLibraries: OwnLibrariesOf[];
  /** The O3 repositories named by ownLibraries and sharedLibrariesFrom. */
  o3Repositories: O3Repository[];
  sharedLibrariesFrom: string | undefined;
  /** The release's list file, relative to the site folder. */
  release: string | undefined;
  /** The page title the site asks for, if any. */
  pageTitle: string | undefined;
  /** The default language the site asks for, if any. */
  defaultLocale: string | undefined;
  /** Amendment 2, rule 23: the site takes mocked O4 modules (`"allowMocked": true`). */
  allowMocked: boolean;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** A package name as npm allows it, so a typo is caught here and not as a missing file. */
const packageName = /^(@[a-z0-9][a-z0-9._~-]*\/)?[a-z0-9][a-z0-9._~-]*$/;

/**
 * Reads the JSON of a module list. `listDir` is the folder that holds the list, against which
 * relative folders are read. `fallback` supplies the settings (everything except `modules`)
 * when this list leaves them out: a list given with --modules is a variant of the site's own.
 */
export function parseModuleList(
  json: unknown,
  where: string,
  listDir: string,
  fallback?: unknown,
): ModuleList {
  if (!isRecord(json)) throw new Error(`${where}: not a JSON object`);
  const settings = isRecord(fallback) ? { ...fallback, ...json } : json;
  const rawModules = json['modules'];
  if (!isRecord(rawModules) || Object.keys(rawModules).length === 0) {
    throw new Error(
      `${where}: "modules" must map each module's package name to a version or folder`,
    );
  }

  const modules: ModuleEntry[] = [];
  for (const [name, value] of Object.entries(rawModules)) {
    if (!packageName.test(name)) throw new Error(`${where}: "${name}" is not a package name`);
    if (typeof value !== 'string' || value === '') {
      throw new Error(`${where}: ${name} must be an exact version or a folder`);
    }
    if (exactVersion.test(value)) {
      modules.push({ name, source: { kind: 'npm', version: value } });
    } else if (value.startsWith('.') || path.isAbsolute(value)) {
      modules.push({ name, source: { kind: 'local', dir: path.resolve(listDir, value) } });
    } else {
      throw new Error(
        `${where}: ${name} is "${value}". Give an exact version (such as 1.2.3), not a range or ` +
          'tag, or a folder (absolute, or starting with "./" or "../").',
      );
    }
  }

  const rawO4 = settings['o4Packages'];
  if (rawO4 !== undefined) {
    if (!isRecord(rawO4)) throw new Error(`${where}: "o4Packages" must be an object`);
    for (const [name, value] of Object.entries(rawO4)) {
      if (!packageName.test(name)) throw new Error(`${where}: "${name}" is not a package name`);
      if (name in rawModules)
        throw new Error(`${where}: ${name} is both a module and an O4 package`);
      if (typeof value !== 'string' || !(value.startsWith('.') || path.isAbsolute(value))) {
        throw new Error(
          `${where}: o4Packages.${name} must be a folder (absolute, or starting with "./" or "../")`,
        );
      }
      modules.push({
        name,
        source: { kind: 'local', dir: path.resolve(listDir, value) },
        o4: true,
      });
    }
  }

  const libraries: Library[] = [];
  const rawLibraries = settings['libraries'];
  if (rawLibraries !== undefined) {
    if (!isRecord(rawLibraries)) throw new Error(`${where}: "libraries" must be an object`);
    for (const [name, value] of Object.entries(rawLibraries)) {
      const reason = isRecord(value) ? value['reason'] : undefined;
      if (typeof reason !== 'string' || reason.trim() === '') {
        throw new Error(`${where}: libraries.${name} needs a "reason"`);
      }
      if (name in rawModules) throw new Error(`${where}: ${name} is both a module and a library`);
      libraries.push({ name, reason });
    }
  }

  const undeclared: UndeclaredDependency[] = [];
  const rawUndeclared = settings['undeclaredDependencies'];
  if (rawUndeclared !== undefined) {
    if (!isRecord(rawUndeclared)) {
      throw new Error(`${where}: "undeclaredDependencies" must be an object`);
    }
    for (const [module, deps] of Object.entries(rawUndeclared)) {
      if (!isRecord(deps))
        throw new Error(`${where}: undeclaredDependencies.${module} must be an object`);
      for (const [name, value] of Object.entries(deps)) {
        const version = isRecord(value) ? value['version'] : undefined;
        const reason = isRecord(value) ? value['reason'] : undefined;
        if (typeof version !== 'string' || !exactVersion.test(version)) {
          throw new Error(
            `${where}: undeclaredDependencies.${module}.${name} needs an exact "version"`,
          );
        }
        if (typeof reason !== 'string' || reason.trim() === '') {
          throw new Error(`${where}: undeclaredDependencies.${module}.${name} needs a "reason"`);
        }
        undeclared.push({ module, name, version, reason });
      }
    }
  }

  const excluded: Excluded[] = [];
  const rawExcluded = settings['excluded'];
  if (rawExcluded !== undefined) {
    if (!isRecord(rawExcluded)) throw new Error(`${where}: "excluded" must be an object`);
    for (const [name, value] of Object.entries(rawExcluded)) {
      if (!packageName.test(name)) throw new Error(`${where}: "${name}" is not a package name`);
      const version = isRecord(value) ? value['version'] : undefined;
      const reason = isRecord(value) ? value['reason'] : undefined;
      const error = isRecord(value) ? value['error'] : undefined;
      if (typeof version !== 'string' || !exactVersion.test(version)) {
        throw new Error(`${where}: excluded.${name} needs an exact "version"`);
      }
      if (typeof reason !== 'string' || reason.trim() === '') {
        throw new Error(`${where}: excluded.${name} needs a "reason"`);
      }
      if (error !== undefined && typeof error !== 'string') {
        throw new Error(`${where}: excluded.${name}: "error" must be text`);
      }
      if (name in rawModules) {
        throw new Error(`${where}: ${name} is both in "modules" and in "excluded"`);
      }
      excluded.push({ name, version, reason, ...(error === undefined ? {} : { error }) });
    }
  }

  const o3Repositories: O3Repository[] = [];
  const rawRepositories = settings['o3Repositories'];
  if (rawRepositories !== undefined) {
    if (!isRecord(rawRepositories)) throw new Error(`${where}: "o3Repositories" must be an object`);
    for (const [name, value] of Object.entries(rawRepositories)) {
      const field = (key: string): string => {
        const item = isRecord(value) ? value[key] : undefined;
        if (typeof item !== 'string' || item === '') {
          throw new Error(`${where}: o3Repositories.${name} needs "${key}"`);
        }
        return item;
      };
      const commit = field('commit');
      if (!/^[0-9a-f]{40}$/.test(commit)) {
        throw new Error(`${where}: o3Repositories.${name}.commit must be a full commit id`);
      }
      const sha256 = field('sha256');
      if (!/^[0-9a-f]{64}$/.test(sha256)) {
        throw new Error(`${where}: o3Repositories.${name}.sha256 must be a SHA-256`);
      }
      o3Repositories.push({
        name,
        github: field('github'),
        tag: field('tag'),
        commit,
        lockfile: field('lockfile'),
        sha256,
      });
    }
  }

  const ownLibraries: OwnLibrariesOf[] = [];
  const rawOwn = settings['ownLibraries'];
  if (rawOwn !== undefined) {
    if (!isRecord(rawOwn)) throw new Error(`${where}: "ownLibraries" must be an object`);
    for (const [module, value] of Object.entries(rawOwn)) {
      if (!isRecord(value) || !isRecord(value['libraries'])) {
        throw new Error(`${where}: ownLibraries.${module} needs "libraries"`);
      }
      const repository = value['repository'];
      if (repository === undefined) {
        const why = value['reason'];
        if (typeof why !== 'string' || why.trim() === '') {
          throw new Error(
            `${where}: ownLibraries.${module} needs a "repository", or a "reason" why it has none`,
          );
        }
      } else if (
        typeof repository !== 'string' ||
        !o3Repositories.some((r) => r.name === repository)
      ) {
        throw new Error(
          `${where}: ownLibraries.${module}: "repository" must be a name in "o3Repositories"`,
        );
      }
      const libraries: Record<string, string> = {};
      for (const [name, version] of Object.entries(value['libraries'])) {
        if (!packageName.test(name)) throw new Error(`${where}: "${name}" is not a package name`);
        if (typeof version !== 'string' || !exactVersion.test(version)) {
          throw new Error(`${where}: ownLibraries.${module}.${name} needs an exact version`);
        }
        libraries[name] = version;
      }
      ownLibraries.push({
        module,
        repository: typeof repository === 'string' ? repository : undefined,
        libraries,
      });
    }
  }

  const rawShared = settings['sharedLibrariesFrom'];
  if (
    rawShared !== undefined &&
    (typeof rawShared !== 'string' || !o3Repositories.some((r) => r.name === rawShared))
  ) {
    throw new Error(`${where}: "sharedLibrariesFrom" must be a name in "o3Repositories"`);
  }

  const rawRelease = settings['release'];
  if (rawRelease !== undefined && typeof rawRelease !== 'string') {
    throw new Error(`${where}: "release" must be the name of a file`);
  }

  const rawTitle = settings['pageTitle'];
  if (rawTitle !== undefined && (typeof rawTitle !== 'string' || rawTitle.trim() === '')) {
    throw new Error(`${where}: "pageTitle" must be text`);
  }
  const rawLocale = settings['defaultLocale'];
  if (
    rawLocale !== undefined &&
    (typeof rawLocale !== 'string' || !/^[A-Za-z]{2,3}([-_][A-Za-z0-9]{2,8})*$/.test(rawLocale))
  ) {
    throw new Error(`${where}: "defaultLocale" must be a language code such as "fr" or "pt-BR"`);
  }

  const rawAllowMocked = settings['allowMocked'];
  if (rawAllowMocked !== undefined && typeof rawAllowMocked !== 'boolean') {
    throw new Error(`${where}: "allowMocked" must be true or false`);
  }

  return {
    modules,
    libraries,
    undeclared,
    excluded,
    ownLibraries,
    o3Repositories,
    allowMocked: rawAllowMocked === true,
    sharedLibrariesFrom: typeof rawShared === 'string' ? rawShared : undefined,
    release: rawRelease,
    pageTitle: typeof rawTitle === 'string' ? rawTitle : undefined,
    defaultLocale: typeof rawLocale === 'string' ? rawLocale : undefined,
  };
}

/**
 * Every library a built module or listed library uses that the app shell does not share, at the
 * version it gets: its entries under undeclaredDependencies, and its ownLibraries. A library
 * named in both must have the same version in both. Entries of modules that are not built are
 * left out (excluded modules); an entry for a name that is neither built nor excluded is an
 * error that loadSite reports.
 */
export function wantedLibraries(list: ModuleList): OwnLibrary[] {
  const built = new Set([...list.modules.map((m) => m.name), ...list.libraries.map((l) => l.name)]);
  const wanted = new Map<string, OwnLibrary>();
  const add = (entry: OwnLibrary, where: string): void => {
    if (!built.has(entry.module)) return;
    const key = `${entry.module}\u0000${entry.name}`;
    const existing = wanted.get(key);
    if (existing !== undefined && existing.version !== entry.version) {
      throw new Error(
        `${entry.module} has ${entry.name} at ${existing.version} and at ${entry.version} (${where})`,
      );
    }
    wanted.set(key, entry);
  };
  for (const entry of list.undeclared) {
    add(
      { module: entry.module, name: entry.name, version: entry.version },
      'undeclaredDependencies',
    );
  }
  for (const own of list.ownLibraries) {
    for (const [name, version] of Object.entries(own.libraries)) {
      add({ module: own.module, name, version }, 'ownLibraries and undeclaredDependencies');
    }
  }
  return [...wanted.values()].sort(
    (a, b) => a.module.localeCompare(b.module, 'en') || a.name.localeCompare(b.name, 'en'),
  );
}

export function readJson(file: string): unknown {
  return JSON.parse(readFileSync(file, 'utf8')) as unknown;
}

export interface PackageJson {
  name: string;
  version: string;
  main?: string;
  browser?: string;
  types?: string;
  dependencies: Record<string, string>;
  peerDependencies: Record<string, string>;
  optionalDependencies: Record<string, string>;
}

function stringMap(value: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (isRecord(value)) {
    for (const [key, item] of Object.entries(value)) if (typeof item === 'string') out[key] = item;
  }
  return out;
}

export function readPackageJson(dir: string): PackageJson {
  const file = path.join(dir, 'package.json');
  const raw = readJson(file);
  if (!isRecord(raw) || typeof raw['name'] !== 'string' || typeof raw['version'] !== 'string') {
    throw new Error(`${file}: needs a "name" and a "version"`);
  }
  const optional = (key: string): { [k: string]: string } => {
    const value = raw[key];
    return typeof value === 'string' ? { [key]: value } : {};
  };
  return {
    name: raw['name'],
    version: raw['version'],
    ...optional('main'),
    ...optional('browser'),
    ...optional('types'),
    dependencies: stringMap(raw['dependencies']),
    peerDependencies: stringMap(raw['peerDependencies']),
    optionalDependencies: stringMap(raw['optionalDependencies']),
  };
}

/**
 * The file O3's module build exposes as the module's "./start" entry
 * (`@openmrs/rspack-config`: `browser ? main : types`, relative to the package).
 */
export function startFile(pkg: PackageJson): string | undefined {
  return pkg.browser !== undefined ? pkg.main : pkg.types;
}

/** The slug O3's loader uses as the global name of a module (`@openmrs/esm-dynamic-loading`). */
export function slugify(name: string): string {
  return name.replace(/[/\-@]/g, '_');
}

/** A module as found on disk, ready to build. */
export interface SiteModule {
  name: string;
  version: string;
  /** The real folder the module is compiled from (links followed). */
  dir: string;
  /** For a module from a local folder: that folder (`dir` is then its copy inside the site). */
  origin?: string;
  local: boolean;
  /** Absolute path of the module's start file. */
  start: string;
  /** The module's src/routes.json, as O3 reads it. */
  routes: Record<string, unknown>;
  pkg: PackageJson;
  /** An O4 package (specs/o4-routes.md). */
  o4: boolean;
}

export interface SiteLibrary extends Library {
  version: string;
  dir: string;
  pkg: PackageJson;
}

export interface Site {
  dir: string;
  nodeModules: string;
  modules: SiteModule[];
  libraries: SiteLibrary[];
  undeclared: UndeclaredDependency[];
  /** Modules the list leaves out on purpose. Nothing is built from them. */
  excluded: Excluded[];
  /**
   * Entries of undeclaredDependencies whose module is not built (it is excluded). They are
   * ignored, and said so.
   */
  ignoredUndeclared: UndeclaredDependency[];
  /** The release's list file, when the site has one (the full site does; the small one does not). */
  release: string | undefined;
  /**
   * For a module that needs another version of an undeclared library than the one the site
   * installs at its top level: the library, and the folder of the copy installed for it.
   */
  alternatives: { module: string; library: string; version: string; dir: string }[];
  /** Every library each module uses that the shell does not share, with its version. */
  wanted: OwnLibrary[];
  ownLibraries: OwnLibrariesOf[];
  /** The site's own package.json dependencies (what the site asks npm to install). */
  declared: Record<string, string>;
  /** The page title and default language the site asks for, and its own tab icon if it has one. */
  pageTitle: string | undefined;
  defaultLocale: string | undefined;
  favicon: string | undefined;
  /** Amendment 2, rule 23: the site's module list says `"allowMocked": true`. */
  allowMocked: boolean;
}

/** The installed folder of a package, as seen from the site's top level. */
export function installedDir(nodeModules: string, name: string): string | undefined {
  const dir = path.join(nodeModules, ...name.split('/'));
  return existsSync(path.join(dir, 'package.json')) ? realpathSync(dir) : undefined;
}

/**
 * Finds every module and library of a list on disk and checks each is what the list says:
 * the right package at the exact version, with O3's module files.
 */
export function loadSite(siteDir: string, list: ModuleList): Site {
  const dir = realpathSync(siteDir);
  const nodeModules = path.join(dir, 'node_modules');
  const problems: string[] = [];
  if (!existsSync(nodeModules)) {
    throw new Error(`${dir} has no node_modules. Install the site first (npm run site:install).`);
  }
  const sitePkg = readJson(path.join(dir, 'package.json'));
  const declared = stringMap(isRecord(sitePkg) ? sitePkg['dependencies'] : undefined);

  const modules: SiteModule[] = [];
  for (const entry of list.modules) {
    let moduleDir: string | undefined;
    if (entry.source.kind === 'npm') {
      moduleDir = installedDir(nodeModules, entry.name);
      if (moduleDir === undefined) {
        problems.push(`${entry.name} is in the module list but not installed in ${nodeModules}`);
        continue;
      }
      if (declared[entry.name] !== entry.source.version) {
        problems.push(
          `${entry.name}: the module list asks for ${entry.source.version}, the site's package.json for ${String(declared[entry.name])}`,
        );
      }
    } else {
      if (!existsSync(entry.source.dir) || !statSync(entry.source.dir).isDirectory()) {
        problems.push(`${entry.name}: the folder ${entry.source.dir} does not exist`);
        continue;
      }
      moduleDir = realpathSync(entry.source.dir);
    }
    const pkg = readPackageJson(moduleDir);
    if (pkg.name !== entry.name) {
      problems.push(`${moduleDir} holds ${pkg.name}, not ${entry.name}`);
      continue;
    }
    if (entry.source.kind === 'npm' && pkg.version !== entry.source.version) {
      problems.push(
        `${entry.name}: ${entry.source.version} is listed but ${pkg.version} is installed`,
      );
      continue;
    }
    const routesFile = path.join(moduleDir, 'src', 'routes.json');
    if (!existsSync(routesFile)) {
      problems.push(
        `${entry.name}@${pkg.version} has no src/routes.json, so it is not an O3 module or was published without its source`,
      );
      continue;
    }
    const start = startFile(pkg);
    if (start === undefined || !existsSync(path.join(moduleDir, start))) {
      problems.push(
        `${entry.name}@${pkg.version}: its start file (${String(start)}) does not exist`,
      );
      continue;
    }
    const routes = readJson(routesFile);
    if (!isRecord(routes)) {
      problems.push(`${routesFile} is not a JSON object`);
      continue;
    }
    modules.push({
      name: entry.name,
      version: pkg.version,
      dir: moduleDir,
      local: entry.source.kind === 'local',
      start: path.join(moduleDir, start),
      routes,
      pkg,
      o4: entry.o4 === true,
    });
  }

  const libraries: SiteLibrary[] = [];
  for (const library of list.libraries) {
    const libraryDir = installedDir(nodeModules, library.name);
    if (libraryDir === undefined) {
      problems.push(`The library ${library.name} is listed but not installed in ${nodeModules}`);
      continue;
    }
    const pkg = readPackageJson(libraryDir);
    if (declared[library.name] !== pkg.version) {
      problems.push(
        `The library ${library.name} must be a dependency of the site at an exact version (installed: ${pkg.version}, site's package.json: ${String(declared[library.name])})`,
      );
    }
    libraries.push({ ...library, version: pkg.version, dir: libraryDir, pkg });
  }

  const moduleNames = new Set(list.modules.map((m) => m.name));
  const excludedNames = new Set(list.excluded.map((e) => e.name));
  const ignoredUndeclared: UndeclaredDependency[] = [];
  const alternatives: Site['alternatives'] = [];
  for (const dep of list.undeclared) {
    if (!moduleNames.has(dep.module) && !list.libraries.some((l) => l.name === dep.module)) {
      if (excludedNames.has(dep.module)) ignoredUndeclared.push(dep);
      else
        problems.push(
          `undeclaredDependencies names ${dep.module}, which is not in the module list`,
        );
    }
  }
  for (const own of list.ownLibraries) {
    if (
      !moduleNames.has(own.module) &&
      !list.libraries.some((l) => l.name === own.module) &&
      !excludedNames.has(own.module)
    ) {
      problems.push(`ownLibraries names ${own.module}, which is not in the module list`);
    }
  }
  let wanted: OwnLibrary[] = [];
  try {
    wanted = wantedLibraries(list);
  } catch (error) {
    problems.push(error instanceof Error ? error.message : String(error));
  }
  for (const dep of wanted) {
    const topDir = installedDir(nodeModules, dep.name);
    const top = topDir === undefined ? undefined : readPackageJson(topDir).version;
    if (declared[dep.name] === dep.version && top === dep.version) continue;
    // Another version than the one at the site's top level: its own copy, installed under a
    // name made for it, and given only to the module that needs it.
    const alias = alternativeName(dep.name, dep.version);
    const aliasDir = installedDir(nodeModules, alias);
    const installed = aliasDir === undefined ? undefined : readPackageJson(aliasDir).version;
    if (declared[alias] !== `npm:${dep.name}@${dep.version}` || installed !== dep.version) {
      problems.push(
        `${dep.name}@${dep.version} (used by ${dep.module}) is not installed: the site's package.json has ${dep.name} at ${String(declared[dep.name])} and no copy named ${alias} at exactly ${dep.version}. Run npm run site-full:lock after changing the module list.`,
      );
    } else if (aliasDir !== undefined) {
      alternatives.push({
        module: dep.module,
        library: dep.name,
        version: dep.version,
        dir: aliasDir,
      });
    }
  }

  if (list.release !== undefined) {
    problems.push(...releaseProblems(dir, list));
  }

  if (problems.length > 0) {
    throw new Error(`The site cannot be built:\n  - ${problems.join('\n  - ')}`);
  }
  return {
    dir,
    nodeModules,
    modules,
    libraries,
    undeclared: list.undeclared.filter(
      (dep) => moduleNames.has(dep.module) || list.libraries.some((l) => l.name === dep.module),
    ),
    excluded: list.excluded,
    ignoredUndeclared,
    release: list.release,
    alternatives,
    wanted,
    ownLibraries: list.ownLibraries,
    declared,
    pageTitle: list.pageTitle,
    defaultLocale: list.defaultLocale,
    allowMocked: list.allowMocked,
    favicon: existsSync(path.join(dir, 'favicon.ico')) ? path.join(dir, 'favicon.ico') : undefined,
  };
}

/** The name under which a second version of an undeclared library is installed. */
export function alternativeName(library: string, version: string): string {
  return `o4-alt--${library.replace(/^@/, '').replace('/', '-')}--${version}`;
}

/**
 * What is wrong with the list against the release's own list of modules: a module of the
 * release that is neither built at the release's version nor excluded at it, or a core
 * version that is not the app shell's.
 */
export function releaseProblems(siteDir: string, list: ModuleList): string[] {
  const where = list.release ?? '';
  const file = path.resolve(siteDir, where);
  if (!existsSync(file)) return [`the release's list ${file} does not exist`];
  const raw = readJson(file);
  const modules = isRecord(raw) ? raw['frontendModules'] : undefined;
  if (!isRecord(modules)) return [`${file} has no "frontendModules"`];
  const problems: string[] = [];
  const built = new Map<string, string | undefined>(
    list.modules.map((m) => [m.name, m.source.kind === 'npm' ? m.source.version : undefined]),
  );
  const excluded = new Map(list.excluded.map((e) => [e.name, e.version]));
  for (const [name, version] of Object.entries(modules)) {
    if (typeof version !== 'string') continue;
    if (built.has(name)) {
      const got = built.get(name);
      if (got !== undefined && got !== version) {
        problems.push(`${name}: the release has ${version}, the module list builds ${got}`);
      }
    } else if (excluded.has(name)) {
      if (excluded.get(name) !== version) {
        problems.push(
          `${name}: the release has ${version}, the module list excludes ${String(excluded.get(name))}`,
        );
      }
    } else {
      problems.push(
        `${name}@${version} is in the release's list (${where}) but is neither in "modules" nor named under "excluded". Add it to "modules", or exclude it with a version, a reason and the error.`,
      );
    }
  }
  return problems;
}

/** The package name of a bare import request (`@a/b/c` -> `@a/b`, `x/y` -> `x`). */
export function packageOfRequest(request: string): string | undefined {
  if (request.startsWith('.') || request.startsWith('/') || request.includes(':')) return undefined;
  const parts = request.split('/');
  const name = request.startsWith('@') ? parts.slice(0, 2).join('/') : parts[0];
  return name === undefined || name === '' ? undefined : name;
}

/** The package that holds a file inside some node_modules, or undefined. */
export function packageOfPath(file: string): { name: string; dir: string } | undefined {
  const marker = `${path.sep}node_modules${path.sep}`;
  const at = file.lastIndexOf(marker);
  if (at === -1) return undefined;
  const rest = file.slice(at + marker.length).split(path.sep);
  const first = rest[0];
  if (first === undefined) return undefined;
  const name = first.startsWith('@') ? `${first}/${rest[1] ?? ''}` : first;
  return { name, dir: file.slice(0, at + marker.length) + name.split('/').join(path.sep) };
}
