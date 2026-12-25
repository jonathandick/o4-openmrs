// Copies of the made-up module that each show one thing the part "in O3" of `npm run check:module`
// must see (specs/o4-modules.md, amendment 3, rules 27 and 30), for command/seen-in-o3.scenario.ts.
//
// The faults of docs/trials/modules-in-o3-planted-faults.md that slipped every check (A to E) did
// so because no made-up module showed what they take away. What a copy gains is kept in
// harness/fixtures/o4-module-made-up-seen-in-o3/. The command is run by `checkPieces`
// (amendment-3-pieces.ts), whose recorder stands before the backend: these pages tell it, in the
// same way as the made-up pieces do, which words of theirs are on the screen, and in which app.
import { cpSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { type PiecesRun } from './amendment-3-pieces.js';
import { madeUp, repoRoot } from './env.js';
import { copyOfMadeUp } from './module.js';
import { setO4Check, settingsFile, testBackendDir } from './test-backend.js';

const seenDir = path.join(repoRoot, 'harness/fixtures/o4-module-made-up-seen-in-o3');

interface Routes {
  o4Routes: { path: string; component: string }[];
  extensions: { name: string; component: string }[];
}

/** Puts the fixture into a copy, with one of its pages, or its help menu entry, as the copy's. */
function copyShowing(label: string, use: { page: string } | { helpEntry: string }): string {
  const dir = copyOfMadeUp(label);
  cpSync(seenDir, dir, { recursive: true });
  const routesFile = path.join(dir, 'src', 'routes.json');
  const routes = JSON.parse(readFileSync(routesFile, 'utf8')) as Routes;
  const startFile = path.join(dir, 'src', 'index.js');
  let added: string;
  if ('page' in use) {
    routes.o4Routes = routes.o4Routes.map((one) => ({ ...one, component: 'pageOfTheCheck' }));
    added = `export { ${use.page} as pageOfTheCheck } from './seen-in-o3.js';`;
  } else {
    routes.extensions = routes.extensions.map((one) => ({ ...one, component: 'entryOfTheCheck' }));
    added = [
      `import { ${use.helpEntry} } from './seen-in-o3.js';`,
      `export const entryOfTheCheck = getSyncLifecycle(${use.helpEntry}, {`,
      `  featureName: 'made-up-help-entry',`,
      `  moduleName,`,
      `});`,
    ].join('\n');
  }
  writeFileSync(routesFile, `${JSON.stringify(routes, null, 2)}\n`);
  writeFileSync(startFile, `\n// Added by a check (support/amendment-3-seen.ts).\n${added}\n`, {
    flag: 'a',
  });
  return dir;
}

/** The part of its address that tells the failing call from every other. */
export const callThatFails = '/ws/rest/v1/madeupthingthatisnotthere';

/** A. Its page draws with its data, and one more call it makes in O3 is answered 404. */
export const copyWithOneFailedCall = (): string =>
  copyShowing('53g', { page: 'PageWithOneFailedCall' });

/** B. Its help menu entry draws in O4 and throws in O3. Its page is as it was. */
export const copyWhoseEntryThrows = (): string =>
  copyShowing('53h', { helpEntry: 'HelpEntryThrowsInO3' });

/** C. Its page draws with its data, while O3's error words stand elsewhere on O3's screen. */
export const copyBesideErrorWords = (): string =>
  copyShowing('53i', { page: 'PageBesideErrorWords' });

/** D. It has a site settings file, and its page draws nothing without the value given there. */
export function copyThatNeedsTheSite(): string {
  const dir = copyShowing('52f', { page: 'PageNeedsTheSitesValue' });
  cpSync(path.join(testBackendDir, settingsFile), path.join(dir, settingsFile));
  setO4Check(dir, { siteSettings: settingsFile });
  return dir;
}

/** The title in the translation file of E's copy; the module's code has other words. */
export const titleInTheFile = 'Made-up module, in the words of its translation file';

/** E. Its translation file has another title than its code. */
export function copyWithOtherWords(): string {
  const dir = copyShowing('52g', { page: 'PageSaysItsTitle' });
  const file = path.join(dir, 'translations', 'en.json');
  const words = JSON.parse(readFileSync(file, 'utf8')) as Record<string, string>;
  if (words['madeUpTitle'] === undefined) throw new Error(`${file} has no madeUpTitle`);
  words['madeUpTitle'] = titleInTheFile;
  writeFileSync(file, `${JSON.stringify(words, null, 2)}\n`);
  return dir;
}

/** The words the copy's page said were on the screen in O3, in order. */
export const wordsSeenInO3 = (run: PiecesRun): string[] =>
  run.inO3.filter((one) => one.drawn).map((one) => one.piece);

export const page = madeUp.screen.path;
export const helpEntry = madeUp.piece.name;
