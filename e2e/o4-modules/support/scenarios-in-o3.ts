// The copies and the readings for command/scenarios-in-o3.scenario.ts: the opt-in part "the
// scenarios in O3" of `npm run check:module` (README.md, "A module's own scenarios inside O3").
// Written by the session that built the part, from its own code; what so3-12 on need, and the
// tighter readings of so3-6, so3-8, so3-9 and so3-11, by a later one that did not: README, "The scenarios
// in O3".
import { cpSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { openmrsUrl } from '../../fixtures/openmrs-rest.js';
import { run, tail, type Ran } from '../../site/support/commands.js';
import { editPackage } from './amendment-2.js';
import { copyOfPieces, declares } from './amendment-3-pieces.js';
import { repoRoot } from './env.js';
import { addFile, copyOfMadeUp } from './module.js';
import { copyWithTestBackend, o4Check, setO4Check } from './test-backend.js';

/** The part's name on the output. */
export const scenariosInO3Part = 'the scenarios in O3';

const kits = path.join(repoRoot, 'harness/fixtures/o4-module-made-up-scenarios-in-o3');
const putIn = (dir: string, kit: string): void => {
  cpSync(path.join(kits, kit), dir, { recursive: true });
};

// ---------------------------------------------------------------------------------------------
// The copies.
// ---------------------------------------------------------------------------------------------

/** The titles of the made-up module's own scenario, and of those the kit draws-less-in-o3 adds. */
export const titles = {
  own: 'the module screen says who is logged in',
  failsInO3: 'the page draws its line',
  passes: 'the page draws its heading',
  onlyO4: 'only O4 shows this',
  passedOver: 'passed over by the scenario itself',
} as const;
export const onlyO4Because = 'Its line is drawn by O4 alone.';
export const passedOverBecause = 'a made-up reason the scenario gives itself';

/** One scenario fails, and only inside O3; one is declared O4's alone; one passes itself over. */
export function copyThatDrawsLess(): string {
  const dir = copyOfMadeUp('draws-less-in-o3');
  putIn(dir, 'draws-less-in-o3');
  const routesFile = path.join(dir, 'src', 'routes.json');
  const routes = JSON.parse(readFileSync(routesFile, 'utf8')) as { o4Routes: unknown[] };
  routes.o4Routes.push({ path: 'made-up-draws-less', component: 'drawsLessInO3' });
  writeFileSync(routesFile, `${JSON.stringify(routes, null, 2)}\n`);
  writeFileSync(
    path.join(dir, 'src', 'index.js'),
    `\n// Added by a check.\nexport { DrawsLessInO3 as drawsLessInO3 } from './draws-less-in-o3.js';\n`,
    { flag: 'a' },
  );
  declareNotRun(dir, { [titles.onlyO4]: onlyO4Because });
  return dir;
}

/** Sets `o4Check.inO3.scenariosNotRun`. */
export function declareNotRun(dir: string, scenariosNotRun: unknown): void {
  editPackage(dir, (raw) => {
    raw['o4Check'] = { ...(raw['o4Check'] as object | undefined), inO3: { scenariosNotRun } };
  });
}

/** The made-up module with one more scenario file, of this text. */
export function copyWithScenario(label: string, text: string): string {
  const dir = copyOfMadeUp(label);
  addFile(
    dir,
    'scenarios/added.scenario.js',
    `import { expect, test } from '@playwright/test';\n\n${text}\n`,
  );
  return dir;
}

/** What a made-up scenario throws, in two lines: the output gives the first (README.md). */
export const failsBecause = 'a made-up reason to fail, its first line';
export const failsBecauseToo = 'and its second line, which is not given';

/** The made-up pieces, as the second of two, with one more scenario, which fails. */
export function copyBesideWithScenarioThatFails(title: string): string {
  const dir = copyOfPieces('beside-and-fails', declares.appMenu);
  addFile(
    dir,
    'scenarios/added.scenario.js',
    `import { test } from '@playwright/test';\n\ntest('${title}', () => {\n  throw new Error('${failsBecause}');\n});\n`,
  );
  return dir;
}

/** The made-up module, which says that it is for O4 only (rule 25). */
export function copyForO4Only(sentence: string): string {
  const dir = copyOfMadeUp('for-o4-only');
  editPackage(dir, (raw) => {
    raw['o4Only'] = sentence;
  });
  return dir;
}

/** The made-up module with a set-up of its browser run that throws. */
export function copyWhoseBrowserSetUpThrows(): string {
  const dir = copyOfMadeUp('browser-set-up-throws');
  addFile(dir, 'browser.config.mjs', `export default { globalSetup: './breaks.mjs' };\n`);
  addFile(
    dir,
    'breaks.mjs',
    `export default function breaks() {\n  throw new Error('made to break by a check');\n}\n`,
  );
  setO4Check(dir, { browserSettings: 'browser.config.mjs' });
  return dir;
}

/** The first of two: it has a set-up and settings, and its browser set-up renames its settings. */
export function copyThatRenamesItsSettings(): string {
  const dir = copyWithTestBackend('renames-its-settings');
  putIn(dir, 'renames-its-settings');
  setO4Check(dir, { ...o4Check, browserSettings: 'checks/browser.config.mjs' });
  return dir;
}

/** The second of two: the made-up pieces, with a set-up, settings and scenarios of their own. */
export function copyBesideAnother(setUp?: string): string {
  const dir = copyOfPieces('beside-another', declares.appMenu);
  putIn(dir, 'beside-another');
  if (setUp !== undefined) writeFileSync(path.join(dir, 'test-backend', 'set-up.mjs'), setUp);
  setO4Check(dir, o4Check);
  return dir;
}

// ---------------------------------------------------------------------------------------------
// The runs.
// ---------------------------------------------------------------------------------------------

export interface PartRun {
  ran: Ran;
  /** The part's lines, without what stands before the first word of each. */
  lines: string[];
  said: string;
}

/** The part's lines among these, without what stands before the first word of each. */
const partsOwn = (output: string[]): string[] =>
  output
    .map((line) => line.trim())
    .filter((line) => line.startsWith('scenarios in O3: '))
    .map((line) => line.slice('scenarios in O3: '.length));

function read(ran: Ran): PartRun {
  return {
    ran,
    lines: [...new Set(partsOwn(ran.output.split('\n')))], // the account says again what the part said
    said: `exit code ${String(ran.code)}${ran.timedOut ? ' (timed out)' : ''} after ${ran.seconds.toFixed(0)} s:\n${tail(ran.output, 80)}`,
  };
}

/** `npm run check:module -- <folder> <options>`. */
export async function checkModuleWith(folder: string, ...options: string[]): Promise<PartRun> {
  return read(
    await run('npm', ['run', 'check:module', '--', folder, ...options], {
      timeoutMs: 45 * 60_000,
    }),
  );
}

/**
 * The part alone, as the command starts it: no build and no O4, so a wrong module costs seconds and
 * not minutes. Its work folder is inside this repository, where the scenarios find their runner.
 */
export async function partAlone(folder: string, other?: string): Promise<PartRun> {
  const work = path.join(repoRoot, 'check-module-work', 'scenarios-in-o3-alone');
  rmSync(work, { recursive: true, force: true });
  return read(
    await run(
      process.execPath,
      [
        'scripts/module-check/scenarios-in-o3.mjs',
        folder,
        work,
        path.join(work, 'account.txt'),
        ...(other === undefined ? [] : [other]),
      ],
      { timeoutMs: 15 * 60_000, env: { O4_BACKEND_URL: openmrsUrl } },
    ),
  );
}

/** What the part says became of the scenario of this title: every state given to it. */
export function statesOf(run: PartRun, title: string): string[] {
  const states: string[] = [];
  for (const line of run.lines) {
    const [, state, rest] = /^(passed|failed|not run): (.*)$/.exec(line) ?? [];
    if (state !== undefined && rest?.startsWith(`${title} (`) === true) states.push(state);
  }
  return states;
}

/**
 * The account that closes the command's output: from its own heading to the output's end. Read on
 * its own, since the part says the same lines before it. Empty when there is no such heading.
 */
export function accountAtTheEnd(run: PartRun, name: string): string[] {
  const all = run.ran.output.split('\n').map((line) => line.trim());
  const heading = all.lastIndexOf(`the account of ${name}:`);
  return heading === -1 ? [] : all.slice(heading + 1);
}

/** The same run, read from its closing account alone. */
export const inTheAccount = (run: PartRun, name: string): PartRun => ({
  ...run,
  lines: partsOwn(accountAtTheEnd(run, name)),
});

/** The line of the module's counts. */
export const countsOf = (run: PartRun, name: string): string | undefined =>
  run.lines.find((line) => line.startsWith(`${name}: `) && / scenarios: /.test(line));
