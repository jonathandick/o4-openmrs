// specs/o4-modules.md, amendment 3, scenarios 52 to 54: the part "in O3" of
// `npm run check:module -- <folder>`. Moment 2 (the amendment's check plan: "The one command, on
// the made-up module and its copies"), with the Docker backend.
//
// Written on 24 Dec 2026 by a checks session from the amendment's text and the interfaces the spec
// already states (the part lines `check:module: <part>: running` then `passed` or `RED`, the
// account, exit code 0 only when every part passed and 1 otherwise). Nothing of the amendment was
// built, and scripts/check-module.sh was not read. The part prints like every other part (the
// project owner's yes of 24 Dec 2026; the decisions record).
//
// The amendment says what the output must tell but not in which words, so lines are looked in for
// words, never matched whole: README, "For the builder of amendment 3", gives lines that pass.
import { expect, test } from '@playwright/test';
import { run, tail, type Ran } from '../../site/support/commands.js';
import { accountOf, editPackage, linesWith } from '../support/amendment-2.js';
import { copyThatFailsInO3 } from '../support/amendment-3.js';
import { madeUp } from '../support/env.js';
import { marks } from '../support/marks.js';
import { copyOfMadeUp, removeCopies } from '../support/module.js';
import {
  firstAt,
  fiveParts,
  inO3Part,
  otherParts,
  partLines,
  type PartLine,
} from '../support/test-backend.js';

test.afterAll(() => {
  removeCopies();
});

const checkModule = (folder: string): Promise<Ran> =>
  run('npm', ['run', 'check:module', '--', folder], { timeoutMs: 45 * 60_000 });

const shown = (ran: Ran, lines = 100): string =>
  `exit code ${String(ran.code)}${ran.timedOut ? ' (timed out)' : ''} after ${ran.seconds.toFixed(0)} s:\n${tail(ran.output, lines)}`;

/** Each of the five parts there were before said `passed`, and none said `RED`. */
function expectFivePassed(lines: PartLine[], output: string): void {
  for (const part of fiveParts) {
    expect(firstAt(lines, part, 'passed'), `${part}: passed\n${output}`).toBeGreaterThanOrEqual(0);
    expect(firstAt(lines, part, 'RED'), `${part}: never RED\n${output}`).toBe(-1);
  }
}

/** The page's address, as a word of its own: not the start of the piece's name. */
const pageAddress = new RegExp(`(^|[^\\w-])${madeUp.screen.path}(?![\\w-])`);

/**
 * Lines that name the module's page. The module's name and its folder both end in the page's
 * address, so they are taken out of each line first.
 */
const linesNamingThePage = (lines: string[], folder: string): string[] =>
  linesWith(
    lines.map((line) => line.replaceAll(folder, '').replaceAll(madeUp.name, '')),
    pageAddress,
  );

// ---------------------------------------------------------------------------------------------
// 52. The one command runs it.
// ---------------------------------------------------------------------------------------------

let asItStands: Promise<{ ran: Ran; folder: string }> | undefined;
function theRun(): Promise<{ ran: Ran; folder: string }> {
  asItStands ??= (async () => {
    const folder = copyOfMadeUp('52-in-o3');
    return { ran: await checkModule(folder), folder };
  })();
  return asItStands;
}

test.describe('52. The one command runs it', () => {
  test(
    '52. check:module passes on the made-up module, and its output and account name the part "in O3" and the page it opened',
    marks('52-runs-it', '@piece'),
    async () => {
      test.setTimeout(50 * 60_000);
      const { ran, folder } = await theRun();
      const output = shown(ran);
      expect(ran.code, `check:module passes\n${output}`).toBe(0);
      const lines = partLines(ran.output);
      expectFivePassed(lines, output);
      const running = firstAt(lines, inO3Part, 'running');
      expect(running, `${inO3Part}: running\n${output}`).toBeGreaterThanOrEqual(0);
      expect(firstAt(lines, inO3Part, 'passed'), `${inO3Part}: passed\n${output}`).toBeGreaterThan(
        running,
      );
      expect(firstAt(lines, inO3Part, 'RED'), `${inO3Part}: never RED\n${output}`).toBe(-1);

      const account = accountOf(ran.output, lines);
      const said = `the account:\n${account.join('\n')}`;
      expect(
        linesNamingThePage(linesWith(account, /\bin O3\b/), folder),
        `the account's line for "in O3" names the page it opened, ${madeUp.screen.path}\n${said}`,
      ).not.toEqual([]);
    },
  );

  test(
    '52. in that run, the account names the piece it opened in O3',
    marks('52-names-the-piece', '@piece'),
    async () => {
      test.setTimeout(50 * 60_000);
      const { ran } = await theRun();
      const account = accountOf(ran.output, partLines(ran.output));
      expect(
        linesWith(account, /\bin O3\b/, new RegExp(madeUp.piece.name)),
        `the account's line for "in O3" names the piece it opened, ${madeUp.piece.name}\nthe account:\n${account.join('\n')}`,
      ).not.toEqual([]);
    },
  );
});

// ---------------------------------------------------------------------------------------------
// 53. It goes red.
// ---------------------------------------------------------------------------------------------

test(
  '53. check:module fails, and names the page, with a copy whose page draws in O4 and fails in O3',
  marks('53-goes-red', '@piece'),
  async () => {
    test.setTimeout(50 * 60_000);
    const folder = copyThatFailsInO3('53-goes-red');
    const ran = await checkModule(folder);
    const output = shown(ran);
    expect(ran.code, `check:module fails with exit code 1\n${output}`).toBe(1);
    const lines = partLines(ran.output);
    expect(firstAt(lines, inO3Part, 'RED'), `${inO3Part}: RED\n${output}`).toBeGreaterThanOrEqual(
      0,
    );
    expect(firstAt(lines, inO3Part, 'passed'), `${inO3Part}: never passed\n${output}`).toBe(-1);
    // The page draws in O4: the module's own browser scenario, which opens it there, passed.
    expectFivePassed(lines, output);
    expect(
      linesWith(
        linesNamingThePage(ran.output.split('\n'), folder),
        /\b(RED|fail(s|ed)?|error|not drawn?|did not)\b/i,
      ),
      `a line names the page, ${madeUp.screen.path}, and says it failed\n${output}`,
    ).not.toEqual([]);
  },
);

// ---------------------------------------------------------------------------------------------
// 54. A module for O4 only.
// ---------------------------------------------------------------------------------------------

const reason = 'Its page is drawn by something only O4 has, made up by the check of scenario 54.';

test.describe('54. A module for O4 only', () => {
  test(
    "54. with o4Only declared, the part is not run, the account gives the module's reason, and the other parts are as before",
    marks('54-o4-only', '@piece'),
    async () => {
      test.setTimeout(50 * 60_000);
      // The copy that fails in O3: were the part run all the same, it would be RED.
      const folder = copyThatFailsInO3('54-o4-only');
      editPackage(folder, (raw) => {
        raw['o4Only'] = reason;
      });
      const ran = await checkModule(folder);
      const output = shown(ran);
      expect(ran.code, `check:module passes\n${output}`).toBe(0);
      const lines = partLines(ran.output);
      expect(otherParts(lines), `no part but the five ran\n${output}`).toEqual([]);
      for (const part of fiveParts) {
        expect(
          firstAt(lines, part, 'running'),
          `${part}: running\n${output}`,
        ).toBeGreaterThanOrEqual(0);
      }
      expectFivePassed(lines, output);
      const account = accountOf(ran.output, lines);
      const said = `the account:\n${account.join('\n')}`;
      expect(account.join('\n'), `the account gives the reason\n${said}`).toContain(reason);
      expect(
        linesWith(account, /\bin O3\b/, /\bnot run\b/i),
        `the account says "in O3" was not run\n${said}`,
      ).not.toEqual([]);
    },
  );

  test(
    '54. with o4Only declared and empty, check:module is red and names o4Only',
    marks('54-o4-only-empty', '@piece'),
    async () => {
      test.setTimeout(50 * 60_000);
      const folder = copyOfMadeUp('54-o4-only-empty');
      editPackage(folder, (raw) => {
        raw['o4Only'] = '';
      });
      const ran = await checkModule(folder);
      const output = shown(ran);
      expect(ran.code, `check:module is red, exit code 1\n${output}`).toBe(1);
      expect(ran.output, `the output names o4Only\n${output}`).toContain('o4Only');
    },
  );
});
