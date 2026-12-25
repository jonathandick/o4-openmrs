// specs/o4-modules.md, amendment 3, scenarios 52 and 53, for a module's PIECES: the part "in O3"
// of `npm run check:module -- <folder>`. Moment 2, with the Docker backend.
//
// Written on 25 Dec 2026 by a checks session from the amendment's text, after a trial
// (docs/trials/modules-in-o3.md, on its own branch) in which the part passed for fifteen modules
// and opened none of their 32 pieces. What they hold the part to:
//   - rule 30: it "opens each page and piece, which must draw with no error and read their data";
//   - rule 19: a part is `passed` only when everything in it ran and passed, and the account names
//     what was not run, with the reason;
//   - the project owner's one exception (docs/design/modules-in-o3.md): a PAGE whose address has a
//     changing part may be "not opened", with the reason, and the part may still pass. It is a
//     page's exception; no check here gives it to a piece.
// README, "Pieces in O3", says how each reads the spec and what it would catch.
//
// Whether a piece was opened in O3 is seen at the backend's door (support/amendment-3-pieces.ts,
// the recorder) as well as read in the account.
import { expect, test } from '@playwright/test';
import { linesWith } from '../support/amendment-2.js';
import {
  appMenuLink,
  appMenuLinkThrows,
  changingPage,
  chartEntry,
  chartRecord,
  chartRecordNoData,
  chartRecordThrows,
  checkPieces,
  copyOfPieces,
  declares,
  givesReason,
  helpEntry,
  linesNaming,
  missingLibrary,
  needMissingLibrary,
  nowherePiece,
  panel,
  panelNoData,
  panelThrows,
  removePieces,
  stateOf,
  type PiecesRun,
} from '../support/amendment-3-pieces.js';
import { marks } from '../support/marks.js';
import { firstAt, fiveParts, inO3Part } from '../support/test-backend.js';

test.afterAll(() => {
  removePieces();
});

const long = 50 * 60_000;

/** One run of the command for each copy, shared by the tests that look at it. */
const runs = new Map<keyof typeof declares, Promise<PiecesRun>>();
function theRunOf(what: keyof typeof declares): Promise<PiecesRun> {
  const there = runs.get(what);
  if (there !== undefined) return there;
  const started = checkPieces(copyOfPieces(what, declares[what]));
  runs.set(what, started);
  return started;
}

/** The run on a copy that asks its site for a library O4 gives a module and O3 does not. */
let withoutLibrary: Promise<PiecesRun> | undefined;
function theRunWithoutLibrary(): Promise<PiecesRun> {
  withoutLibrary ??= (() => {
    const folder = copyOfPieces('script-not-loaded', declares.chart);
    needMissingLibrary(folder);
    return checkPieces(folder);
  })();
  return withoutLibrary;
}

/** The module is right in O4: whatever is red is red for O3 alone. */
function expectFivePassed({ lines, said }: PiecesRun): void {
  for (const part of fiveParts) {
    expect(firstAt(lines, part, 'passed'), `${part}: passed\n${said}`).toBeGreaterThanOrEqual(0);
    expect(firstAt(lines, part, 'RED'), `${part}: never RED\n${said}`).toBe(-1);
  }
}

function expectPassed(run: PiecesRun): void {
  expectFivePassed(run);
  expect(
    firstAt(run.lines, inO3Part, 'passed'),
    `${inO3Part}: passed\n${run.said}`,
  ).toBeGreaterThanOrEqual(0);
  expect(run.ran.code, `check:module passes\n${run.said}`).toBe(0);
}

function expectRedInO3(run: PiecesRun): void {
  expectFivePassed(run);
  expect(
    firstAt(run.lines, inO3Part, 'RED'),
    `${inO3Part}: RED\n${run.said}`,
  ).toBeGreaterThanOrEqual(0);
  expect(firstAt(run.lines, inO3Part, 'passed'), `${inO3Part}: never passed\n${run.said}`).toBe(-1);
  expect(run.ran.code, `check:module fails with exit code 1\n${run.said}`).toBe(1);
}

/** The account says it opened the piece; and the piece was on the screen in O3, with its data. */
function expectOpened(run: PiecesRun, name: string, where: 'on a chart' | 'anywhere'): void {
  expect(stateOf(run, name), `the account says ${name} was opened\n${run.said}`).toBe('opened');
  const calls = run.inO3.filter((one) => one.piece === name);
  const drawn = calls.filter((one) => one.drawn);
  expect(drawn, `${name} was on the screen in O3, with its data\n${run.said}`).not.toEqual([]);
  if (where === 'anywhere') return;
  // 304: the same answer as the browser was given a moment before, which it kept.
  const read = calls
    .filter((one) => !one.drawn && [200, 304].includes(one.status))
    .map((one) => one.patient);
  expect(
    drawn.filter((one) => one.patient !== '' && read.includes(one.patient)),
    `${name} was on the chart of a patient the backend has, and showed that patient's name\n${run.said}`,
  ).not.toEqual([]);
}

function expectFailed(run: PiecesRun, name: string): void {
  expect(stateOf(run, name), `the account says ${name} failed\n${run.said}`).toBe('failed');
}

// ---------------------------------------------------------------------------------------------
// 52. What it opened.
// ---------------------------------------------------------------------------------------------

test.describe('52. The one command runs it: pieces', () => {
  test(
    "52a. a piece for a patient chart's slot is opened on a patient's chart in O3, draws and reads its data",
    marks('52a-chart-piece', '@piece'),
    async () => {
      test.setTimeout(long);
      const run = await theRunOf('chart');
      expectPassed(run);
      expectOpened(run, chartRecord, 'on a chart');
    },
  );

  test(
    '52b. a workspace is opened in O3, draws and reads its data',
    marks('52b-workspace', '@piece'),
    async () => {
      test.setTimeout(long);
      const run = await theRunOf('panel');
      expectPassed(run);
      expectOpened(run, panel, 'on a chart');
    },
  );

  test(
    '52c. a piece in the app menu is opened in O3, draws and reads its data',
    marks('52c-app-menu', '@piece'),
    async () => {
      test.setTimeout(long);
      const run = await theRunOf('appMenu');
      expectPassed(run);
      expectOpened(run, appMenuLink, 'anywhere');
    },
  );

  test(
    '52d. a module that declares no page has every one of its pieces opened in O3',
    marks('52d-no-page', '@piece'),
    async () => {
      test.setTimeout(long);
      const run = await theRunOf('chart');
      expectPassed(run);
      for (const { name } of declares.chart.extensions) expectOpened(run, name, 'on a chart');
    },
  );

  test(
    '52e. the account names every page, piece and workspace the module declares, each with what became of it',
    marks('52e-names-all', '@piece'),
    async () => {
      test.setTimeout(long);
      const run = await theRunOf('everything');
      expectFivePassed(run);
      const states = Object.fromEntries(
        [
          declares.everything.o4Routes[0]?.path ?? '',
          changingPage.path,
          chartEntry,
          chartRecord,
          appMenuLink,
          helpEntry,
          panel,
          nowherePiece,
        ].map((name) => [name, stateOf(run, name)]),
      );
      expect(states, `what the account says of each\n${run.said}`).toEqual({
        'made-up-pieces': 'opened',
        // The project owner's exception allows this one; opening it with a made-up value is as good.
        [changingPage.path]: expect.stringMatching(/^(not )?opened$/) as unknown as string,
        [chartEntry]: 'opened',
        [chartRecord]: 'opened',
        [appMenuLink]: 'opened',
        [helpEntry]: 'opened',
        [panel]: 'opened',
        [nowherePiece]: 'not opened',
      });
      for (const name of [changingPage.path, nowherePiece]) {
        if (stateOf(run, name) !== 'not opened') continue;
        expect(
          linesNaming(run, name).filter(givesReason),
          `the account says why ${name} was not opened\n${run.said}`,
        ).not.toEqual([]);
      }
    },
  );
});

// ---------------------------------------------------------------------------------------------
// 53. It goes red.
// ---------------------------------------------------------------------------------------------

test.describe('53. It goes red: pieces', () => {
  test(
    "53a. check:module fails, and names the piece, with a chart's piece that throws in O3",
    marks('53a-chart-piece-throws', '@piece'),
    async () => {
      test.setTimeout(long);
      const run = await theRunOf('chartFails');
      expectRedInO3(run);
      expectFailed(run, chartRecordThrows);
    },
  );

  test(
    "53a. check:module fails, and names the piece, with a chart's piece whose data cannot be read in O3",
    marks('53a-chart-piece-no-data', '@piece'),
    async () => {
      test.setTimeout(long);
      const run = await theRunOf('chartFails');
      expectRedInO3(run);
      expectFailed(run, chartRecordNoData);
    },
  );

  test(
    '53b. check:module fails, and names the workspace, with a workspace that throws in O3',
    marks('53b-workspace-throws', '@piece'),
    async () => {
      test.setTimeout(long);
      const run = await theRunOf('panelFails');
      expectRedInO3(run);
      expectFailed(run, panelThrows);
    },
  );

  test(
    '53b. check:module fails, and names the workspace, with a workspace whose data cannot be read in O3',
    marks('53b-workspace-no-data', '@piece'),
    async () => {
      test.setTimeout(long);
      const run = await theRunOf('panelFails');
      expectRedInO3(run);
      expectFailed(run, panelNoData);
    },
  );

  test(
    '53c. check:module fails, and names the piece, with an app menu piece that throws in O3',
    marks('53c-app-menu-throws', '@piece'),
    async () => {
      test.setTimeout(long);
      const run = await theRunOf('appMenuFails');
      expectRedInO3(run);
      expectFailed(run, appMenuLinkThrows);
    },
  );

  test(
    '53d. check:module fails when nothing the module declares could be opened in O3, and says so',
    marks('53d-nothing-opened', '@piece'),
    async () => {
      test.setTimeout(long);
      const run = await theRunOf('nothingToOpen');
      expectRedInO3(run);
      expect(stateOf(run, nowherePiece), `${nowherePiece}: not opened\n${run.said}`).toBe(
        'not opened',
      );
      expect(
        linesNaming(run, nowherePiece).filter(givesReason),
        `the account says why ${nowherePiece} was not opened\n${run.said}`,
      ).not.toEqual([]);
    },
  );

  test(
    '53e. check:module fails, though the other pieces open, with one piece that could not be opened in O3',
    marks('53e-one-not-opened', '@piece'),
    async () => {
      test.setTimeout(long);
      const run = await theRunOf('everything');
      expectRedInO3(run);
      // The one thing in the way is the piece with no place: everything else was opened.
      expectOpened(run, chartRecord, 'on a chart');
      expectOpened(run, panel, 'on a chart');
      expectOpened(run, appMenuLink, 'anywhere');
      expect(stateOf(run, nowherePiece), `${nowherePiece}: not opened\n${run.said}`).toBe(
        'not opened',
      );
    },
  );

  test(
    '53f. check:module fails, and opens none of its pieces, with a module whose script O3 cannot load',
    marks('53f-script-not-loaded', '@piece'),
    async () => {
      test.setTimeout(long);
      const run = await theRunWithoutLibrary();
      expect(run.inO3, `the plant took: no piece of it ran in O3\n${run.said}`).toEqual([]);
      expectRedInO3(run);
      for (const { name } of declares.chart.extensions) {
        expect(
          ['failed', 'not opened'],
          `the account says ${name} failed or was not opened\n${run.said}`,
        ).toContain(stateOf(run, name));
      }
    },
  );

  test(
    "53f. in that run, the account says that the module's script did not load",
    marks('53f-says-not-loaded', '@piece'),
    async () => {
      test.setTimeout(long);
      const run = await theRunWithoutLibrary();
      expect(
        linesWith(
          run.account,
          /\bin O3\b/,
          new RegExp(
            `\\b${missingLibrary}\\b|\\b(not|never|cannot|failed to)( be)? load(ed)?\\b`,
            'i',
          ),
        ),
        `the account says the script did not load, or names the library ${missingLibrary}\n${run.said}`,
      ).not.toEqual([]);
    },
  );
});
