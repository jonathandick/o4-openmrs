// The Rspack configuration of a site build: O3's own app shell configuration, with every module
// of the site compiled in under that module's own O3 build rules.
//
// What it does, in order:
//  1. Sets the OMRS_* variables the app shell's configuration reads (the ones `openmrs build`
//     sets), so the routes registry and an empty import map are written into index.html.
//  2. Runs the app shell's own rspack.config.js (`@openmrs/esm-app-shell` 11.0.0), unchanged.
//  3. Replaces its entry with the generated one (entry.ts), and its output folder.
//  4. For each module and listed library, runs that package's own O3 build recipe
//     (`@openmrs/rspack-config`, via the package's rspack.config.js) to get its loader rules,
//     and applies them to that package's files only. Everything else keeps the shell's rules.
//  5. The changes a one-build site needs, each listed in `adjustments` with its reason and
//     printed on every build.
//
// O3's files are never written to. The app shell's configuration writes one scratch file into
// its own installed folder when it runs; see `takeShellScratchFile`.
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import type { Plugin, RspackApi, RspackConfig, RuleSetRule } from './rspack-types.ts';
import {
  alternativeName,
  readPackageJson,
  slugify,
  type Site,
  type SiteLibrary,
  type SiteModule,
} from './site.ts';

export interface Adjustment {
  what: string;
  why: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function siteRequire(site: Site): NodeJS.Require {
  return createRequire(path.join(site.dir, 'package.json'));
}

/** The app shell's installed folder and version. */
export function appShell(site: Site): { dir: string; version: string; rspackPin: string } {
  const dir = path.dirname(siteRequire(site).resolve('@openmrs/esm-app-shell/package.json'));
  const pkg = readPackageJson(dir);
  const rspackPin = pkg.dependencies['@rspack/core'];
  if (rspackPin === undefined)
    throw new Error(`${pkg.name} does not name the Rspack it is built with`);
  return { dir, version: pkg.version, rspackPin };
}

/** The site's Rspack, which must be exactly the version the app shell pins. */
export function loadRspack(site: Site, o3Shell = false): RspackApi {
  const require = siteRequire(site);
  // Only the comparison build, which runs the app shell's own configuration, must use the exact
  // Rspack the app shell pins. O4's own configuration reads no file of the app shell.
  if (o3Shell) {
    const shell = appShell(site);
    const installed = readPackageJson(path.dirname(require.resolve('@rspack/core/package.json')));
    if (installed.version !== shell.rspackPin) {
      throw new Error(
        `The site has @rspack/core ${installed.version}, but @openmrs/esm-app-shell ${shell.version} is built with ${shell.rspackPin}. Pin ${shell.rspackPin} in the site's package.json.`,
      );
    }
  }
  const api = require('@rspack/core') as Partial<RspackApi> | undefined;
  if (typeof api?.rspack !== 'function') throw new Error('@rspack/core did not load as expected');
  return api as RspackApi;
}

/**
 * The OMRS_* variables for the app shell's configuration. The same settings `openmrs build`
 * gives it for a production site at /openmrs/spa, plus the two that put the module list in
 * the page: an empty import map (nothing is looked up in it) and the routes registry.
 */
export function shellEnvironment(
  registry: Record<string, unknown>,
  configUrls: string[],
): Record<string, string> {
  // `<` is written as < so no string inside can close the <script> element it sits in.
  // The JSON parses to the same data.
  const inline = (value: unknown): string => JSON.stringify(value).replace(/</g, '\\u003c');
  return {
    OMRS_PUBLIC_PATH: '/openmrs/spa',
    OMRS_API_URL: '/openmrs',
    OMRS_ENV: 'production',
    OMRS_PAGE_TITLE: 'OpenMRS',
    OMRS_ESM_DEFAULT_LOCALE: 'en',
    OMRS_CLEAN_BEFORE_BUILD: 'true',
    OMRS_ESM_IMPORTMAP: inline({ imports: {} }),
    OMRS_ROUTES: inline({ routes: registry }),
    OMRS_CONFIG_URLS: configUrls.join(';'),
  };
}

function forget(require: NodeJS.Require, test: (file: string) => boolean): void {
  for (const key of Object.keys(require.cache))
    if (test(key)) Reflect.deleteProperty(require.cache, key);
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** A path test for a package's own files: inside its folder, not in a node_modules below it. */
export function ownFiles(dir: string): RegExp {
  return new RegExp(`^${escapeRegExp(dir + path.sep)}(?!(?:.*[\\\\/])?node_modules[\\\\/])`);
}

interface RecipeSettings {
  rules: RuleSetRule[];
  extensions: string[] | undefined;
  alias: Record<string, unknown> | undefined;
}

/**
 * Runs a package's own O3 build recipe the way its own build would (current folder = the
 * package, mode = production) and returns the loader rules and resolve settings it produces.
 *
 * The recipe keeps its customisation in module-level objects that a package's
 * rspack.config.js may change (the nutrition module does), so the recipe's cached copy is
 * dropped first: otherwise one package's changes would leak into the next.
 *
 * `recipeRoot` is the folder the recipe reads package.json and src/routes.json from. For a
 * module that is its own folder. For a library it is a stand-in (see libraryRecipeRoot).
 */
function recipeSettings(site: Site, packageDir: string, recipeRoot: string): RecipeSettings {
  const require = siteRequire(site);
  forget(
    require,
    (file) =>
      /[\\/]@openmrs[\\/]rspack-config[\\/]/.test(file) ||
      /[\\/]openmrs[\\/]default-rspack-config\.cjs$/.test(file) ||
      file === path.join(packageDir, 'rspack.config.js'),
  );
  const own = path.join(packageDir, 'rspack.config.js');
  const previous = process.cwd();
  process.chdir(recipeRoot);
  try {
    const exported: unknown = existsSync(own)
      ? createRequire(own)(own)
      : require('openmrs/default-rspack-config');
    const config: unknown =
      typeof exported === 'function'
        ? (exported as (env: object, argv: object) => unknown)({}, { mode: 'production' })
        : exported;
    if (
      !isRecord(config) ||
      !isRecord(config['module']) ||
      !Array.isArray(config['module']['rules'])
    ) {
      throw new Error(`The O3 build recipe for ${packageDir} gave no loader rules`);
    }
    const resolve = isRecord(config['resolve']) ? config['resolve'] : {};
    const extensions = resolve['extensions'];
    const alias = resolve['alias'];
    return {
      rules: config['module']['rules'] as RuleSetRule[],
      extensions: Array.isArray(extensions) ? (extensions as string[]) : undefined,
      alias: isRecord(alias) ? alias : undefined,
    };
  } finally {
    process.chdir(previous);
  }
}

/**
 * O3's recipe refuses to run for a package without src/routes.json, because only modules have
 * one. A library compiled from source is not a module: in O3 each module that uses it compiles
 * it under its own rules. Here it is compiled once, under the rules the recipe gives for the
 * library's own package.json, read from a stand-in folder holding a copy of that package.json
 * and an empty routes.json. Nothing is written to the library's folder.
 */
function libraryRecipeRoot(library: SiteLibrary, genDir: string): string {
  const root = path.join(genDir, 'recipe', slugify(library.name));
  mkdirSync(path.join(root, 'src'), { recursive: true });
  writeFileSync(
    path.join(root, 'package.json'),
    readFileSync(path.join(library.dir, 'package.json')),
  );
  writeFileSync(path.join(root, 'src', 'routes.json'), '{}\n');
  return root;
}

/**
 * Gives every loader of a rule list a fixed name (`ident`). Without one, Rspack names a
 * loader's options by the rule's position ("ruleSet[1].rules[0].oneOf[6]..."), that name is
 * part of each module's identifier, and Rspack orders a file's modules by identifier. Adding
 * a module shifts the positions of the rules after it, which would reorder, and so rewrite,
 * files of modules that did not change. A name built from the package and the rule's place in
 * that package's own rules does not move.
 */
export function nameLoaders(rules: RuleSetRule[], scope: string): RuleSetRule[] {
  const name = (item: unknown, at: string): unknown => {
    if (typeof item === 'string') return { loader: item, ident: `o4:${scope}:${at}` };
    if (isRecord(item) && typeof item['loader'] === 'string')
      return { ...item, ident: `o4:${scope}:${at}` };
    return item;
  };
  return rules.map((rule, index) => {
    const copy: RuleSetRule = { ...rule };
    if (typeof copy['loader'] === 'string') {
      copy['use'] = [
        { loader: copy['loader'], options: copy['options'], ident: `o4:${scope}:${String(index)}` },
      ];
      delete copy['loader'];
      delete copy['options'];
    } else if (Array.isArray(copy['use'])) {
      copy['use'] = (copy['use'] as unknown[]).map((item, at) =>
        name(item, `${String(index)}.${String(at)}`),
      );
    } else if (copy['use'] !== undefined && typeof copy['use'] !== 'function') {
      copy['use'] = [name(copy['use'], `${String(index)}.0`)];
    }
    if (copy.rules) copy.rules = nameLoaders(copy.rules, `${scope}:${String(index)}`);
    if (copy.oneOf) copy.oneOf = nameLoaders(copy.oneOf, `${scope}:${String(index)}`);
    return copy;
  });
}

/** The recipe's `exclude: /node_modules/` means "my own source, not my libraries". */
function withoutExclude(rule: RuleSetRule): RuleSetRule {
  const copy: RuleSetRule = { ...rule };
  delete copy.exclude;
  return copy;
}

function scopedRule(
  name: string,
  dir: string,
  settings: RecipeSettings,
  copies: Record<string, string> = {},
): RuleSetRule {
  const resolve: Record<string, unknown> = {};
  if (settings.extensions !== undefined) resolve['extensions'] = settings.extensions;
  // A library the package uses at another version than the site's top level one: the package
  // gets its own copy, installed under a name of its own. An alias to that name keeps the
  // package's normal resolution (its "exports" conditions); a name without "$" also covers
  // "name/sub/path".
  if (settings.alias !== undefined || Object.keys(copies).length > 0) {
    resolve['alias'] = { ...settings.alias, ...copies };
  }
  return {
    test: ownFiles(dir),
    rules: nameLoaders(settings.rules.map(withoutExclude), name),
    resolve,
  };
}

/**
 * The app shell's configuration writes its compiled styleguide stylesheet to
 * `<app shell>/.tmp/openmrs.<hash>.css` and has its copy plugin read it from there. That writes
 * into an installed O3 package, which must stay exactly as npm installed it. (The published
 * 11.0.0 package even ships a `.tmp` folder from O3's own release build.) So:
 *  - before the configuration runs, the bytes of whatever is in `.tmp` are kept;
 *  - straight after, the stylesheet it wrote is copied into this build's own folder and the
 *    copy plugin is pointed there;
 *  - then `.tmp` is put back exactly as it was: new files removed, changed files given their
 *    original bytes back, the folder removed if it did not exist.
 * The last step runs in a `finally`, so a failure part way leaves nothing behind either.
 */
function runShellConfig(
  rspack: RspackApi,
  shellDir: string,
  genDir: string,
  run: () => RspackConfig,
): RspackConfig {
  const scratchDir = path.join(shellDir, '.tmp');
  const dirExisted = existsSync(scratchDir);
  const before = new Map<string, Buffer>(
    dirExisted
      ? readdirSync(scratchDir).map((file) => [file, readFileSync(path.join(scratchDir, file))])
      : [],
  );
  try {
    const config = run();
    const index = config.plugins.findIndex((plugin) => plugin instanceof rspack.CopyRspackPlugin);
    const copy = config.plugins[index];
    const options = copy ? copy._args?.[0] : undefined;
    if (!isRecord(options) || !Array.isArray(options['patterns'])) {
      throw new Error(
        "The app shell's build configuration has changed: its copy plugin's patterns cannot be read, so its scratch stylesheet cannot be moved out of the installed package.",
      );
    }
    let moved = 0;
    const patterns = (options['patterns'] as unknown[]).map((pattern) => {
      if (!isRecord(pattern) || typeof pattern['from'] !== 'string') return pattern;
      if (path.dirname(pattern['from']) !== scratchDir) return pattern;
      const target = path.join(genDir, path.basename(pattern['from']));
      writeFileSync(target, readFileSync(pattern['from']));
      moved += 1;
      return { ...pattern, from: target };
    });
    if (moved !== 1) {
      throw new Error(
        `The app shell's build configuration has changed: expected one stylesheet copied from ${scratchDir}, found ${String(moved)}.`,
      );
    }
    const Copy = rspack.CopyRspackPlugin as unknown as new (options: unknown) => Plugin;
    config.plugins[index] = new Copy({ ...options, patterns });
    return config;
  } finally {
    if (existsSync(scratchDir)) {
      for (const file of readdirSync(scratchDir)) {
        const full = path.join(scratchDir, file);
        const original = before.get(file);
        if (original === undefined) rmSync(full, { force: true, recursive: true });
        else if (!readFileSync(full).equals(original)) writeFileSync(full, original);
      }
      if (!dirExisted) rmdirSync(scratchDir);
    }
  }
}

/**
 * The app shell stamps its build with the day it was built (`process.env.BUILD_VERSION`,
 * "<version>-<yyyymmdd>"), so the same site built on two days gives two different files. The
 * framework only uses the value to tell a local build ("local") from any other. It is set to
 * "<app shell version>-o4" so a build depends on its inputs only.
 */
function fixBuildVersion(rspack: RspackApi, config: RspackConfig, shellVersion: string): void {
  const index = config.plugins.findIndex(
    (plugin) =>
      plugin instanceof rspack.DefinePlugin &&
      isRecord(plugin._args?.[0]) &&
      'process.env.BUILD_VERSION' in plugin._args[0],
  );
  const define = config.plugins[index];
  const values = define ? define._args?.[0] : undefined;
  if (!isRecord(values)) {
    throw new Error(
      "The app shell's build configuration has changed: process.env.BUILD_VERSION is no longer set where expected.",
    );
  }
  const Define = rspack.DefinePlugin as unknown as new (values: unknown) => Plugin;
  config.plugins[index] = new Define({
    ...values,
    'process.env.BUILD_VERSION': JSON.stringify(`${shellVersion}-o4`),
  });
}

/**
 * What both builds share: each module's and listed library's own loader rules for its own
 * files, and the strictness a one-build site needs. Changes `config` in place.
 */
export function applyModuleRules(
  site: Site,
  config: RspackConfig,
  genDir: string,
  adjust: (what: string, why: string) => void,
  defaultScope = '@openmrs/esm-app-shell',
): void {
  // 4. Each module's and library's own rules, for its own files.
  const scoped: RuleSetRule[] = [];
  const add = (name: string, packageDir: string, recipeRoot: string): void => {
    const copies = Object.fromEntries(
      site.alternatives
        .filter((a) => a.module === name)
        .map((a) => [a.library, alternativeName(a.library, a.version)]),
    );
    scoped.push(scopedRule(name, packageDir, recipeSettings(site, packageDir, recipeRoot), copies));
  };
  for (const module of site.modules) add(module.name, module.dir, module.dir);
  for (const library of site.libraries) {
    add(library.name, library.dir, libraryRecipeRoot(library, genDir));
  }
  config.module.rules = [
    { oneOf: [...scoped, { rules: nameLoaders(config.module.rules, defaultScope) }] },
  ];
  adjust(
    "each module's and listed library's own O3 loader rules apply to its own files (the recipe's `exclude: /node_modules/` is replaced by a match on the package's folder, because npm puts module source under node_modules)",
    "a module is compiled as O3's own module build would compile it",
  );

  // The strictness a one-build site needs.
  config.module.parser = {
    ...config.module.parser,
    javascript: {
      ...(isRecord(config.module.parser?.['javascript']) ? config.module.parser['javascript'] : {}),
      exportsPresence: 'error',
    },
  };
  adjust(
    "every loader is given a fixed name (ident) made from its package and its place in that package's rules",
    "Rspack orders the modules in a file by an identifier that otherwise contains the rule's position, which moves when a module is added",
  );
  adjust(
    'module.parser.javascript.exportsPresence = "error"',
    'importing a name that does not exist (for example a framework function O3 11 removed) fails the build instead of warning',
  );
  config.optimization['moduleIds'] = 'named';
  config.optimization['chunkIds'] = 'named';
  adjust(
    'optimization.moduleIds and chunkIds = "named"',
    "ids come from file paths, so adding a module does not renumber, and so rewrite, every other module's files",
  );
}

export interface ComposeOptions {
  site: Site;
  rspack: RspackApi;
  outDir: string;
  genDir: string;
  entryFile: string;
  registry: Record<string, unknown>;
  configUrls: string[];
  /** Imports to be taken from another file: an exact name and the file (see standins.ts). */
  aliases?: Record<string, string>;
}

export interface Composed {
  config: RspackConfig;
  adjustments: Adjustment[];
}

function isConfig(value: unknown): value is RspackConfig {
  return (
    isRecord(value) &&
    isRecord(value['output']) &&
    isRecord(value['module']) &&
    Array.isArray(value['module']['rules']) &&
    isRecord(value['optimization']) &&
    isRecord(value['resolve']) &&
    Array.isArray(value['plugins'])
  );
}

export function composeConfig(options: ComposeOptions): Composed {
  const { site, rspack, outDir, genDir } = options;
  const shell = appShell(site);
  const adjustments: Adjustment[] = [];
  const adjust = (what: string, why: string): void => {
    adjustments.push({ what, why });
  };

  // 1. The variables the shell's configuration reads when it is loaded.
  for (const key of Object.keys(process.env)) {
    if (key.startsWith('OMRS_')) Reflect.deleteProperty(process.env, key);
  }
  Object.assign(process.env, shellEnvironment(options.registry, options.configUrls));

  // 2. The shell's own configuration.
  const shellConfigFile = path.join(shell.dir, 'rspack.config.js');
  const require = siteRequire(site);
  forget(require, (file) => file === shellConfigFile);
  const config = runShellConfig(rspack, shell.dir, genDir, () => {
    const factory: unknown = require(shellConfigFile);
    if (typeof factory !== 'function')
      throw new Error(`${shellConfigFile} does not export a function`);
    const made: unknown = (factory as (env: object, argv: object) => unknown)(
      {},
      { mode: 'production' },
    );
    if (!isConfig(made))
      throw new Error(`${shellConfigFile} did not return an Rspack configuration`);
    return made;
  });
  adjust(
    `the app shell's scratch stylesheet is read from ${genDir}, and ${path.join(shell.dir, '.tmp')} is put back as npm installed it`,
    'the shell configuration writes the stylesheet into its own installed package, which must stay as npm installed it',
  );

  // 3. Entry, output and the folder ids are named from.
  config.context = site.dir;
  config.entry = options.entryFile;
  config.output.path = outDir;
  adjust(
    'entry: the generated entry file, which defines one loader global per module and then imports the unmodified shell entry',
    'joins the modules at build time instead of in the browser',
  );
  fixBuildVersion(rspack, config, shell.version);
  adjust(
    `process.env.BUILD_VERSION is "${shell.version}-o4" instead of "${shell.version}-<build date>"`,
    'the same inputs must give byte-identical files on any day',
  );

  // single-spa and single-spa-react are taken from O4's own packages.
  const aliases = options.aliases ?? {};
  if (Object.keys(aliases).length > 0) {
    config.resolve.alias = { ...config.resolve.alias, ...aliases };
    adjust(
      `imports of ${Object.keys(aliases)
        .filter((name) => name.startsWith('single-spa'))
        .map((name) => name.replace(/\$$/, ''))
        .join(', ')} are taken from O4's own packages`,
      'the built site holds no code from the packages single-spa and single-spa-react (specs/no-single-spa-stage-1.md)',
    );
    // single-spa is on the app shell's list of libraries shared between separately built parts.
    // Here nothing is built separately, and a shared library's names are not known to the
    // bundler, so a module that imports a name O4 does not supply would not be caught. It is
    // taken off the list: its one copy is the stand-in, joined at build time like the rest.
    for (const plugin of config.plugins) {
      const options: unknown = plugin ? plugin._options : undefined;
      const shared: unknown = isRecord(options) ? options['shared'] : undefined;
      if (isRecord(shared) && 'single-spa' in shared) {
        Reflect.deleteProperty(shared, 'single-spa');
        adjust(
          'single-spa is not on the list of libraries Module Federation shares',
          "the stand-in is part of the one build, and the bundler can only check a module's imports of it (a name O4 does not supply fails the build) when it is not a shared library",
        );
      }
    }
  }

  applyModuleRules(site, config, genDir, adjust);

  return { config, adjustments };
}

export type { SiteModule };
