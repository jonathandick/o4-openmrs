// Helpers of a site build's Rspack configuration (the configuration itself is o4-config.ts).
//
// Each module and listed library is compiled under its own O3 build recipe
// (`@openmrs/rspack-config`, via the package's rspack.config.js), which gives its loader rules;
// they are applied to that package's files only (`applyModuleRules`), with the changes a
// one-build site needs, each listed in `adjustments` with its reason and printed on every build.
// O3's files are never written to.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import type { RspackApi, RspackConfig, RuleSetRule } from './rspack-types.ts';
import { alternativeName, slugify, type Site, type SiteLibrary, type SiteModule } from './site.ts';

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

/** The site's Rspack. */
export function loadRspack(site: Site): RspackApi {
  const require = siteRequire(site);
  const api = require('@rspack/core') as Partial<RspackApi> | undefined;
  if (typeof api?.rspack !== 'function') throw new Error('@rspack/core did not load as expected');
  return api as RspackApi;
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
 * What a build does for each module: each module's and listed library's own loader rules for its own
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

export interface Composed {
  config: RspackConfig;
  adjustments: Adjustment[];
}

export type { SiteModule };
