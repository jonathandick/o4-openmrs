// The opt-in part "the scenarios in O3" of `npm run check:module -- <folder> --scenarios-in-o3
// [--with <other folder>]` (README.md, "A module's own scenarios inside O3"). Moment 2, with the
// Docker backend.
//
// Written on 29 Dec 2026 by the session that built the part, in the same sitting: it marked its own
// work, which is weaker than the other checks of this folder. The faults planted for them are in
// docs/trials/module-scenarios-in-o3.md.
//
// so3-1 to so3-3 run the whole command. so3-4 on run the part alone, on wrong modules (20 s each).
import { existsSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { removePieces } from '../support/amendment-3-pieces.js';
import { madeUp } from '../support/env.js';
import { marks } from '../support/marks.js';
import { copyOfMadeUp, removeCopies } from '../support/module.js';
import {
  checkModuleWith,
  copyBesideAnother,
  copyThatDrawsLess,
  copyThatRenamesItsSettings,
  copyWhoseBrowserSetUpThrows,
  copyWithScenario,
  countsOf,
  declareNotRun,
  onlyO4Because,
  partAlone,
  passedOverBecause,
  scenariosInO3Part,
  statesOf,
  titles,
  type PartRun,
} from '../support/scenarios-in-o3.js';
import {
  firstAt,
  fiveParts,
  inO3Part,
  partLines,
  settingScenario,
} from '../support/test-backend.js';

test.setTimeout(50 * 60_000);

test.afterAll(() => {
  removePieces();
  removeCopies();
});

/** The parts the output names, in order, and how each ended. */
const ended = (run: PartRun): string[] =>
  partLines(run.ran.output)
    .filter((line) => line.said !== 'running')
    .map((line) => `${line.part}: ${line.said}`);

const counts = (passed: number, failed: number, notRun: number): string =>
  `${madeUp.name}: ${String(passed + failed + notRun)} scenarios: ${String(passed)} passed, ${String(failed)} failed, ${String(notRun)} not run`;

test(
  'so3-1. with --scenarios-in-o3, a module whose scenario fails only inside O3 is RED for that part alone, which names the scenario; the scenarios that did not run are "not run" with their reasons, and not counted as passed',
  marks('so3-1-fails-only-in-o3', '@piece'),
  async () => {
    const run = await checkModuleWith(copyThatDrawsLess(), '--scenarios-in-o3');
    const lines = partLines(run.ran.output);
    for (const part of [...fiveParts, inO3Part]) {
      expect(firstAt(lines, part, 'passed'), `${part}: passed\n${run.said}`).not.toBe(-1);
    }
    expect(ended(run).at(-1), run.said).toBe(`${scenariosInO3Part}: RED`);
    expect(run.ran.code, `the command's exit code\n${run.said}`).toBe(1);

    expect(statesOf(run, titles.failsInO3), run.said).toEqual(['failed']);
    expect(statesOf(run, titles.passes), run.said).toEqual(['passed']);
    expect(statesOf(run, titles.own), run.said).toEqual(['passed']);
    expect(statesOf(run, titles.onlyO4), run.said).toEqual(['not run']);
    expect(statesOf(run, titles.passedOver), run.said).toEqual(['not run']);
    for (const [title, why] of [
      [titles.onlyO4, onlyO4Because],
      [titles.passedOver, passedOverBecause],
    ] as const) {
      expect(
        run.lines.filter((line) => line.includes(title) && line.endsWith(`: ${why}`)),
        `the reason ${title} did not run\n${run.said}`,
      ).toHaveLength(1);
    }
    expect(countsOf(run, madeUp.name), run.said).toBe(counts(2, 1, 2));
  },
);

test(
  'so3-2. without the option, the same module passes with the parts it had before, and the output says nothing of the new part',
  marks('so3-2-no-opt-in', '@piece'),
  async () => {
    const run = await checkModuleWith(copyThatDrawsLess());
    expect(ended(run), run.said).toEqual(
      [
        'the rules',
        'the build',
        "the module's tests",
        'the smoke test',
        "the module's browser scenarios",
        inO3Part,
      ].map((part) => `${part}: passed`),
    );
    expect(run.ran.code, run.said).toBe(0);
    expect(run.ran.output, run.said).not.toMatch(/scenarios in O3/);
  },
);

test(
  "so3-3. with --with <other folder>, one O3 holds both modules: the other's set-up is run, both modules' settings and scenarios are there, and a module's own renaming of its settings file reaches O3",
  marks('so3-3-two-modules', '@piece'),
  async () => {
    const other = copyBesideAnother();
    const run = await checkModuleWith(
      copyThatRenamesItsSettings(),
      '--scenarios-in-o3',
      '--with',
      other,
    );
    expect(ended(run).at(-1), run.said).toBe(`${scenariosInO3Part}: passed`);
    expect(run.ran.code, run.said).toBe(0);
    expect(existsSync(path.join(other, 'test-backend', 'was-run.txt')), run.said).toBe(true);
    expect(statesOf(run, settingScenario), run.said).toEqual(['passed']);
    expect(countsOf(run, madeUp.name), run.said).toBe(counts(3, 0, 0));
    expect(statesOf(run, 'the first module is in the same O3'), run.said).toEqual(['passed']);
    expect(countsOf(run, '@o4-fixtures/made-up-pieces'), run.said).toMatch(
      /: 2 scenarios: 2 passed, 0 failed, 0 not run$/,
    );
  },
);

test.describe('the part alone', () => {
  test(
    'so3-4. a scenario that passes itself over in O3 and gives no reason is "not run" and turns the part red',
    marks('so3-4-silent-skip', '@piece'),
    async () => {
      const title = 'passed over in O3 without a word';
      const run = await partAlone(
        copyWithScenario(
          'silent-skip',
          `test('${title}', async ({ page }) => {\n  await page.goto('made-up-module');\n  test.skip(await page.evaluate(() => 'singleSpaNavigate' in window));\n  expect(1).toBe(1);\n});`,
        ),
      );
      expect(statesOf(run, title), run.said).toEqual(['not run']);
      expect(countsOf(run, madeUp.name), run.said).toBe(counts(1, 0, 1));
      expect(run.ran.code, run.said).toBe(1);
    },
  );

  test(
    'so3-5. a scenario marked as one that must fail is not counted as passed',
    marks('so3-5-must-fail', '@piece'),
    async () => {
      const title = 'marked as one that must fail';
      const run = await partAlone(
        copyWithScenario('must-fail', `test.fail('${title}', () => {\n  expect(1).toBe(2);\n});`),
      );
      expect(statesOf(run, title), run.said).toEqual(['failed']);
      expect(countsOf(run, madeUp.name), run.said).toBe(counts(1, 1, 0));
      expect(run.ran.code, run.said).toBe(1);
    },
  );

  test(
    'so3-6. a test.only, which would leave the others out without a word, turns the part red',
    marks('so3-6-only', '@piece'),
    async () => {
      const run = await partAlone(
        copyWithScenario('only', `test.only('alone', () => {\n  expect(1).toBe(1);\n});`),
      );
      expect(run.ran.code, run.said).toBe(1);
      expect(statesOf(run, 'alone'), run.said).not.toContain('passed');
      expect(statesOf(run, titles.own), run.said).not.toContain('passed');
    },
  );

  test(
    'so3-7. when the set-up of its browser run breaks, every scenario is "not run", and the part is red with what broke',
    marks('so3-7-browser-set-up-breaks', '@piece'),
    async () => {
      const run = await partAlone(copyWhoseBrowserSetUpThrows());
      expect(statesOf(run, titles.own), run.said).toEqual(['not run']);
      expect(countsOf(run, madeUp.name), run.said).toBe(counts(0, 0, 1));
      expect(run.lines.join('\n'), run.said).toContain('made to break by a check');
      expect(run.ran.code, run.said).toBe(1);
    },
  );

  for (const { id, what, declared, words } of [
    {
      id: 'so3-8-declares-no-scenario',
      what: 'so3-8. a declaration that names no scenario of the module turns the part red',
      declared: { 'no such scenario': 'A made-up reason.' },
      words: 'no such scenario',
    },
    {
      id: 'so3-9-declares-no-reason',
      what: 'so3-9. a declaration without a reason turns the part red, and the scenario is run',
      declared: { [titles.own]: ' ' },
      words: 'is not a sentence',
    },
  ]) {
    test(what, marks(id, '@piece'), async () => {
      const dir = copyOfMadeUp(id);
      declareNotRun(dir, declared);
      const run = await partAlone(dir);
      expect(run.lines.join('\n'), run.said).toContain(words);
      expect(statesOf(run, titles.own), run.said).toEqual(['passed']);
      expect(run.ran.code, run.said).toBe(1);
    });
  }

  test(
    'so3-10. a module that declares every scenario as not run is red: nothing was shown',
    marks('so3-10-all-declared', '@piece'),
    async () => {
      const dir = copyOfMadeUp('all-declared');
      declareNotRun(dir, { [titles.own]: 'A made-up reason.' });
      const run = await partAlone(dir);
      expect(statesOf(run, titles.own), run.said).toEqual(['not run']);
      expect(countsOf(run, madeUp.name), run.said).toBe(counts(0, 0, 1));
      expect(run.ran.code, run.said).toBe(1);
    },
  );

  test(
    "so3-11. when the other module's set-up fails, no scenario of either is run, and the part is red",
    marks('so3-11-other-set-up-fails', '@piece'),
    async () => {
      const run = await partAlone(copyOfMadeUp('beside'), copyBesideAnother(`process.exit(3);\n`));
      expect(run.lines.join('\n'), run.said).toContain('the set-up of @o4-fixtures/made-up-pieces');
      expect(
        run.lines.filter((line) => /^passed: /.test(line)),
        run.said,
      ).toEqual([]);
      expect(
        run.lines.filter((line) => / not run, /.test(line)),
        run.said,
      ).toHaveLength(2);
      expect(run.ran.code, run.said).toBe(1);
    },
  );
});
