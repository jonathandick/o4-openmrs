// The build report (`<out>/o4-build-report.json`) and the rule that says which module each
// output file belongs to.
//
// Ownership is read from the bundler's own statistics, not from file names. A chunk belongs to
// module M when everything that can make the browser load it leads back to M: the generated
// entry's lazy import of M, code in M's own folder, or library code that itself only sits in
// chunks belonging to M. A chunk that the shell loads, or that two modules can load, is shared
// (null). A file belongs to M when all the chunks it was emitted for belong to M; a source map
// belongs where its file does. Files no chunk emitted (index.html, the shell's copied assets,
// fonts, the PWA manifest) are shared.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { packageOfPath } from './site.ts';
import type { SeamReport } from './seam.ts';
import type { PageEntry } from '../../shell/src/seam/pages-on.ts';
import type { StatsAsset, StatsChunk, StatsJson, StatsModule } from './rspack-types.ts';

export const reportName = 'o4-build-report.json';

export interface ReportFile {
  path: string;
  size: number;
  module: string | null;
}

export interface BuildReport {
  modules: Record<string, string>;
  libraries: Record<string, string>;
  /**
   * Modules the site's list leaves out on purpose, each with its version and the reason. Present
   * only when the list excludes something, so a site without exclusions gets the same report
   * as before.
   */
  excluded?: Record<string, { version: string; reason: string; error?: string }>;
  /**
   * For each built module, and each library the site compiles from source: the exact version of
   * each library its code uses that the app shell does not share, as compiled in. Only for a
   * site whose list has `ownLibraries`.
   */
  moduleLibraries?: Record<string, Record<string, string>>;
  /**
   * Packages underneath those libraries, and underneath the shared libraries, whose version the
   * O3 repository did not lock. Reported, never a failure (see o3-locks.ts).
   */
  notLockedByO3?: { name: string; version: string; under: string }[];
  /** Which shell starts the site: O4's own, or (the comparison build only) O3's app shell. */
  shell?: 'o4' | 'o3';
  /** The folder O4's shell was taken from, when the checks gave one (--stand-in). */
  shellFolder?: string;
  /** True for the comparison build, which holds the real single-spa packages. */
  realSingleSpa?: true;
  /**
   * Every npm package with code in the built files, and its version (a list of versions when
   * the build holds more than one).
   */
  packages?: Record<string, string | string[]>;
  /**
   * The seam (specs/o4-seam.md): the framework version it was made for, the framework names
   * O4's door answers itself, and each replaced O3 file with its fingerprint.
   */
  seam?: SeamReport;
  /**
   * Every page of the site's modules: its module, its rule as the module wrote it (`route` or
   * `routeRegex`), its place and its feature flag. In the order O4's page switch keeps them.
   */
  pages?: PageEntry[];
  /** O4's routes (specs/o4-routes.md): each route's path, package and component. */
  o4Routes: { path: string; package: string; component: string }[];
  /** Each package that O4's own code replaces, and the version of it that is replaced. */
  standIns?: Record<string, string>;
  /** Each replaced package taken from a folder the caller gave (checks only), and the folder. */
  standInFolders?: Record<string, string>;
  /** The most memory the build process used at one time, in bytes. */
  peakMemoryBytes?: number;
  timings: Record<string, number>;
  files: ReportFile[];
}

/**
 * The file a module identifier refers to. Rspack identifiers carry the module type and the
 * loaders in front of the path ("javascript/auto|builtin:swc-loader??...!/a/b.ts"), and CSS
 * extracted from a module is "css|/a/b.scss|0|...". Returns undefined for modules with no file
 * (runtime, shared-module and container modules).
 */
export function resourceOf(identifier: string): string | undefined {
  const afterLoaders = identifier.slice(identifier.lastIndexOf('!') + 1);
  const parts = afterLoaders.split('|');
  const file = parts.find((part) => part.startsWith('/') || /^[A-Za-z]:[\\/]/.test(part));
  if (file === undefined) return undefined;
  const query = file.search(/[?#]/);
  return query === -1 ? file : file.slice(0, query);
}

export interface OwnershipInput {
  chunks: StatsChunk[];
  /** The statistics' module list: each module with the chunks it is in, joined parts nested. */
  modules: StatsModule[];
  /** The site module whose own folder holds this file, if any. */
  moduleOfFile: (file: string) => string | undefined;
  /** The generated entry file. */
  entryFile: string;
  /** What the generated entry imports for each module: start file -> module name. */
  entryImports: Map<string, string>;
}

const shared = '\u0000shared';

/**
 * The same module is named slightly differently in different parts of the statistics: with or
 * without its module type in front ("javascript/esm|"), and a module joined with others (scope
 * hoisting) carries "|<hash>" after its own name. This gives the common part.
 */
export function moduleKey(identifier: string): string {
  return identifier.replace(/^[a-z]+\/[a-z-]+\|/, '').replace(/\|[0-9a-f]{32}$/, '');
}

function chunkKey(chunk: StatsChunk, index: number): string {
  return chunk.id === undefined || chunk.id === null ? `#${String(index)}` : String(chunk.id);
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

/** Chunk id -> the module that owns it, or null when shared. */
export function chunkOwners(input: OwnershipInput): Map<string, string | null> {
  const keys = input.chunks.map(chunkKey);
  const chunksOf = new Map<string, string[]>();
  input.chunks.forEach((chunk, index) => {
    const key = keys[index] ?? '';
    eachModule(chunk.modules, (module) => {
      const id = moduleKey(module.identifier);
      const list = chunksOf.get(id) ?? [];
      if (!list.includes(key)) list.push(key);
      chunksOf.set(id, list);
    });
  });

  // A part of a joined module is in the chunks its joined module is in.
  const addHolders = (module: StatsModule, holders: (string | number)[]): void => {
    const id = moduleKey(module.identifier);
    const list = chunksOf.get(id) ?? [];
    for (const holder of holders) if (!list.includes(String(holder))) list.push(String(holder));
    chunksOf.set(id, list);
    for (const part of module.modules ?? []) {
      if (typeof part.identifier === 'string') addHolders(part, holders);
    }
  };
  for (const module of input.modules) {
    if (typeof module.identifier === 'string' && (module.chunks ?? []).length > 0) {
      addHolders(module, module.chunks ?? []);
    }
  }

  const owners = new Map<string, Set<string>>(keys.map((key) => [key, new Set<string>()]));
  for (let changed = true; changed;) {
    changed = false;
    input.chunks.forEach((chunk, index) => {
      const mine = owners.get(keys[index] ?? '');
      if (mine === undefined) return;
      const before = mine.size;
      const origins = chunk.origins ?? [];
      if (origins.length === 0) mine.add(shared);
      for (const origin of origins) {
        const from = origin.moduleIdentifier;
        const file = from === undefined || from === '' ? undefined : resourceOf(from);
        if (from === undefined || from === '') {
          mine.add(shared); // loaded by the page itself: the entry
        } else if (file === input.entryFile) {
          mine.add(input.entryImports.get(origin.request ?? '') ?? shared);
        } else if (file !== undefined && input.moduleOfFile(file) !== undefined) {
          mine.add(input.moduleOfFile(file) ?? shared);
        } else {
          // Library or framework code: whoever loads the chunks it sits in.
          const holders = chunksOf.get(moduleKey(from)) ?? [];
          if (holders.length === 0) mine.add(shared);
          for (const holder of holders)
            for (const owner of owners.get(holder) ?? []) mine.add(owner);
        }
      }
      if (mine.size !== before) changed = true;
    });
  }

  const result = new Map<string, string | null>();
  for (const [key, set] of owners) {
    const [only] = [...set];
    result.set(key, set.size === 1 && only !== undefined && only !== shared ? only : null);
  }
  return result;
}

/** Output file -> its module, for every file the bundler emitted for a chunk. */
export function fileOwners(
  stats: Pick<StatsJson, 'assets'>,
  owners: Map<string, string | null>,
): Map<string, string | null> {
  const result = new Map<string, string | null>();
  const assets: StatsAsset[] = stats.assets ?? [];
  for (const asset of assets) {
    if (typeof asset.name !== 'string') continue; // a summary entry, not a file
    const chunks = [...(asset.chunks ?? []), ...(asset.auxiliaryChunks ?? [])].filter(
      (id): id is string | number => id !== null,
    );
    if (chunks.length === 0) continue;
    const found = new Set(chunks.map((id) => owners.get(String(id)) ?? null));
    const [only] = [...found];
    result.set(asset.name, found.size === 1 && only !== undefined ? only : null);
  }
  // A source map belongs where the file it maps belongs.
  for (const asset of assets) {
    if (typeof asset.name !== 'string') continue;
    if (!result.has(asset.name) && asset.name.endsWith('.map')) {
      const mapped = result.get(asset.name.slice(0, -'.map'.length));
      if (mapped !== undefined) result.set(asset.name, mapped);
    }
  }
  return result;
}

/** The report's file list: every file on disk, with its size and module (null when shared). */
export function reportFiles(
  onDisk: { path: string; size: number }[],
  owners: Map<string, string | null>,
): ReportFile[] {
  return onDisk
    .filter((file) => file.path !== reportName)
    .map((file) => ({
      path: file.path,
      size: file.size,
      // A source map belongs where the file it maps belongs. (Rspack lists source maps
      // under their file's entry, not as assets of their own.)
      module:
        owners.get(file.path) ??
        (file.path.endsWith('.map') ? owners.get(file.path.slice(0, -'.map'.length)) : undefined) ??
        null,
    }))
    .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
}

/** Stage timings in seconds, rounded to milliseconds, with the total. */
export function timings(stages: [string, number][], totalMs: number): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [stage, ms] of stages) out[stage] = Math.round(ms) / 1000;
  out['total'] = Math.round(totalMs) / 1000;
  return out;
}

export function relativeSlash(from: string, file: string): string {
  return path.relative(from, file).split(path.sep).join('/');
}

/** Where code of a package lies that is not under its own node_modules folder. */
export interface KnownFolder {
  dir: string;
  name: string;
  version: string;
}

/**
 * The name and version of every npm package with code in the built files, read from the bundler's
 * list of compiled files. A file is the package of the nearest node_modules folder above it;
 * folders the build placed itself (local modules, the O4 stand-ins) are named in `known`.
 */
export function packagesInBuild(
  modules: StatsModule[],
  known: KnownFolder[],
): Record<string, string | string[]> {
  const found = new Map<string, Set<string>>();
  const versions = new Map<string, string>();
  const add = (name: string, version: string): void => {
    const set = found.get(name) ?? new Set<string>();
    set.add(version);
    found.set(name, set);
  };
  eachModule(modules, (module) => {
    const file = resourceOf(module.identifier);
    if (file === undefined) return;
    const own = known.find((folder) => file.startsWith(folder.dir + path.sep));
    if (own !== undefined) {
      add(own.name, own.version);
      return;
    }
    const pkg = packageOfPath(file);
    // A folder the build keeps its own files in (.cache) is not a package.
    if (pkg === undefined || pkg.name.startsWith('.')) return;
    let version = versions.get(pkg.dir);
    if (version === undefined) {
      try {
        const raw = JSON.parse(readFileSync(path.join(pkg.dir, 'package.json'), 'utf8')) as {
          version?: unknown;
        };
        version = typeof raw.version === 'string' ? raw.version : 'unknown';
      } catch {
        version = 'unknown';
      }
      versions.set(pkg.dir, version);
    }
    add(pkg.name, version);
  });
  return Object.fromEntries(
    [...found]
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([name, set]) => {
        const list = [...set].sort();
        return [name, list.length === 1 ? (list[0] ?? '') : list] as const;
      }),
  );
}
