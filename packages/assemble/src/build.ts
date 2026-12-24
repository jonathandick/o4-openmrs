// `o4-assemble build`: one site, one application.
import {
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  realpathSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import {
  compiledLibraries,
  describeErrors,
  duplicatedPeers,
  ImportRecorder,
  filesOutside,
  libraryVersionProblems,
  staleEntries,
  undeclaredImports,
  unlistedSourcePackages,
  type OwnedPackage,
} from './checks.ts';
import { noStandIns, planShell, type StandInOptions } from './standins.ts';
import { planSeam, readSeamList, seamRefusals } from './seam.ts';
import { pageList } from '../../shell/src/seam/pages-on.ts';
import { loadRspack, siteRequire } from './config.ts';
import { apiUrl, composeO4Config, publicPath, sharedLibraries } from './o4-config.ts';
import { entrySource, routesRegistry, type EntryModule } from './entry.ts';
import {
  declaredRoutes,
  describeMissingScreen,
  generatedSource,
  refusalsBeforeCompiling,
  routeTable,
  type ActiveWhen,
  type O3Page,
} from './o4-routes.ts';
import {
  backendCallProblems,
  contractOf,
  contractProblems,
  declaredPieces,
  mockedOf,
  mockedProblems,
  mockFolder,
  moduleFiles,
  planBackend,
  ruleProblems,
  type O4ModuleReport,
} from './o4-modules.ts';
import { readNotLocked } from './o3-locks.ts';
import { spaPath } from './serve.ts';
import {
  chunkOwners,
  resourceOf,
  fileOwners,
  relativeSlash,
  packagesInBuild,
  reportFiles,
  reportName,
  timings,
  type BuildReport,
} from './report.ts';
import type { RspackApi, RspackConfig, Stats, StatsJson } from './rspack-types.ts';
import {
  loadSite,
  parseModuleList,
  readJson,
  readPackageJson,
  slugify,
  type Site,
  type SiteModule,
} from './site.ts';

/** The site's settings file, in the site's folder and at the top of the built folder. */
export const settingsName = 'site-config.json';

export interface BuildOptions {
  siteDir: string;
  modulesFile?: string | undefined;
  outDir?: string | undefined;
  /**
   * Site config files the app loads at start (O3's `configUrls`). Without this, a site that has
   * a settings file (`site-config.json` in its folder) has it copied, unchanged, to
   * `site-config.json` at the top of the built folder, and the app reads that file each time
   * it starts. It is not compiled in.
   */
  configUrls?: string[];
  /** O4 packages added to the site's own "o4Packages" (`--o4-package <name>=<folder>`). */
  o4Packages?: Record<string, string> | undefined;
  /**
   * The option for the checks only (see standins.ts): a build with O4's shell taken from a
   * folder (a faulty shell). No command a person uses passes it.
   */
  standIns?: StandInOptions;
  /** Expose two framework functions for check-config (see entry.ts). Never in a site build. */
  configProbe?: boolean;
  log?: (line: string) => void;
}

export interface BuildResult {
  ok: boolean;
  outDir: string;
  report?: BuildReport;
  problems: string[];
}

/** Where a site's generated files live: inside its node_modules, so npm ci clears them. */
export function workDir(site: Site): string {
  return path.join(site.nodeModules, '.cache', 'o4-assemble');
}

export function readSite(
  siteDir: string,
  modulesFile?: string,
  o4Packages: Record<string, string> = {},
): Site {
  const ownList = path.join(siteDir, 'modules.json');
  const listFile = path.resolve(modulesFile ?? ownList);
  const fallback = listFile === path.resolve(ownList) ? undefined : readJson(ownList);
  const list = parseModuleList(readJson(listFile), listFile, path.dirname(listFile), fallback);
  for (const [name, dir] of Object.entries(o4Packages)) {
    if (list.modules.some((m) => m.name === name)) {
      throw new Error(`--o4-package ${name}: the site's module list already has ${name}`);
    }
    list.modules.push({ name, source: { kind: 'local', dir }, o4: true });
  }
  return loadSite(siteDir, list);
}

function filesOnDisk(dir: string): { path: string; size: number }[] {
  const out: { path: string; size: number }[] = [];
  const walk = (folder: string): void => {
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      const full = path.join(folder, entry.name);
      if (entry.isDirectory()) walk(full);
      else out.push({ path: relativeSlash(dir, full), size: statSync(full).size });
    }
  };
  walk(dir);
  return out;
}

function compile(rspack: RspackApi, config: RspackConfig): Promise<Stats> {
  return new Promise((resolve, reject) => {
    const compiler = rspack.rspack(config);
    compiler.run((error, stats) => {
      compiler.close(() => {
        if (error !== null) reject(error);
        else if (stats === undefined) reject(new Error('Rspack returned no statistics'));
        else resolve(stats);
      });
    });
  });
}

/**
 * A module from a local folder is copied into the site before it is compiled (without any
 * node_modules or hidden folders of its own). There it finds its libraries exactly as an
 * installed module does: in the site's node_modules and nowhere else. Compiled where it lies,
 * its imports would also be looked up in the folders above it (in this repo: the repo's own
 * React 19), and Module Federation's shared-library lookups ignore per-folder resolve rules.
 */
function placeLocalModules(site: Site, into: string): Site {
  rmSync(into, { recursive: true, force: true });
  const modules = site.modules.map((module) => {
    if (!module.local) return module;
    const copy = path.join(into, slugify(module.name));
    cpSync(module.dir, copy, {
      recursive: true,
      filter: (source) => {
        const name = path.basename(source);
        return source === module.dir || (name !== 'node_modules' && !name.startsWith('.'));
      },
    });
    return {
      ...module,
      origin: module.dir,
      dir: copy,
      start: path.join(copy, path.relative(module.dir, module.start)),
    };
  });
  return { ...site, modules };
}

/**
 * O3's core: every @openmrs package the framework depends on. O4's shell imports the
 * styleguide and the translations directly.
 */
function corePackages(site: Site, roots: string[]): Set<string> {
  const require = siteRequire(site);
  const core = new Set<string>();
  const visit = (name: string): void => {
    if (core.has(name)) return;
    core.add(name);
    let pkgDir: string;
    try {
      pkgDir = path.dirname(require.resolve(`${name}/package.json`));
    } catch {
      return;
    }
    const pkg = readPackageJson(pkgDir);
    for (const dep of Object.keys({ ...pkg.dependencies, ...pkg.peerDependencies })) {
      if (dep.startsWith('@openmrs/')) visit(dep);
    }
  };
  for (const root of roots) visit(root);
  return core;
}

function ownedPackages(site: Site): OwnedPackage[] {
  const listed = (name: string): Set<string> =>
    new Set(site.undeclared.filter((dep) => dep.module === name).map((dep) => dep.name));
  const declared = (pkg: {
    dependencies: Record<string, string>;
    peerDependencies: Record<string, string>;
    optionalDependencies: Record<string, string>;
  }): Set<string> =>
    new Set([
      ...Object.keys(pkg.dependencies),
      ...Object.keys(pkg.peerDependencies),
      ...Object.keys(pkg.optionalDependencies),
    ]);
  return [
    ...site.modules.map((m) => ({
      name: m.name,
      dir: m.dir,
      kind: 'module' as const,
      declared: declared(m.pkg),
      listed: listed(m.name),
    })),
    ...site.libraries.map((l) => ({
      name: l.name,
      dir: l.dir,
      kind: 'library' as const,
      declared: declared(l.pkg),
      listed: listed(l.name),
    })),
  ];
}

/**
 * The libraries the app shell shares with its modules (its dependencies.json): one copy for all
 * of them, so they are not a module's own libraries.
 */
function sharedNames(entries: unknown): Set<string> {
  if (!Array.isArray(entries)) throw new Error('the app shell has no list of shared libraries');
  return new Set(
    (entries as unknown[]).flatMap((entry) => {
      if (typeof entry !== 'string') return [];
      const parts = entry.split('/');
      return [entry.startsWith('@') ? parts.slice(0, 2).join('/') : (parts[0] ?? entry)];
    }),
  );
}

/** The pages an O3 module declares in its routes.json. */
function o3PagesOf(module: SiteModule): O3Page[] {
  const pages = module.routes['pages'];
  if (!Array.isArray(pages)) return [];
  return (pages as unknown[]).flatMap((page) => {
    if (typeof page !== 'object' || page === null) return [];
    const { route, routeRegex } = page as { route?: unknown; routeRegex?: unknown };
    return [
      {
        module: module.name,
        ...(typeof route === 'string' ? { route } : {}),
        ...(typeof routeRegex === 'string' ? { routeRegex } : {}),
      },
    ];
  });
}

/** O3's own rule for which address a page claims: single-spa's, as the site has it installed. */
function singleSpaActiveWhen(site: Site): ActiveWhen {
  type SingleSpa = { pathToActiveWhen: (path: string) => (location: URL) => boolean };
  const loaded = siteRequire(site)('single-spa') as SingleSpa | { default: SingleSpa };
  const singleSpa = 'default' in loaded ? loaded.default : loaded;
  return (route) => {
    const test = singleSpa.pathToActiveWhen(route);
    return (location) => test(new URL(`http://o4.test${location.pathname}`));
  };
}

/** The output folder must not be, or contain, the site or anything above it. */
function checkOutDir(site: Site, outDir: string): void {
  const relative = path.relative(outDir, site.dir);
  if (relative === '' || !relative.startsWith('..')) {
    throw new Error(
      `The output folder ${outDir} holds the site itself; choose a folder inside or beside it`,
    );
  }
}

export async function build(options: BuildOptions): Promise<BuildResult> {
  const log =
    options.log ??
    ((line: string) => {
      console.log(line);
    });
  const stages: [string, number][] = [];
  let mark = performance.now();
  const stage = (name: string): void => {
    const now = performance.now();
    stages.push([name, now - mark]);
    mark = now;
  };

  // Prepare: read and check the site, generate the entry, compose the configuration.
  const found = readSite(options.siteDir, options.modulesFile, options.o4Packages);
  // Every refusal that can be decided from the routes.json files is made before anything is
  // compiled or written (specs/o4-routes.md).
  const o4Modules = found.modules.filter((m) => m.o4);
  const refused = refusalsBeforeCompiling(
    o4Modules.map((m) => ({ name: m.name, routes: m.routes })),
    found.modules.filter((m) => !m.o4).flatMap(o3PagesOf),
    `${publicPath}/`,
    singleSpaActiveWhen(found),
  );
  if (refused.length > 0) {
    return {
      ok: false,
      outDir: path.resolve(options.outDir ?? path.join(found.dir, 'dist')),
      problems: refused,
    };
  }
  // O4 modules (specs/o4-modules.md): an O4 package whose package.json names a contract. The
  // contract's rules are applied here, to the module's files where its author has them, before
  // anything is compiled, wherever its folder is.
  const o4ModuleReports: O4ModuleReport[] = [];
  {
    const broken: string[] = [];
    for (const module of o4Modules) {
      const contract = contractOf(readJson(path.join(module.dir, 'package.json')));
      const bad = contractProblems(module.name, contract);
      broken.push(...bad);
      if (bad.length > 0 || typeof contract !== 'number') continue;
      const files = moduleFiles(module.dir);
      broken.push(...backendCallProblems(module.name, files), ...ruleProblems(module.name, files));
      const mocked = mockedOf(readJson(path.join(module.dir, 'package.json')));
      const mockDir = path.join(module.dir, ...mockFolder.split('/'));
      broken.push(
        ...mockedProblems(
          module.name,
          mocked,
          existsSync(mockDir) && statSync(mockDir).isDirectory(),
          found.allowMocked,
        ),
      );
      o4ModuleReports.push({
        name: module.name,
        contract,
        screens: declaredRoutes({ name: module.name, routes: module.routes }),
        pieces: declaredPieces(module.routes),
        ...(mocked === undefined ? {} : { mocked }),
      });
    }
    if (broken.length > 0) {
      return {
        ok: false,
        outDir: path.resolve(options.outDir ?? path.join(found.dir, 'dist')),
        problems: broken,
      };
    }
  }
  // The seam is how a site is built (specs/o4-seam.md).
  {
    const require = siteRequire(found);
    // Where Node would find the package from the site's folder. Not `require.resolve`: a
    // package may keep its package.json out of what it lets others ask for.
    const folderOf = (name: string): string | undefined =>
      (require.resolve.paths(name) ?? [])
        .map((folder) => path.join(folder, name))
        .find((dir) => existsSync(path.join(dir, 'package.json')));
    const stopped = seamRefusals(readSeamList(), folderOf);
    if (stopped.length > 0) {
      return {
        ok: false,
        outDir: path.resolve(options.outDir ?? path.join(found.dir, 'dist')),
        problems: stopped,
      };
    }
  }
  const site = placeLocalModules(found, path.join(workDir(found), 'local'));
  const outDir = path.resolve(options.outDir ?? path.join(site.dir, 'dist'));
  checkOutDir(site, outDir);
  const standInOptions = options.standIns ?? noStandIns;
  const rspack = loadRspack(site);
  const genDir = path.join(workDir(site), 'gen');
  mkdirSync(genDir, { recursive: true });
  const entryFile = path.join(genDir, 'entry.js');
  const seam = planSeam(workDir(site));
  const shellPlan = planShell(workDir(site), standInOptions);
  const backendPlan = planBackend(workDir(site), o4ModuleReports.length > 0);
  const settingsFile = path.join(site.dir, settingsName);
  const hasSettings = existsSync(settingsFile);
  const configUrls = options.configUrls ?? (hasSettings ? [`${spaPath}${settingsName}`] : []);
  // For each O4 package, one generated file beside the entry (see generatedSource).
  const generatedFiles = new Map<string, string>(); // generated file -> package name
  const entryModules: EntryModule[] = site.modules.map((m) => {
    if (!m.o4) return m;
    const generated = path.join(genDir, `o4-${slugify(m.name)}.js`);
    writeFileSync(
      generated,
      generatedSource(
        m.start,
        declaredRoutes({ name: m.name, routes: m.routes }).map((r) => r.component),
      ),
    );
    generatedFiles.set(realpathSync(generated), m.name);
    return { ...m, generated };
  });
  const o4Routes = routeTable(
    site.modules.filter((m) => m.o4).map((m) => ({ name: m.name, routes: m.routes })),
  );
  writeFileSync(
    entryFile,
    entrySource(entryModules, {
      configProbe: options.configProbe === true,
      o4Shell: {
        importName: shellPlan.importName,
        settings: {
          apiUrl,
          spaPath: publicPath,
          env: 'production',
          configUrls,
        },
        routes: o4Routes,
      },
    }),
  );
  const registry = routesRegistry(entryModules);
  const aliases = { ...shellPlan.aliases, ...seam.aliases, ...backendPlan.aliases };
  const { config, adjustments } = composeO4Config({
    site,
    rspack,
    outDir,
    genDir,
    entryFile,
    registry,
    aliases,
    door: seam.door,
    replacements: seam.replacements,
  });
  log(`o4-assemble: building ${String(site.modules.length)} modules into ${outDir}`);
  for (const module of site.modules) {
    log(
      `  ${module.name}@${module.version}${module.origin === undefined ? '' : ` (from ${module.origin})`}`,
    );
  }
  for (const library of site.libraries) log(`  library ${library.name}@${library.version}`);
  if (site.excluded.length > 0) {
    log(
      `o4-assemble: ${String(site.excluded.length)} module(s) of this site are EXCLUDED and not in this build:`,
    );
    for (const excluded of site.excluded) {
      log(`  excluded ${excluded.name}@${excluded.version}: ${excluded.reason}`);
    }
  }
  for (const line of shellPlan.log) log(line);
  for (const line of seam.log) log(line);
  for (const dep of site.ignoredUndeclared) {
    log(
      `o4-assemble: ignored: undeclaredDependencies has ${dep.name}@${dep.version} for ${dep.module}, which is excluded and not built`,
    );
  }
  stage('prepare');

  // Compile.
  mkdirSync(outDir, { recursive: true });
  const imports = new ImportRecorder();
  config.plugins.push(imports);
  const stats = await compile(rspack, config);
  stage('compile');

  // Check and report.
  const json: StatsJson = stats.toJson({
    all: false,
    assets: true,
    chunks: true,
    chunkModules: true,
    chunkOrigins: true,
    modules: true,
    nestedModules: true,
    orphanModules: true,
    reasons: true,
    ids: true,
    errors: true,
    warnings: true,
    // Every module and asset listed one by one, not grouped or cut short.
    modulesSpace: Infinity,
    assetsSpace: Infinity,
    chunkModulesSpace: Infinity,
    nestedModulesSpace: Infinity,
    groupModulesByType: false,
    groupModulesByCacheStatus: false,
    groupModulesByLayer: false,
    groupModulesByAttributes: false,
    groupModulesByPath: false,
    groupModulesByExtension: false,
    groupAssetsByChunk: false,
    groupAssetsByEmitStatus: false,
    groupAssetsByInfo: false,
    groupAssetsByPath: false,
    groupAssetsByExtension: false,
  });
  // For people investigating a build: the statistics everything below is derived from.
  const statsFile = process.env['O4_ASSEMBLE_STATS'];
  if (statsFile !== undefined && statsFile !== '') writeFileSync(statsFile, JSON.stringify(json));
  const owned = [...ownedPackages(site), ...shellPlan.owned, ...seam.owned, ...backendPlan.owned];
  const problems: string[] = [];
  const ownErrors = (json.errors ?? []).flatMap((error) => {
    const file =
      error.moduleIdentifier === undefined ? undefined : resourceOf(error.moduleIdentifier);
    const pkg = file === undefined ? undefined : generatedFiles.get(file);
    const said = pkg === undefined ? undefined : describeMissingScreen(error.message, pkg);
    if (said !== undefined) problems.push(said);
    return said === undefined ? [error] : [];
  });
  problems.push(...describeErrors(ownErrors, owned));

  const modules = json.modules ?? [];
  for (const file of filesOutside(modules, [site.dir])) {
    problems.push(`${file} was compiled in from outside the site's own packages`);
  }
  problems.push(...undeclaredImports(imports.requests, owned));
  // An entry that no file of its module needs any more is reported (and does not fail the build).
  for (const line of staleEntries(imports.requests, owned, site.undeclared)) log(line);
  const coreRoots = [
    '@openmrs/esm-framework',
    '@openmrs/esm-styleguide',
    '@openmrs/esm-translations',
  ];
  problems.push(...unlistedSourcePackages(modules, owned, corePackages(site, coreRoots)));
  const peers = new Set(site.modules.flatMap((m) => Object.keys(m.pkg.peerDependencies)));
  problems.push(...duplicatedPeers(modules, peers));

  // Scenario 16: the version of each library compiled into each module is on record, and is the
  // version the site's list gives (the one the module's own O3 repository locked).
  const perModule = site.ownLibraries.length > 0;
  const libraryRecord = compiledLibraries(
    imports.resolved,
    ownedPackages(site),
    // The foundation's backend package is no library of the site's: it has no version to lock.
    new Set([...sharedNames(sharedLibraries), ...backendPlan.folders.map((f) => f.name)]),
    (dir) => {
      const file = path.join(dir, 'package.json');
      if (!existsSync(file)) return undefined;
      const pkg = readPackageJson(dir);
      return { name: pkg.name, version: pkg.version };
    },
  );
  if (perModule) {
    problems.push(...libraryRecord.problems);
    problems.push(...libraryVersionProblems(libraryRecord.record, site.wanted));
  }

  const moduleDirs = site.modules.map((m) => ({ name: m.name, dir: m.dir }));
  const owners = chunkOwners({
    chunks: json.chunks ?? [],
    modules,
    entryFile: realpathSync(entryFile),
    // For an O4 package the entry imports its generated file, which belongs to the package.
    entryImports: new Map([
      ...site.modules.map((m) => [m.start, m.name] as const),
      ...entryModules.flatMap((m) =>
        m.generated === undefined ? [] : [[m.generated, m.name] as const],
      ),
    ]),
    moduleOfFile: (file) =>
      moduleDirs.find(
        (m) =>
          file.startsWith(m.dir + path.sep) &&
          !file.slice(m.dir.length).includes(`${path.sep}node_modules${path.sep}`),
      )?.name,
  });
  if (hasSettings && !stats.hasErrors()) {
    // The site's settings file goes into the build as it is. It is read when the app starts.
    copyFileSync(settingsFile, path.join(outDir, settingsName));
  }
  const files = existsSync(outDir) ? filesOnDisk(outDir) : [];
  const report: BuildReport = {
    modules: Object.fromEntries(site.modules.map((m) => [m.name, m.version])),
    libraries: Object.fromEntries(site.libraries.map((l) => [l.name, l.version])),
    ...(site.excluded.length === 0
      ? {}
      : {
          excluded: Object.fromEntries(
            site.excluded.map(({ name, ...rest }) => [name, rest] as const),
          ),
        }),
    ...(perModule
      ? {
          moduleLibraries: Object.fromEntries(
            Object.entries(libraryRecord.record)
              .sort(([a], [b]) => a.localeCompare(b, 'en'))
              .map(([owner, libs]) => [
                owner,
                Object.fromEntries(
                  Object.entries(libs).sort(([a], [b]) => a.localeCompare(b, 'en')),
                ),
              ]),
          ),
          notLockedByO3: readNotLocked(site.dir),
        }
      : {}),
    ...shellPlan.report,
    seam: seam.report,
    pages: pageList(registry),
    packages: packagesInBuild(modules, [
      ...seam.folders,
      ...shellPlan.folders,
      ...backendPlan.folders,
      ...site.modules.map((m) => ({ dir: m.dir, name: m.name, version: m.version })),
    ]),
    o4Routes,
    ...(o4ModuleReports.length === 0 ? {} : { o4Modules: o4ModuleReports }),
    timings: {},
    files: reportFiles(files, fileOwners(json, owners)),
  };
  if (!stats.hasErrors()) {
    for (const module of site.modules) {
      if (!report.files.some((f) => f.module === module.name && f.path.endsWith('.js'))) {
        problems.push(`${module.name}: the build produced no script file of its own`);
      }
    }
  }
  stage('check');

  const warnings = json.warnings ?? [];
  if (warnings.length > 0)
    log(`o4-assemble: ${String(warnings.length)} warning(s) from the bundler (not failures)`);
  log("o4-assemble: changes to O3's own build configuration, each with its reason:");
  adjustments.forEach((a, i) => {
    log(`  ${String(i + 1)}. ${a.what}: ${a.why}`);
  });

  if (problems.length > 0 || stats.hasErrors()) {
    if (problems.length === 0) problems.push('the bundler reported errors');
    // Name a local module's files where its author has them, not where the build copied them.
    const shown = (text: string): string =>
      site.modules.reduce(
        (out, m) => (m.origin === undefined ? out : out.replaceAll(m.dir, m.origin)),
        text,
      );
    return { ok: false, outDir, problems: problems.map(shown) };
  }
  report.timings = timings(stages, performance.now());
  // Peak resident memory of this process, which holds the whole compile (Rspack runs in it).
  // Only the full site's report has it (specs/site-build-all-modules.md); the small site's
  // report is compared byte for byte except for its timings.
  if (site.release !== undefined) report.peakMemoryBytes = process.resourceUsage().maxRSS * 1024;
  writeFileSync(path.join(outDir, reportName), `${JSON.stringify(report, null, 2)}\n`);
  log(
    `o4-assemble: built ${String(report.files.length)} files in ${String(report.timings['total'])} s`,
  );
  return { ok: true, outDir, report, problems: [] };
}
