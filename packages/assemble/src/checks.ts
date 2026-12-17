// What the build checks after compiling, from the bundler's statistics. Each returns a list of
// problems in plain words; any problem fails the build.
import { builtinModules } from 'node:module';
import path from 'node:path';
import { resourceOf } from './report.ts';
import type { Compiler, StatsError, StatsModule } from './rspack-types.ts';
import { packageOfPath, packageOfRequest } from './site.ts';

/** A package whose own files are compiled in: a module, a listed library, or a local folder. */
export interface OwnedPackage {
  name: string;
  dir: string;
  kind: 'module' | 'library';
  /** Names it declares in dependencies, peerDependencies or optionalDependencies. */
  declared: Set<string>;
  /** Names the site lists for it in undeclaredDependencies. */
  listed: Set<string>;
}

export function ownerOfFile(file: string, owned: OwnedPackage[]): OwnedPackage | undefined {
  return owned.find((pkg) => {
    if (!file.startsWith(pkg.dir + path.sep)) return false;
    return !file.slice(pkg.dir.length).includes(`${path.sep}node_modules${path.sep}`);
  });
}

/** The package a compiled file belongs to, by name, for messages. */
export function packageNameOfFile(file: string, owned: OwnedPackage[]): string {
  return ownerOfFile(file, owned)?.name ?? packageOfPath(file)?.name ?? file;
}

function eachModule(
  modules: StatsModule[] | undefined,
  visit: (module: StatsModule) => void,
): void {
  for (const module of modules ?? []) {
    // Rspack sums up some kinds (for example "runtime modules") in an entry without an identifier.
    if (typeof module.identifier === 'string') visit(module);
    eachModule(module.modules, visit);
  }
}

const builtins = new Set(builtinModules);

/**
 * Records every import request with the file that made it, as the bundler resolves them. The
 * statistics cannot give this reliably: when Rspack joins modules (scope hoisting) it names the
 * joined module, not the file, as the importer.
 */
export class ImportRecorder {
  readonly requests = new Map<string, Set<string>>();
  /** For each importing file: each request and the file it was resolved to. */
  readonly resolved = new Map<string, Map<string, string>>();

  apply(compiler: Compiler): void {
    compiler.hooks.normalModuleFactory.tap('O4ImportRecorder', (factory) => {
      factory.hooks.beforeResolve.tap('O4ImportRecorder', (data) => {
        const issuer = data.contextInfo.issuer;
        if (issuer !== '') {
          const set = this.requests.get(issuer) ?? new Set<string>();
          set.add(data.request);
          this.requests.set(issuer, set);
        }
        return undefined;
      });
      factory.hooks.afterResolve.tap('O4ImportRecorder', (data) => {
        const issuer = data.contextInfo.issuer;
        const resource = data.createData?.resource;
        if (issuer !== '' && resource !== undefined) {
          const map = this.resolved.get(issuer) ?? new Map<string, string>();
          map.set(data.request, resource);
          this.resolved.set(issuer, map);
        }
        return undefined;
      });
    });
  }
}

/**
 * Libraries a module (or library) imports without declaring them. They work only because
 * something else happens to install them. Each must be declared by the package or listed by
 * the site, with its version, under undeclaredDependencies.
 */
export function undeclaredImports(
  requests: Map<string, Set<string>>,
  owned: OwnedPackage[],
): string[] {
  const found = new Map<string, Set<string>>();
  for (const [issuer, set] of requests) {
    const file = resourceOf(issuer) ?? issuer;
    const owner = ownerOfFile(file, owned);
    if (owner === undefined) continue;
    for (const request of set) {
      // Loaders and queries in front of or after the name ("!!x!y", "y?raw") are not the import.
      const bare = request.slice(request.lastIndexOf('!') + 1).split('?')[0] ?? '';
      const name = packageOfRequest(bare);
      if (name === undefined || builtins.has(name) || name === owner.name) continue;
      if (owner.declared.has(name) || owner.listed.has(name)) continue;
      const key = `${owner.name} imports ${name}`;
      const files = found.get(key) ?? new Set<string>();
      files.add(path.relative(owner.dir, file));
      found.set(key, files);
    }
  }
  return [...found]
    .map(
      ([key, files]) =>
        `${key} without declaring it (in ${[...files].sort().slice(0, 2).join(', ')}). Add it to "undeclaredDependencies" in the module list with an exact version and the reason, and to the site's package.json.`,
    )
    .sort();
}

/**
 * Entries of undeclaredDependencies that no file of their module imports any more. The module
 * stopped using the library, or never did: the entry says it is needed and it is not.
 */
export function staleEntries(
  requests: Map<string, Set<string>>,
  owned: OwnedPackage[],
  entries: { module: string; name: string; version: string }[],
): string[] {
  const used = new Set<string>();
  for (const [issuer, set] of requests) {
    const owner = ownerOfFile(resourceOf(issuer) ?? issuer, owned);
    if (owner === undefined) continue;
    for (const request of set) {
      const name = packageOfRequest(
        request.slice(request.lastIndexOf('!') + 1).split('?')[0] ?? '',
      );
      if (name !== undefined) used.add(`${owner.name}\u0000${name}`);
    }
  }
  return entries
    .filter((entry) => !used.has(`${entry.module}\u0000${entry.name}`))
    .map(
      (entry) =>
        `o4-assemble: STALE entry in undeclaredDependencies: ${entry.module} no longer imports ${entry.name}@${entry.version}. Remove the entry.`,
    )
    .sort();
}

/**
 * Files compiled in from outside the site's own folder and its local module folders: in this
 * repo, the repo's own node_modules, which hold other versions of React and Carbon.
 */
export function filesOutside(modules: StatsModule[], allowed: string[]): string[] {
  const outside = new Set<string>();
  eachModule(modules, (module) => {
    const file = resourceOf(module.identifier);
    if (file !== undefined && !allowed.some((dir) => file.startsWith(dir + path.sep))) {
      outside.add(file);
    }
  });
  return [...outside].sort();
}

/**
 * Packages whose TypeScript or Sass source was compiled with the app shell's generic rules:
 * neither a module, nor a listed library, nor part of O3's core. O3's module build would have
 * compiled them with module rules (CSS modules for Sass), so they must be listed as libraries.
 */
export function unlistedSourcePackages(
  modules: StatsModule[],
  owned: OwnedPackage[],
  core: Set<string>,
): string[] {
  const found = new Set<string>();
  eachModule(modules, (module) => {
    const file = resourceOf(module.identifier);
    if (file === undefined || !/\.(tsx?|s[ac]ss)$/.test(file) || file.endsWith('.d.ts')) return;
    if (ownerOfFile(file, owned) !== undefined) return;
    const pkg = packageOfPath(file);
    if (pkg !== undefined && !core.has(pkg.name)) found.add(pkg.name);
  });
  return [...found]
    .sort()
    .map(
      (name) =>
        `${name} is compiled from TypeScript or Sass source but is neither a module nor a listed library. List it under "libraries" in the module list, with the reason.`,
    );
}

/** Libraries that must be one copy (every module's peer dependencies) found in two folders. */
export function duplicatedPeers(modules: StatsModule[], peers: Set<string>): string[] {
  const dirs = new Map<string, Set<string>>();
  eachModule(modules, (module) => {
    const file = resourceOf(module.identifier);
    const pkg = file === undefined ? undefined : packageOfPath(file);
    if (pkg === undefined || !peers.has(pkg.name)) return;
    const set = dirs.get(pkg.name) ?? new Set<string>();
    set.add(pkg.dir);
    dirs.set(pkg.name, set);
  });
  return [...dirs]
    .filter(([, set]) => set.size > 1)
    .map(
      ([name, set]) =>
        `${name} is compiled in from ${String(set.size)} different installed copies (${[...set].join(', ')}); modules expect one shared copy. Pin it in the site's package.json "overrides".`,
    );
}

/**
 * The bundler's errors, each led by the package whose file caused it. Rspack's own message
 * names a file path; a site maintainer needs the module's name.
 */
export function describeErrors(errors: StatsError[], owned: OwnedPackage[]): string[] {
  return errors.map((error) => {
    const file =
      error.moduleIdentifier === undefined ? undefined : resourceOf(error.moduleIdentifier);
    // The list of names that do exist can run to hundreds; the missing name is what matters.
    const message = error.message.replace(/\s*\(possible exports:[^)]*\)/g, '').trim();
    if (file === undefined) return message;
    const name = packageNameOfFile(file, owned);
    const missing = /export '([^']+)'[^\n]* was not found in '([^']+)'/.exec(message);
    const headline =
      missing === null
        ? `${name}: build error`
        : `${name} imports "${String(missing[1])}" from ${String(missing[2])}, which does not export it`;
    return `${headline}\n    file: ${file}\n    ${message.split('\n').join('\n    ')}`;
  });
}

export interface CompiledLibraries {
  /** For each module and listed library: each library its code imports, and its version. */
  record: Record<string, Record<string, string>>;
  problems: string[];
}

/**
 * The libraries each module's (and listed library's) own files import that the app shell does
 * not share, with the version of the copy each one was resolved to: what is compiled in.
 * `versionOf` reads the name and version of the package in a folder.
 */
export function compiledLibraries(
  resolved: Map<string, Map<string, string>>,
  owned: OwnedPackage[],
  shared: Set<string>,
  versionOf: (dir: string) => { name: string; version: string } | undefined,
): CompiledLibraries {
  const record: Record<string, Record<string, string>> = {};
  const problems: string[] = [];
  for (const pkg of owned) record[pkg.name] = {};
  for (const [issuer, requests] of resolved) {
    const file = resourceOf(issuer) ?? issuer;
    const owner = ownerOfFile(file, owned);
    if (owner === undefined) continue;
    const mine = record[owner.name] ?? {};
    for (const [request, resource] of requests) {
      const bare = request.slice(request.lastIndexOf('!') + 1).split('?')[0] ?? '';
      const name = packageOfRequest(bare);
      if (
        name === undefined ||
        builtins.has(name) ||
        name === owner.name ||
        name.startsWith('@openmrs/') ||
        shared.has(name)
      ) {
        continue;
      }
      const where = packageOfPath(resourceOf(resource) ?? resource);
      const found = where === undefined ? undefined : versionOf(where.dir);
      if (found === undefined || found.name !== name) {
        problems.push(
          `${owner.name}: its import of ${name} (in ${path.relative(owner.dir, file)}) was resolved to ${resource}, which is not a copy of ${name}`,
        );
        continue;
      }
      const before = mine[name];
      if (before !== undefined && before !== found.version) {
        problems.push(
          `${owner.name}: ${name} is compiled in at ${before} and at ${found.version} (in ${path.relative(owner.dir, file)})`,
        );
      }
      mine[name] = found.version;
    }
    record[owner.name] = mine;
  }
  return { record, problems };
}

/**
 * Scenario 16: the version compiled into each module must be the version the site's list gives
 * for it (its undeclaredDependencies entry or its ownLibraries). A library a module uses that
 * the list gives no version for is a problem too: every library has a version on record.
 */
export function libraryVersionProblems(
  record: Record<string, Record<string, string>>,
  wanted: { module: string; name: string; version: string }[],
): string[] {
  const problems: string[] = [];
  const listed = new Map(wanted.map((w) => [`${w.module}\u0000${w.name}`, w.version]));
  for (const [owner, libraries] of Object.entries(record)) {
    for (const [name, version] of Object.entries(libraries)) {
      const want = listed.get(`${owner}\u0000${name}`);
      if (want === undefined) {
        problems.push(
          `${owner} uses ${name} (compiled in at ${version}), and the module list gives no version for it. Add it to "ownLibraries" (the version its repository locked at release) or, if the module does not declare it, to "undeclaredDependencies".`,
        );
      } else if (want !== version) {
        problems.push(
          `${owner}: ${name} is compiled in at ${version}, but the module list says ${want}`,
        );
      }
    }
  }
  return problems.sort();
}
