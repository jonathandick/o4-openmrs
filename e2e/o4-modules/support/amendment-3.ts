// What amendment 3 of specs/o4-modules.md ("a module works in O3 too") adds to the made-up
// module's copies, and how the checks run the new command and read what it makes. Every fact here
// comes from the amendment's text and the interfaces the spec already states. There was no
// implementation to read when it was written (24 Dec 2026).
//
//   npm run module:for-o3 -- <folder> --out <folder>
//
// "It writes a package file that O3's own `openmrs assemble` takes": for a file, that tool reads a
// packed npm package (.tgz, everything under `package/`; its source, `downloadPackage` and
// `extractFiles` in openmrs 11.0.0). So "the package file" is the one .tgz in the --out folder.
// Its name is not leaned on.
import { spawnSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { run, tail, type Ran } from '../../site/support/commands.js';
import { editPackage } from './amendment-2.js';
import { fullSiteArg, repoRoot } from './env.js';
import { copyOfMadeUp } from './module.js';

/** The command's name (rule 26) and the word that lets a mocked module through (rule 29). */
export const forO3Script = 'module:for-o3';
export const allowMockedOption = '--allow-mocked';

const outFolders: string[] = [];

/** A new, empty folder outside the repo and outside every module: what --out names. */
export function newOutFolder(label: string): string {
  const dir = mkdtempSync(path.join(tmpdir(), `o4-modules-for-o3-${label}-`));
  outFolders.push(dir);
  return dir;
}

export function removeOutFolders(): void {
  for (const dir of outFolders.splice(0)) rmSync(dir, { recursive: true, force: true });
}

/** `npm run module:for-o3 -- <folder> --out <folder> [more]`, from this repo. */
export function moduleForO3(folder: string, out: string, more: string[] = []): Promise<Ran> {
  return run('npm', ['run', forO3Script, '--', folder, '--out', out, ...more], {
    timeoutMs: 10 * 60_000,
  });
}

/** What a failed check prints of a run. */
export const saidByRun = (ran: Ran, lines = 40): string =>
  `exit code ${String(ran.code)}${ran.timedOut ? ' (timed out)' : ''} after ${ran.seconds.toFixed(1)} s; the command said:\n${tail(ran.output, lines)}`;

/** Every package file (.tgz) in a folder or below it; none when the folder is not there. */
export function packageFiles(out: string): string[] {
  if (!existsSync(out)) return [];
  return readdirSync(out, { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('.tgz'))
    .map((file) => path.join(out, file));
}

/** The one package file a passing run wrote; an error that says what is there otherwise. */
export function onePackageFile(out: string, ran: Ran): string {
  const found = packageFiles(out);
  if (found.length !== 1 || found[0] === undefined) {
    throw new Error(
      `the --out folder holds one package file (.tgz); found: ${found.join(', ') || 'none'}\n${saidByRun(ran)}`,
    );
  }
  return found[0];
}

export interface Unpacked {
  /** The files of the package, from its own top folder, with forward slashes. */
  files: string[];
  /** The package's package.json. */
  manifest: Record<string, unknown>;
  read: (file: string) => Buffer;
}

/** Unpacks a package file into a new folder, and lists what it holds. */
export function unpack(packageFile: string): Unpacked {
  const into = newOutFolder('unpacked');
  const ran = spawnSync('tar', ['-xzf', packageFile, '-C', into], { encoding: 'utf8' });
  if (ran.status !== 0) throw new Error(`${packageFile} does not unpack: ${ran.stderr}`);
  const top = path.join(into, 'package');
  if (!existsSync(top)) {
    throw new Error(`${packageFile} holds no package/ folder, which npm packages have`);
  }
  const files = readdirSync(top, { recursive: true, withFileTypes: true })
    .filter((entry) => !entry.isDirectory())
    .map((entry) =>
      path.relative(top, path.join(entry.parentPath, entry.name)).split(path.sep).join('/'),
    )
    .sort();
  const read = (file: string): Buffer => readFileSync(path.join(top, ...file.split('/')));
  return {
    files,
    manifest: JSON.parse(read('package.json').toString('utf8')) as Record<string, unknown>,
    read,
  };
}

/** Every package named among what the package needs, of any kind, with the version it asks for. */
export function needsOf(manifest: Record<string, unknown>): Map<string, string> {
  const needs = new Map<string, string>();
  for (const kind of ['dependencies', 'peerDependencies', 'optionalDependencies']) {
    const named = manifest[kind];
    if (typeof named !== 'object' || named === null) continue;
    for (const [name, version] of Object.entries(named)) needs.set(name, String(version));
  }
  for (const kind of ['bundledDependencies', 'bundleDependencies']) {
    const named = manifest[kind];
    if (!Array.isArray(named)) continue;
    for (const name of named) if (!needs.has(String(name))) needs.set(String(name), 'bundled');
  }
  return needs;
}

/** The framework version the foundation is pinned to: the full site's own. */
export const pinnedFramework = (
  JSON.parse(
    readFileSync(
      path.join(repoRoot, fullSiteArg, 'node_modules/@openmrs/esm-framework/package.json'),
      'utf8',
    ),
  ) as { version: string }
).version;

// ---------------------------------------------------------------------------------------------
// O3's own tool: `openmrs assemble` (openmrs 11.0.0, installed with the full site).
// ---------------------------------------------------------------------------------------------

const openmrsCli = path.join(repoRoot, fullSiteArg, 'node_modules/openmrs/dist/cli.js');

export interface Assembled {
  ran: Ran;
  dir: string;
}

/**
 * `openmrs assemble` in its config mode on a list that names one module, by its package file. It
 * writes importmap.json, routes.registry.json and the module's own folder into a new folder.
 */
export async function assembleWithO3(name: string, packageFile: string): Promise<Assembled> {
  const work = newOutFolder('assembled');
  const dir = path.join(work, 'spa');
  const config = path.join(work, 'spa-assemble-config.json');
  writeFileSync(
    config,
    `${JSON.stringify({ publicUrl: '.', frontendModules: { [name]: `file:${packageFile}` } }, null, 2)}\n`,
  );
  const ran = await run(
    process.execPath,
    [openmrsCli, 'assemble', '--mode', 'config', '--config', config, '--target', dir],
    { timeoutMs: 5 * 60_000 },
  );
  return { ran, dir };
}

export interface ImportMap {
  imports: Record<string, string>;
}

export interface RoutesRegistry {
  routes: Record<
    string,
    | {
        pages?: { component: string; route: unknown }[];
        extensions?: { name: string; slot?: string; component: string }[];
        [key: string]: unknown;
      }
    | undefined
  >;
}

export const readImportMap = (dir: string): ImportMap =>
  JSON.parse(readFileSync(path.join(dir, 'importmap.json'), 'utf8')) as ImportMap;

export const readRoutesRegistry = (dir: string): RoutesRegistry =>
  JSON.parse(readFileSync(path.join(dir, 'routes.registry.json'), 'utf8')) as RoutesRegistry;

// ---------------------------------------------------------------------------------------------
// Scenario 45's copy: a page at an address with a changing part.
// ---------------------------------------------------------------------------------------------

const amendment3Dir = path.join(repoRoot, 'harness/fixtures/o4-module-made-up-amendment-3');

/** The copy's second page: its address, and the two places the check looks at. */
export const place = {
  path: 'made-up-module/places/:place',
  component: 'madeUpPlaceScreen',
  first: 'first-place',
  second: 'second-place',
} as const;

/**
 * A copy of the made-up module with a second page, at an address with a changing part. The page
 * uses react-router's functions and draws no router (rule 2). The package names react-router-dom
 * among what the site supplies, as the routes probe does.
 */
export function copyWithChangingAddress(label: string): string {
  const dir = copyOfMadeUp(label);
  cpSync(path.join(amendment3Dir, 'changing-address'), dir, { recursive: true });
  const routesFile = path.join(dir, 'src', 'routes.json');
  const routes = JSON.parse(readFileSync(routesFile, 'utf8')) as {
    o4Routes: { path: string; component: string }[];
  };
  routes.o4Routes.push({ path: place.path, component: place.component });
  writeFileSync(routesFile, `${JSON.stringify(routes, null, 2)}\n`);
  const startFile = path.join(dir, 'src', 'index.js');
  writeFileSync(
    startFile,
    `${readFileSync(startFile, 'utf8')}\n// Added by the check of scenario 45: the page at an address with a changing part.\nexport { MadeUpPlaceScreen as ${place.component} } from './place-screen.js';\n`,
  );
  editPackage(dir, (raw) => {
    raw['peerDependencies'] = {
      ...(raw['peerDependencies'] as Record<string, string>),
      'react-router-dom': '6.x',
    };
  });
  return dir;
}

// ---------------------------------------------------------------------------------------------
// Scenarios 53 and 54's copy: a page that draws in O4 and fails in O3.
// ---------------------------------------------------------------------------------------------

/**
 * A copy of the made-up module whose page throws when it is drawn in O3, and in O4 draws the
 * made-up module's own screen (the fixture says how it tells them apart). O3's framework then puts
 * its own error message in the page's place.
 */
export function copyThatFailsInO3(label: string): string {
  const dir = copyOfMadeUp(label);
  cpSync(path.join(amendment3Dir, 'fails-in-o3'), dir, { recursive: true });
  const component = 'madeUpScreenFailsInO3';
  const routesFile = path.join(dir, 'src', 'routes.json');
  const routes = JSON.parse(readFileSync(routesFile, 'utf8')) as {
    o4Routes: { path: string; component: string }[];
  };
  routes.o4Routes = routes.o4Routes.map((route) => ({ ...route, component }));
  writeFileSync(routesFile, `${JSON.stringify(routes, null, 2)}\n`);
  const startFile = path.join(dir, 'src', 'index.js');
  writeFileSync(
    startFile,
    `${readFileSync(startFile, 'utf8')}\n// Added by the checks of scenarios 53 and 54: a page that fails in O3.\nexport { MadeUpScreenFailsInO3 as ${component} } from './fails-in-o3.js';\n`,
  );
  return dir;
}

// ---------------------------------------------------------------------------------------------
// A small O3 module written by hand: what shows that the checks' own O3 works.
// ---------------------------------------------------------------------------------------------

const handMadeDir = path.join(repoRoot, 'harness/fixtures/o4-modules-o3/hand-made');

/** The hand-made module's files, to be changed before they are packed. */
export interface HandMade {
  routes: { pages: unknown[]; extensions: unknown[] };
  script: string;
}

/** Packs the hand-made O3 module as npm does, as it is or changed. Returns the package file. */
export function packHandMade(label: string, change?: (files: HandMade) => void): string {
  const work = newOutFolder(label);
  const top = path.join(work, 'package');
  mkdirSync(top, { recursive: true });
  cpSync(handMadeDir, top, { recursive: true });
  const routesFile = path.join(top, 'built', 'routes.json');
  const scriptFile = path.join(top, 'built', 'hand-made.js');
  const files: HandMade = {
    routes: JSON.parse(readFileSync(routesFile, 'utf8')) as HandMade['routes'],
    script: readFileSync(scriptFile, 'utf8'),
  };
  change?.(files);
  writeFileSync(routesFile, JSON.stringify(files.routes));
  writeFileSync(scriptFile, files.script);
  const packed = path.join(work, 'hand-made.tgz');
  const ran = spawnSync('tar', ['-czf', packed, '-C', work, 'package'], { encoding: 'utf8' });
  if (ran.status !== 0) throw new Error(`the hand-made module could not be packed: ${ran.stderr}`);
  return packed;
}

/** Replaces text that must be there once, so that a plant is known to have been made. */
export function replaceOnce(text: string, from: string, to: string): string {
  if (text.split(from).length !== 2) throw new Error(`"${from}" is not there exactly once`);
  return text.replace(from, to);
}
