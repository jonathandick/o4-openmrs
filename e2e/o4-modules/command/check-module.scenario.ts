// specs/o4-modules.md, scenarios 12 and 13: one command checks a module,
// `npm run check:module -- <folder>`, run from this repo. Moment 2 (the check plan: "The command
// itself, run on the made-up module and on its faulty copies").
//
// Scenario 13's first two cases ("one of the module's own tests made to fail", "the same with one
// of its browser scenarios") were written on 18 Dec 2026 by a checks session from the spec and
// "The builder's interface" alone (how a module's tests and browser scenarios are written, the
// part lines `check:module: <part>: running` then `passed` or `RED`, exit code 1); the command's
// code was not read. Each adds one failing file to a copy of the made-up module outside the repo;
// the made-up module itself is never changed. They are the cases that catch planted fault 4
// ("check:module reports the build's result and ignores the module's own tests").
import { expect, test } from '@playwright/test';
import { run, tail } from '../../site/support/commands.js';
import { madeUp } from '../support/env.js';
import { marks } from '../support/marks.js';
import { addFile, copyOfMadeUp, removeCopies } from '../support/module.js';

test.afterAll(() => {
  removeCopies();
});

const checkModule = (folder: string) =>
  run('npm', ['run', 'check:module', '--', folder], { timeoutMs: 45 * 60_000 });

test(
  '12. check:module passes on the made-up module and names each part it ran',
  marks('12-passes', '@piece'),
  async () => {
    test.setTimeout(50 * 60_000);
    const dir = copyOfMadeUp('check-module');
    const ran = await checkModule(dir);
    const output = `exit code ${String(ran.code)}:\n${tail(ran.output, 60)}`;
    expect(ran.code, `check:module passes\n${output}`).toBe(0);
    for (const [part, said] of [
      ['the rules', /\brules\b/i],
      ['the build', /\bbuild\b/i],
      ['the smoke test', /\bsmoke\b/i],
      ["the module's tests", /\bmodule'?s (own )?tests\b/i],
      ["the module's browser scenarios", /\bbrowser scenarios\b/i],
    ] as const) {
      expect(ran.output, `the output names ${part}\n${output}`).toMatch(said);
    }
  },
);

test(
  '13. check:module fails, and names the file, with a file from scenario 6 added',
  marks('13-screen-calls-backend', '@piece'),
  async () => {
    test.setTimeout(50 * 60_000);
    const dir = copyOfMadeUp('check-module-red');
    const file = 'src/screen-calls-fetch.js';
    addFile(
      dir,
      file,
      `export function load() {\n  return fetch('/openmrs/ws/rest/v1/session');\n}\n`,
    );
    const ran = await checkModule(dir);
    const output = `exit code ${String(ran.code)}:\n${tail(ran.output, 60)}`;
    expect(ran.code, `check:module fails\n${output}`).not.toBe(0);
    expect(ran.code, `check:module ends by itself\n${output}`).not.toBeNull();
    expect(ran.output, `the output names the module\n${output}`).toContain(madeUp.name);
    expect(ran.output, `the output names the file\n${output}`).toContain(file);
  },
);

/** The interface: each part's line, `check:module: <part>: passed` or `RED`. */
const partSaid = (part: string, result: 'passed' | 'RED'): RegExp =>
  new RegExp(`check:module: ${part}: ${result}\\b`);

test(
  "13. check:module fails, and names the test, with one of the module's own tests made to fail",
  marks('13-module-test-fails', '@piece'),
  async () => {
    test.setTimeout(50 * 60_000);
    const dir = copyOfMadeUp('check-module-test-red');
    const file = 'src/clinical/made-to-fail.test.js';
    const name = 'made to fail by the check of scenario 13';
    addFile(
      dir,
      file,
      `import { describe, expect, it } from 'vitest';\nimport { ageInYears } from './age.js';\n\ndescribe('ageInYears, ${name}', () => {\n  it('${name}', () => {\n    expect(ageInYears('2000-06-15', new Date(2020, 5, 15))).toBe(21);\n  });\n});\n`,
    );
    const ran = await checkModule(dir);
    const output = `exit code ${String(ran.code)}:\n${tail(ran.output, 80)}`;
    expect(ran.code, `check:module fails with exit code 1\n${output}`).toBe(1);
    expect(ran.output, `the output names the test's file\n${output}`).toContain(
      'made-to-fail.test.js',
    );
    expect(ran.output, `the output names the test\n${output}`).toContain(name);
    expect(ran.output, `the module's tests are RED\n${output}`).toMatch(
      partSaid("the module's tests", 'RED'),
    );
    for (const part of ['the rules', 'the build', "the module's browser scenarios"]) {
      expect(ran.output, `${part}: passed (the red is the test's alone)\n${output}`).toMatch(
        partSaid(part, 'passed'),
      );
    }
  },
);

test(
  '13. check:module fails, and names the scenario, with one of its browser scenarios made to fail',
  marks('13-browser-scenario-fails', '@piece'),
  async () => {
    test.setTimeout(50 * 60_000);
    const dir = copyOfMadeUp('check-module-scenario-red');
    const file = 'scenarios/made-to-fail.scenario.js';
    const name = 'made to fail by the check of scenario 13';
    addFile(
      dir,
      file,
      `import { expect, test } from '@playwright/test';\n\ntest('${name}', async ({ page }) => {\n  await page.goto('made-up-module');\n  await expect(page.locator('[data-made-up-module-screen]')).toBeVisible();\n  await expect(page.locator('[data-made-up-module-screen]')).toContainText('Words that are not on the made-up screen', { timeout: 5000 });\n});\n`,
    );
    const ran = await checkModule(dir);
    const output = `exit code ${String(ran.code)}:\n${tail(ran.output, 80)}`;
    expect(ran.code, `check:module fails with exit code 1\n${output}`).toBe(1);
    expect(ran.output, `the output names the scenario's file\n${output}`).toContain(
      'made-to-fail.scenario.js',
    );
    expect(ran.output, `the output names the scenario\n${output}`).toContain(name);
    expect(ran.output, `the module's browser scenarios are RED\n${output}`).toMatch(
      partSaid("the module's browser scenarios", 'RED'),
    );
    for (const part of ['the rules', 'the build', "the module's tests"]) {
      expect(ran.output, `${part}: passed (the red is the scenario's alone)\n${output}`).toMatch(
        partSaid(part, 'passed'),
      );
    }
  },
);
