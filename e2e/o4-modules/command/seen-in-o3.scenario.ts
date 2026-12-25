// specs/o4-modules.md, amendment 3, scenarios 52 and 53: what the part "in O3" of
// `npm run check:module -- <folder>` must see. Moment 2, with the Docker backend.
//
// Written on 25 Dec 2026 by a checks session from the amendment's text, docs/design/modules-in-o3.md
// and docs/trials/modules-in-o3-planted-faults.md: five planted faults (A to E) slipped every check
// there was, though the built part is right in all five. 53g, 53h, 53i, 52f and 52g are for A to E,
// in that order; 52h holds what the project owner decided for a page whose address has a changing
// part. README, "What the part in O3 sees", says how each reads the spec.
//
// Every copy passes the command's five other parts, so a red is O3's alone; and each page says at
// the backend's door which of its words are on O3's screen (support/amendment-3-seen.ts).
import { expect, test } from '@playwright/test';
import { linesWith } from '../support/amendment-2.js';
import {
  checkPieces,
  givesReason,
  linesNaming,
  removePieces,
  stateOf,
  type PiecesRun,
} from '../support/amendment-3-pieces.js';
import {
  callThatFails,
  copyBesideErrorWords,
  copyThatNeedsTheSite,
  copyWhoseEntryThrows,
  copyWithOneFailedCall,
  copyWithOtherWords,
  helpEntry,
  page,
  titleInTheFile,
  wordsSeenInO3,
} from '../support/amendment-3-seen.js';
import { copyWithChangingAddress, place } from '../support/amendment-3.js';
import { marks } from '../support/marks.js';
import { removeCopies } from '../support/module.js';
import {
  firstAt,
  fiveParts,
  inO3Part,
  settingAsShipped,
  settingAsSiteSetsIt,
} from '../support/test-backend.js';

test.setTimeout(50 * 60_000);

test.afterAll(() => {
  removePieces();
  removeCopies();
});

/** The five other parts passed, the part "in O3" ended as said, and so did the command. */
function expectInO3(run: PiecesRun, ended: 'passed' | 'RED'): void {
  for (const part of fiveParts) {
    expect(firstAt(run.lines, part, 'passed'), `${part}: passed\n${run.said}`).not.toBe(-1);
    expect(firstAt(run.lines, part, 'RED'), `${part}: never RED\n${run.said}`).toBe(-1);
  }
  const other = ended === 'passed' ? 'RED' : 'passed';
  expect(firstAt(run.lines, inO3Part, ended), `${inO3Part}: ${ended}\n${run.said}`).not.toBe(-1);
  expect(firstAt(run.lines, inO3Part, other), `${inO3Part}: never ${other}\n${run.said}`).toBe(-1);
  expect(run.ran.code, `the command's exit code\n${run.said}`).toBe(ended === 'passed' ? 0 : 1);
}

const expectState = (run: PiecesRun, name: string, state: ReturnType<typeof stateOf>): void => {
  expect(stateOf(run, name), `what the account says of ${name}\n${run.said}`).toBe(state);
};

/** The page was on O3's screen with the user's name, read from the backend: it did draw. */
const expectDrawnWithItsData = (run: PiecesRun): void => {
  expect(wordsSeenInO3(run), `the page's words on the screen in O3\n${run.said}`).toContainEqual(
    expect.stringMatching(/^Logged in as: \S/),
  );
};

test.describe('53. It goes red: what it must see', () => {
  test(
    '53g. check:module fails, and names the page and the call, with a page that draws in O3 while one of its backend calls is answered 404',
    marks('53g-failed-call', '@piece'),
    async () => {
      const run = await checkPieces(copyWithOneFailedCall());
      expectDrawnWithItsData(run);
      expect(
        run.inO3.filter((one) => !one.drawn).map((one) => one.status),
        `the one other call was answered 404\n${run.said}`,
      ).toContain(404);
      expectInO3(run, 'RED');
      expectState(run, page, 'failed');
      expect(
        linesNaming(run, page).filter((line) => line.includes(callThatFails)),
        `a line of the account names the page and the call, ${callThatFails}\n${run.said}`,
      ).not.toEqual([]);
    },
  );

  test(
    '53h. check:module fails, and names the piece, with a help menu entry that draws in O4 and throws in O3',
    marks('53h-help-entry-throws', '@piece'),
    async () => {
      const run = await checkPieces(copyWhoseEntryThrows());
      expectInO3(run, 'RED');
      expectState(run, helpEntry, 'failed');
      // Nothing else is wrong with the copy.
      expectState(run, page, 'opened');
    },
  );

  test(
    "53i. check:module fails with a page that draws in O3 while O3's error words stand elsewhere on the screen, outside the page's own place (the design note's reading of \"draw with no error\")",
    marks('53i-error-words-elsewhere', '@piece'),
    async () => {
      const run = await checkPieces(copyBesideErrorWords());
      expectDrawnWithItsData(run);
      expectInO3(run, 'RED');
      expectState(run, page, 'failed');
    },
  );
});

test.describe('52. The one command runs it: what it must bring to O3', () => {
  test(
    "52f. a page that draws nothing without the value in the module's site settings file is opened in O3, with that value on the screen",
    marks('52f-site-settings', '@piece'),
    async () => {
      expect(settingAsSiteSetsIt, "the site's value is not the module's own").not.toBe(
        settingAsShipped,
      );
      const run = await checkPieces(copyThatNeedsTheSite());
      expectState(run, page, 'opened');
      expect(wordsSeenInO3(run), `the setting's line on the screen in O3\n${run.said}`).toContain(
        `Setting: ${String(settingAsSiteSetsIt)}`,
      );
      expectInO3(run, 'passed');
    },
  );

  test(
    "52g. a page whose translation file has another title than the module's code shows the file's title in O3",
    marks('52g-translations', '@piece'),
    async () => {
      const run = await checkPieces(copyWithOtherWords());
      expectState(run, page, 'opened');
      // The last words said: a page may show the code's for a moment, while the file is read.
      expect(wordsSeenInO3(run).at(-1), `the title on the screen in O3\n${run.said}`).toBe(
        titleInTheFile,
      );
      expectInO3(run, 'passed');
    },
  );

  test(
    '52h. a page whose address has a changing part is said to be "not opened", with the reason, and never "opened"; the part does not fail for that alone',
    marks('52h-changing-address', '@piece'),
    async () => {
      const run = await checkPieces(copyWithChangingAddress('52h'));
      expectState(run, place.path, 'not opened');
      expect(
        linesNaming(run, place.path).filter(givesReason),
        `the account says why ${place.path} was not opened\n${run.said}`,
      ).not.toEqual([]);
      const everywhere = run.ran.output.split('\n').filter((line) => line.includes(place.path));
      expect(
        linesWith(everywhere, /(?<!\bnot )\bopened\b/i),
        `no line of the output says ${place.path} was opened\n${run.said}`,
      ).toEqual([]);
      expectState(run, page, 'opened');
      expectInO3(run, 'passed');
    },
  );
});
