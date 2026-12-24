// O4 modules, the build side (specs/o4-modules.md, "The slice's interface").
//
// A module is an O4 package whose package.json names a contract: `"o4Contract": 1`. The build
// applies the contract's rules to it before anything is compiled, wherever its folder is. This
// file holds the first of them, the rule on backend calls (rule 3, scenario 6): only the files
// of a module's src/data/ folder may call the backend. The other rules are a builder's work.
//
// The rule reads each file as a program text, with TypeScript's own parser. Nothing is run, and
// a word in a comment or in a text is not a call.
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import type { OwnedPackage } from './checks.ts';
import { readPackageJson } from './site.ts';
import { copyPackage, entryOf } from './standins.ts';

/** The contract numbers this foundation supports. */
export const supportedContracts: readonly number[] = [1];

/** The foundation's package with the one function for calling the backend. */
export const backendPackage = '@o4/backend';
const backendDir = path.resolve(import.meta.dirname, '..', '..', 'backend');

/** The folder of a module whose files may call the backend, from the module's own folder. */
export const dataFolder = 'src/data/';

/**
 * Amendment 1 (rules 10 and 11): a module's own `test-backend/` folder, directly in its folder.
 * Its files may call the backend; no file outside it may import from it.
 */
export const testBackendFolder = 'test-backend/';

/** May the file at this place (from the module's folder) call the backend? */
export const mayCallBackend = (place: string): boolean =>
  place.startsWith(dataFolder) || place.startsWith(testBackendFolder);

/** The contract a package.json names, if it names one. */
export function contractOf(packageJson: unknown): unknown {
  return typeof packageJson === 'object' && packageJson !== null
    ? (packageJson as Record<string, unknown>)['o4Contract']
    : undefined;
}

/** One file of a module: its place from the module's folder, with forward slashes, and its text. */
export interface ModuleFile {
  path: string;
  source: string;
}

const scriptFile = /\.(?:[cm]?[jt]s|[jt]sx)$/;
/** A module's own tests and browser scenarios are not part of the site and are not read. */
const testFile = /\.(?:test|spec|scenario)\.[^.]+$/;

/** Every script file of a module that the rules read: not its tests, not installed libraries. */
export function moduleFiles(dir: string): ModuleFile[] {
  const out: ModuleFile[] = [];
  const walk = (folder: string): void => {
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
      const full = path.join(folder, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (scriptFile.test(entry.name) && !testFile.test(entry.name)) {
        out.push({
          path: path.relative(dir, full).split(path.sep).join('/'),
          source: readFileSync(full, 'utf8'),
        });
      }
    }
  };
  walk(dir);
  return out.sort((a, b) => a.path.localeCompare(b.path, 'en'));
}

/** The four ways of calling the backend the rule knows, as a refusal says them. */
export const backendFaults = {
  foundation: `it imports ${backendPackage}, the foundation's function for calling the backend`,
  openmrsFetch: "it uses openmrsFetch, O3's function for calling the backend",
  fetch: "it uses fetch, the browser's function for calling a server",
  xhr: "it uses XMLHttpRequest, the browser's way of calling a server",
} as const;

const scriptKind = (file: string): ts.ScriptKind =>
  /\.tsx$/.test(file)
    ? ts.ScriptKind.TSX
    : /\.[cm]?ts$/.test(file)
      ? ts.ScriptKind.TS
      : ts.ScriptKind.JSX;

const browserItself = new Set(['window', 'globalThis', 'self']);

/** Is this name only the name of a part of something else (`cache.fetch`, `{ fetch: 1 }`)? */
function namesAPart(node: ts.Identifier): boolean {
  const parent = node.parent;
  if (ts.isPropertyAccessExpression(parent) && parent.name === node) {
    return !(ts.isIdentifier(parent.expression) && browserItself.has(parent.expression.text));
  }
  if (ts.isQualifiedName(parent) && parent.right === node) return true;
  return (
    (ts.isPropertyAssignment(parent) ||
      ts.isMethodDeclaration(parent) ||
      ts.isPropertyDeclaration(parent) ||
      ts.isPropertySignature(parent) ||
      ts.isMethodSignature(parent) ||
      ts.isJsxAttribute(parent)) &&
    parent.name === node
  );
}

/**
 * The ways one file calls the backend. A file that makes its own thing called `fetch` is still
 * named: the rule is strict on purpose, and a module can choose another name.
 */
export function backendUses(file: ModuleFile): string[] {
  const tree = ts.createSourceFile(
    file.path,
    file.source,
    ts.ScriptTarget.Latest,
    true,
    scriptKind(file.path),
  );
  const found = new Set<string>();
  const imported = (name: ts.Node | undefined): void => {
    if (name !== undefined && ts.isStringLiteralLike(name)) {
      if (name.text === backendPackage || name.text.startsWith(`${backendPackage}/`)) {
        found.add(backendFaults.foundation);
      }
    }
  };
  const visit = (node: ts.Node): void => {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
      imported(node.moduleSpecifier);
    } else if (
      ts.isCallExpression(node) &&
      (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
        (ts.isIdentifier(node.expression) && node.expression.text === 'require'))
    ) {
      imported(node.arguments[0]);
    } else if (ts.isIdentifier(node)) {
      if (node.text === 'openmrsFetch' || node.text === 'openmrsObservableFetch') {
        found.add(backendFaults.openmrsFetch);
      } else if (node.text === 'XMLHttpRequest' && !namesAPart(node)) {
        found.add(backendFaults.xhr);
      } else if (node.text === 'fetch' && !namesAPart(node)) {
        found.add(backendFaults.fetch);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(tree);
  return Object.values(backendFaults).filter((fault) => found.has(fault));
}

/**
 * Scenario 6: every file of a module outside its src/data/ folder that calls the backend, one
 * refusal for each file and way, naming the module, the file and the fault. The rule goes by
 * what each file does, not by what it is called: a helper file a screen calls through is
 * refused like the screen.
 */
export function backendCallProblems(moduleName: string, files: ModuleFile[]): string[] {
  return files
    .filter((file) => !mayCallBackend(file.path))
    .flatMap((file) =>
      backendUses(file).map(
        (fault) =>
          `${moduleName}: ${file.path}: ${fault}. In a module only the files of ${dataFolder} may call the backend`,
      ),
    );
}

// ---------------------------------------------------------------------------------------------
// The rest of the contract's rules (scenarios 5, 7, 8, 9 and 10). Each is read from the program
// text, as the rule on backend calls is, and is applied to every file the rules read.
// ---------------------------------------------------------------------------------------------

const tail = (what: string): string => `${what}. See the contract in specs/o4-modules.md`;

const clinicalFolder = 'src/clinical/';
const routerNames = new Set([
  'BrowserRouter',
  'HashRouter',
  'MemoryRouter',
  'RouterProvider',
  'createBrowserRouter',
]);

/** Where a relative import goes, from the module's folder; undefined for a package name. */
function resolveRelative(from: string, spec: string): string | undefined {
  if (!spec.startsWith('.') && !spec.startsWith('/')) return undefined;
  return path.posix.normalize(path.posix.join(path.posix.dirname(from), spec));
}

interface Import {
  spec: string;
  names: string[];
}

function importsOf(tree: ts.SourceFile): Import[] {
  const found: Import[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isImportDeclaration(node) && ts.isStringLiteralLike(node.moduleSpecifier)) {
      const bindings = node.importClause?.namedBindings;
      found.push({
        spec: node.moduleSpecifier.text,
        names:
          bindings !== undefined && ts.isNamedImports(bindings)
            ? bindings.elements.map((e) => (e.propertyName ?? e.name).text)
            : [],
      });
    } else if (
      ts.isExportDeclaration(node) &&
      node.moduleSpecifier !== undefined &&
      ts.isStringLiteralLike(node.moduleSpecifier)
    ) {
      found.push({ spec: node.moduleSpecifier.text, names: [] });
    } else if (
      ts.isCallExpression(node) &&
      (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
        (ts.isIdentifier(node.expression) && node.expression.text === 'require')) &&
      node.arguments[0] !== undefined &&
      ts.isStringLiteralLike(node.arguments[0])
    ) {
      found.push({ spec: node.arguments[0].text, names: [] });
    }
    ts.forEachChild(node, visit);
  };
  visit(tree);
  return found;
}

/** Only the framework's public entry may be imported; its parts and its inside may not. */
const frameworkInside = (spec: string): boolean =>
  spec.startsWith('@openmrs/esm-framework/') ||
  (/^@openmrs\/esm-[^/]+/.test(spec) && spec !== '@openmrs/esm-framework');

/** Every name the file declares itself (a constant, a parameter, a function, an import). */
function declaredNames(tree: ts.SourceFile): Set<string> {
  const names = new Set<string>();
  const visit = (node: ts.Node): void => {
    if (
      ts.isIdentifier(node) &&
      (ts.isVariableDeclaration(node.parent) ||
        ts.isParameter(node.parent) ||
        ts.isBindingElement(node.parent) ||
        ts.isFunctionDeclaration(node.parent) ||
        ts.isFunctionExpression(node.parent) ||
        ts.isClassDeclaration(node.parent) ||
        ts.isImportSpecifier(node.parent) ||
        ts.isImportClause(node.parent) ||
        ts.isNamespaceImport(node.parent)) &&
      node.parent.name === node
    ) {
      names.add(node.text);
    }
    ts.forEachChild(node, visit);
  };
  visit(tree);
  return names;
}

/** The browser's own things a file in src/clinical/ may not read (rule 21, way B). */
const browserThings = new Set([
  'window',
  'document',
  'localStorage',
  'sessionStorage',
  'indexedDB',
  'navigator',
  'globalThis',
]);

/**
 * Rule 21, way B: a file in src/clinical/ gives the same answer every time. It does not read the
 * clock (`Date.now()`, `new Date()` with nothing in the brackets), chance (`Math.random()`) or
 * the browser's own things. A name the file declares itself (a dosing `window`) is the file's own.
 */
function clinicalReads(node: ts.Node, own: Set<string>, found: Set<string>): void {
  const why = 'src/clinical/ gives the same answer every time';
  if (
    ts.isPropertyAccessExpression(node) &&
    ts.isIdentifier(node.expression) &&
    !own.has(node.expression.text)
  ) {
    const from = node.expression.text;
    if (from === 'Date' && node.name.text === 'now') {
      found.add(`it reads the clock with Date.now; ${why}: the time is handed in by the caller`);
    } else if (from === 'Math' && node.name.text === 'random') {
      found.add(`it reads chance with Math.random; ${why}`);
    }
  }
  if (
    ts.isNewExpression(node) &&
    ts.isIdentifier(node.expression) &&
    node.expression.text === 'Date' &&
    !own.has('Date') &&
    (node.arguments === undefined || node.arguments.length === 0)
  ) {
    found.add(
      `it reads the clock with new Date() and nothing in the brackets (Date); ${why}: the time is handed in by the caller`,
    );
  }
  if (
    ts.isCallExpression(node) &&
    ts.isIdentifier(node.expression) &&
    node.expression.text === 'Date' &&
    !own.has('Date')
  ) {
    found.add(`it reads the clock with Date() (Date); ${why}: the time is handed in by the caller`);
  }
  if (
    ts.isIdentifier(node) &&
    browserThings.has(node.text) &&
    !own.has(node.text) &&
    !namesAPart(node)
  ) {
    const parent = node.parent;
    const reached =
      ts.isPropertyAccessExpression(parent) && parent.expression === node
        ? `${node.text}.${parent.name.text}`
        : node.text;
    found.add(`it reads ${reached}, the browser's own thing; ${why}`);
  }
}

/** Scenarios 5, 7, 8 and 10 for one file: what it does that a module must not. */
export function ruleUses(file: ModuleFile): string[] {
  const tree = ts.createSourceFile(
    file.path,
    file.source,
    ts.ScriptTarget.Latest,
    true,
    scriptKind(file.path),
  );
  const found = new Set<string>();
  const inClinical = file.path.startsWith(clinicalFolder);
  const own = inClinical ? declaredNames(tree) : new Set<string>();
  for (const { spec, names } of importsOf(tree)) {
    const where = resolveRelative(file.path, spec);
    if (where !== undefined && (where.startsWith('..') || path.posix.isAbsolute(where))) {
      found.add(
        `it imports ${spec}, a place outside the module's own folder (a foundation folder by path)`,
      );
    }
    if (
      !file.path.startsWith(testBackendFolder) &&
      where !== undefined &&
      (where === 'test-backend' || where.startsWith(testBackendFolder))
    ) {
      found.add(
        `it imports ${spec}, a file of ${testBackendFolder}, which is for checking the module and never reaches a site`,
      );
    }
    if (frameworkInside(spec)) {
      found.add(
        `it imports ${spec}, the inside of O3's framework (only @openmrs/esm-framework may be imported)`,
      );
    }
    if (spec === 'single-spa' || spec.startsWith('single-spa/')) {
      found.add('it imports single-spa, which a module must not use (the shell owns the address)');
    }
    if (/^react-router(-dom)?$/.test(spec)) {
      for (const name of names.filter((n) => routerNames.has(n))) {
        found.add(`it draws ${name}, a router of its own (the shell draws the router)`);
      }
    }
    if (inClinical && !(where !== undefined && where.startsWith(clinicalFolder))) {
      found.add(
        `it is in ${clinicalFolder} and imports ${spec}; ${clinicalFolder} stands alone: it imports only other files of ${clinicalFolder} (no library, no React or framework, nothing else of the module)`,
      );
    }
  }
  const visit = (node: ts.Node): void => {
    if (ts.isIdentifier(node)) {
      if (node.text === 'eval' && !namesAPart(node)) {
        found.add('it uses eval, which runs a string as code');
      } else if (
        node.text === 'Function' &&
        !namesAPart(node) &&
        (ts.isNewExpression(node.parent) || ts.isCallExpression(node.parent)) &&
        node.parent.expression === node
      ) {
        found.add('it uses new Function, which runs a string as code');
      }
    }
    if (
      ts.isCallExpression(node) &&
      ts.isIdentifier(node.expression) &&
      (node.expression.text === 'setTimeout' || node.expression.text === 'setInterval') &&
      node.arguments[0] !== undefined &&
      ts.isStringLiteralLike(node.arguments[0])
    ) {
      found.add(`it passes a string to ${node.expression.text}, which runs it as code`);
    }
    if (
      ts.isPropertyAccessExpression(node) &&
      (node.name.text === 'pushState' || node.name.text === 'replaceState')
    ) {
      found.add(
        `it calls history.${node.name.text} itself; move through react-router, not the browser's history`,
      );
    }
    if (
      (ts.isExportSpecifier(node) && node.name.text === 'startupApp') ||
      (ts.isFunctionDeclaration(node) &&
        node.name?.text === 'startupApp' &&
        node.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword) === true)
    ) {
      found.add('it exports startupApp; a module has no start function of its own');
    }
    if (inClinical) clinicalReads(node, own, found);
    ts.forEachChild(node, visit);
  };
  visit(tree);
  return [...found];
}

/** Scenarios 5, 7, 8 and 10: one refusal for each file and fault. */
export function ruleProblems(moduleName: string, files: ModuleFile[]): string[] {
  return files.flatMap((file) =>
    ruleUses(file).map((fault) => `${moduleName}: ${file.path}: ${tail(fault)}`),
  );
}

/** Scenario 9: the contract number a module names must be one the foundation supports. */
export function contractProblems(moduleName: string, contract: unknown): string[] {
  const supported = supportedContracts.join(', ');
  if (typeof contract !== 'number') {
    return [
      `${moduleName}: package.json: it names no o4Contract (a number). The contract numbers supported are: ${supported}`,
    ];
  }
  if (!supportedContracts.includes(contract)) {
    return [
      `${moduleName}: package.json: it names o4Contract ${String(contract)}, which this foundation does not support. The contract numbers supported are: ${supported}`,
    ];
  }
  return [];
}

/** A piece a module adds to a page that is not its own (O3: an extension in a slot). */
export interface O4Piece {
  name: string;
  slots: string[];
  component: string;
}

/** A module as the build report lists it under `o4Modules`. */
export interface O4ModuleReport {
  name: string;
  contract: number;
  screens: { path: string; component: string }[];
  pieces: O4Piece[];
  /** Amendment 2, rule 22: what is made up, in the module's own sentence. Only a mocked module has it. */
  mocked?: string;
}

/** Amendment 2, rule 22: the folder of a mocked module's made-up data. */
export const mockFolder = 'src/data/mock';

/** The `o4Mocked` sentence a package.json holds, if it holds one. */
export function mockedOf(packageJson: unknown): string | undefined {
  const value =
    typeof packageJson === 'object' && packageJson !== null
      ? (packageJson as Record<string, unknown>)['o4Mocked']
      : undefined;
  return typeof value === 'string' && value.trim() !== '' ? value : undefined;
}

/**
 * Rules 22 and 23: the folder of made-up data and the declaration agree, and a site that has not
 * said `"allowMocked": true` does not take a mocked module.
 */
export function mockedProblems(
  moduleName: string,
  mocked: string | undefined,
  hasFolder: boolean,
  siteAllows: boolean,
): string[] {
  if (mocked === undefined && hasFolder) {
    return [
      `${moduleName}: package.json: it has ${mockFolder}/ and no o4Mocked. A module that makes up data says so: add "o4Mocked": "<one sentence: what is made up>" to its package.json`,
    ];
  }
  if (mocked !== undefined && !hasFolder) {
    return [
      `${moduleName}: package.json: it names o4Mocked and has no ${mockFolder}/ folder. Made-up data is kept in ${mockFolder}/`,
    ];
  }
  if (mocked !== undefined && !siteAllows) {
    return [
      `${moduleName}: package.json: it is mocked (${mocked}) and this site's module list does not take mocked modules. Add "allowMocked": true to the site's module list to take it`,
    ];
  }
  return [];
}

/** The pieces a module declares in its routes.json, as an O3 module does, under "extensions". */
export function declaredPieces(routes: Record<string, unknown>): O4Piece[] {
  const list = routes['extensions'];
  if (!Array.isArray(list)) return [];
  return (list as unknown[]).flatMap((item) => {
    if (typeof item !== 'object' || item === null) return [];
    const { name, slot, slots, component } = item as Record<string, unknown>;
    if (typeof name !== 'string' || typeof component !== 'string') return [];
    const all = [
      ...(typeof slot === 'string' ? [slot] : []),
      ...(Array.isArray(slots) ? slots.filter((s): s is string => typeof s === 'string') : []),
    ];
    return [{ name, slots: all, component }];
  });
}

export interface BackendPlan {
  /** For the bundler: the import name (exact) and the file it is taken from. */
  aliases: Record<string, string>;
  owned: OwnedPackage[];
  folders: { dir: string; name: string; version: string }[];
}

/**
 * The foundation's backend package in a site that has a module: copied into the site's own work
 * folder (for the reason placeLocalModules gives), and reached by its package name. A site with
 * no module gets none of it, so its build is what it was.
 */
export function planBackend(workDir: string, wanted: boolean): BackendPlan {
  if (!wanted) return { aliases: {}, owned: [], folders: [] };
  const dir = path.join(workDir, 'o4-backend');
  copyPackage(backendDir, dir);
  const pkg = readPackageJson(dir);
  return {
    aliases: { [`${backendPackage}$`]: entryOf(dir, '.') },
    owned: [
      {
        name: pkg.name,
        dir,
        kind: 'library',
        declared: new Set(Object.keys(pkg.peerDependencies)),
        listed: new Set(),
      },
    ],
    folders: [{ dir, name: pkg.name, version: pkg.version }],
  };
}

/**
 * One file's refusals, as the lint setting (`packages/assemble/o4-module-lint.config.mjs`) gives
 * them: the rules of scenarios 5, 6, 7, 8 and 10 for this file, the same functions the build
 * uses, so the two cannot disagree.
 */
export function fileProblems(file: ModuleFile): string[] {
  return [
    ...(mayCallBackend(file.path)
      ? []
      : backendUses(file).map(
          (f) => `${f}. In a module only the files of ${dataFolder} may call the backend`,
        )),
    ...ruleUses(file).map(tail),
  ];
}

/** Which files of a module the rules read (also what the lint setting reads). */
export const isRuleFile = (relativePath: string): boolean => {
  const name = relativePath.split('/').pop() ?? relativePath;
  return (
    scriptFile.test(name) &&
    !testFile.test(name) &&
    !relativePath.split('/').some((part) => part === 'node_modules' || part.startsWith('.'))
  );
};
