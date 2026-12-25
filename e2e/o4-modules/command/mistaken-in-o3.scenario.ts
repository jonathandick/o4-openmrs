// specs/o4-modules.md, amendment 3, scenarios 52 and 53: what the part "in O3" of
// `npm run check:module -- <folder>` must not mistake for something else. Moment 2, with the
// Docker backend.
//
// Written on 25 Dec 2026 by a checks session after docs/trials/modules-in-o3-planted-faults-2.md:
// eleven planted faults (G H I L O Q R S T U V) slipped every check there was, though the built
// part is right in all eleven. One check for each, in the order of the harm the fault does. README,
// "What the part in O3 must not mistake", has the table, and says which checks hold the part to
// what it does "as built" because the spec does not say.
//
// Six runs of the command. Every copy passes the command's five other parts.
import { expect, test } from '@playwright/test';
import { linesWith } from '../support/amendment-2.js';
import {
  callsOf,
  copyThatMisleads,
  emptyLink,
  emptyRecord,
  goodLink,
  goodPanel,
  linkNoData,
  lonePanel,
  namedPatient,
  olderPanel,
  otherPatientRecord,
  ownPage,
  part,
  partTwo,
  patientsNamed,
  titleOnlyAfter,
  titleOnlyFirst,
  topBarPiece,
  undeclaredWindow,
  wideRecord,
  type Mistaken,
} from '../support/amendment-3-mistaken.js';
import {
  checkPieces,
  givesReason,
  linesNaming,
  removePieces,
  stateOf,
  type PiecesRun,
  type State,
} from '../support/amendment-3-pieces.js';
import { marks } from '../support/marks.js';
import { firstAt, fiveParts, inO3Part } from '../support/test-backend.js';

test.setTimeout(50 * 60_000);

test.afterAll(() => {
  removePieces();
});

/** One run of the command for each copy, shared by the tests that look at it. */
const runs = new Map<Mistaken, Promise<PiecesRun>>();
function theRunOf(what: Mistaken): Promise<PiecesRun> {
  const there = runs.get(what);
  if (there !== undefined) return there;
  const started = checkPieces(copyThatMisleads(what));
  runs.set(what, started);
  return started;
}

/** The module is right in O4, the part "in O3" is RED, and so is the command. */
function expectRedInO3Alone({ lines, said, ran }: PiecesRun): void {
  for (const one of fiveParts) {
    expect(firstAt(lines, one, 'passed'), `${one}: passed\n${said}`).not.toBe(-1);
    expect(firstAt(lines, one, 'RED'), `${one}: never RED\n${said}`).toBe(-1);
  }
  expect(firstAt(lines, inO3Part, 'RED'), `${inO3Part}: RED\n${said}`).not.toBe(-1);
  expect(firstAt(lines, inO3Part, 'passed'), `${inO3Part}: never passed\n${said}`).toBe(-1);
  expect(ran.code, `check:module fails with exit code 1\n${said}`).toBe(1);
}

const expectState = (run: PiecesRun, name: string, state: State): void => {
  expect(stateOf(run, name), `what the account says of ${name}\n${run.said}`).toBe(state);
};

/** The piece itself said, from O3, that its data was on the screen. */
const expectDrawn = (run: PiecesRun, name: string): void => {
  expect(
    callsOf(run, name).filter((one) => one.drawn),
    `${name} was on the screen in O3, with its data\n${run.said}`,
  ).not.toEqual([]);
};

/** The plant took: the piece never said, from O3, that it was on the screen. */
const expectNeverDrawn = (run: PiecesRun, name: string): void => {
  expect(
    callsOf(run, name).filter((one) => one.drawn),
    `${name} was never on the screen in O3\n${run.said}`,
  ).toEqual([]);
};

/** It drew in O4 (the module's own scenario passed) and nothing in O3: `failed`. */
function expectEmptyIsFailed(run: PiecesRun, name: string): void {
  expectNeverDrawn(run, name);
  expectRedInO3Alone(run);
  expectState(run, name, 'failed');
}

test.describe('53. It goes red: what it must not mistake', () => {
  test(
    "53j. check:module fails, and names the piece, with a chart's piece that draws nothing in O3 and gives no error",
    marks('53j-empty-piece', '@piece'),
    async () => {
      const run = await theRunOf('empty');
      expectEmptyIsFailed(run, emptyRecord);
    },
  );

  test(
    "53k. check:module fails, and names the piece, with a piece that draws nothing in O3 in a menu where O3's own entries are drawn",
    marks('53k-empty-among-others', '@piece'),
    async () => {
      const run = await theRunOf('empty');
      expectEmptyIsFailed(run, emptyLink);
    },
  );

  test(
    '53l. check:module fails, and names the workspace, with a workspace that is only its title bar in O3',
    marks('53l-title-only', '@piece'),
    async () => {
      const run = await theRunOf('empty');
      expectEmptyIsFailed(run, titleOnlyFirst);
    },
  );

  test(
    '53m. check:module fails, and names the piece, with a piece that throws on the home page of O3 and draws on a later one',
    marks('53m-fails-in-one-place', '@piece'),
    async () => {
      const run = await theRunOf('failsInOnePlace');
      // The later place is a real one: the part opens the page, and the piece is on it.
      expectDrawn(run, topBarPiece);
      expectRedInO3Alone(run);
      expectState(run, ownPage, 'opened');
      expectState(run, topBarPiece, 'failed');
    },
  );

  test(
    "53n. check:module fails, and gives O3's reason, with a workspace O3 refuses to open",
    marks('53n-workspace-refused', '@piece'),
    async () => {
      const run = await theRunOf('refused');
      expectNeverDrawn(run, lonePanel);
      expectRedInO3Alone(run);
      expectState(run, lonePanel, 'failed');
      expect(
        linesNaming(run, lonePanel).filter((line) => line.includes(undeclaredWindow)),
        `the account gives O3's words, which name the window ${undeclaredWindow}\n${run.said}`,
      ).not.toEqual([]);
      // Nothing else is wrong with the copy.
      expectState(run, goodLink, 'opened');
    },
  );

  test(
    '53o. check:module fails, and names the workspace, with a workspace that is only its title bar in O3, opened after a good one',
    marks('53o-title-only-after-good', '@piece'),
    async () => {
      const run = await theRunOf('empty');
      expectDrawn(run, goodPanel);
      expectState(run, goodPanel, 'opened');
      expectEmptyIsFailed(run, titleOnlyAfter);
    },
  );

  test(
    "53p. check:module says that a piece was not opened when only a piece whose name starts with that one's name was",
    marks('53p-names-that-start-the-same', '@piece'),
    async () => {
      const run = await theRunOf('oneAfterAnother');
      expectNeverDrawn(run, part);
      expectDrawn(run, partTwo);
      expectRedInO3Alone(run);
      expectState(run, part, 'not opened');
      expectState(run, partTwo, 'opened');
    },
  );

  test(
    '53q. check:module fails, names the workspace and says why it was not opened, with a workspace declared under the older key, "workspaces" (as built, not from the spec)',
    marks('53q-older-workspace', '@piece'),
    async () => {
      const run = await theRunOf('olderForm');
      expectRedInO3Alone(run);
      expectState(run, goodLink, 'opened');
      expectState(run, olderPanel, 'not opened');
      expect(
        linesNaming(run, olderPanel).filter(givesReason),
        `the account says why ${olderPanel} was not opened\n${run.said}`,
      ).not.toEqual([]);
    },
  );

  test(
    '53r. check:module fails, and says that nothing was opened, with a module that declares nothing (as built, not from the spec)',
    marks('53r-nothing-declared', '@piece'),
    async () => {
      const run = await theRunOf('nothing');
      expectRedInO3Alone(run);
      expect(
        linesWith(run.account, /\bin O3\b/, /\bnothing\b.*\bopened\b/i),
        `the account says that nothing was opened\n${run.said}`,
      ).not.toEqual([]);
    },
  );

  test(
    "53s. a good piece is said to be opened after a piece whose call to the backend failed, and the failed call is given to that piece's line alone",
    marks('53s-failed-call-of-another', '@piece'),
    async () => {
      const run = await theRunOf('oneAfterAnother');
      expect(
        callsOf(run, linkNoData).map((one) => one.status),
        `the call of ${linkNoData} was answered 404\n${run.said}`,
      ).toContain(404);
      expectRedInO3Alone(run);
      expectState(run, linkNoData, 'failed');
      expectDrawn(run, partTwo);
      expectState(run, partTwo, 'opened');
    },
  );
});

test.describe('52. The one command runs it: what it must not mistake', () => {
  test(
    '52i. the chart opened in O3 is that of the patient the design page names, and no other (as built, not from the spec)',
    marks('52i-whose-chart', '@piece'),
    async () => {
      const run = await theRunOf('empty');
      const named = await patientsNamed(namedPatient);
      expect(named, `the backend has one patient named ${namedPatient}`).toHaveLength(1);
      for (const name of [wideRecord, goodPanel]) {
        expectDrawn(run, name);
        expect(
          [...new Set(callsOf(run, name).map((one) => one.patient))],
          `the patients whose record ${name} read and showed in O3\n${run.said}`,
        ).toEqual(named);
      }
    },
  );

  test(
    "52j. a chart's piece that reads and shows another patient's record is said to be opened (as built, not from the spec)",
    marks('52j-other-patient', '@piece'),
    async () => {
      const run = await theRunOf('empty');
      const named = await patientsNamed(namedPatient);
      expectDrawn(run, otherPatientRecord);
      const read = callsOf(run, otherPatientRecord).map((one) => one.patient);
      expect(
        read.filter((one) => one === '' || named.includes(one)),
        `it read another patient's record only, not that of the chart's\n${run.said}`,
      ).toEqual([]);
      expectState(run, otherPatientRecord, 'opened');
    },
  );
});
