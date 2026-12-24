// specs/o4-modules.md, amendment 2, scenarios 23 to 31 and 42: what `npm run check:module --
// <folder>` does with every check a module has, its own browser settings, the names it gives, its
// account, the type check, and a mocked module. Moment 2 (the amendment's check plan: "The command
// itself, on the made-up module and its copies"), with the Docker backend.
//
// Written on 19 Dec 2026 by a checks session from the amendment's text and the interfaces the spec
// already states (the part lines `check:module: <part>: running` then `passed` or `RED`, the five
// parts' names, "not run, because ...", exit code 0 only when every part passed and 1 otherwise);
// scripts/check-module.sh and the build's code were not read.
//
// The amendment names one new part, "the type check", and says what the output must tell (rule 19)
// but not in which words. So the account is looked in for words, never matched whole: README,
// "For the builder of amendment 2", gives the lines the checks look for.
//
// Copies of the made-up module are made outside the repo, and given what each scenario needs from
// harness/fixtures/o4-module-made-up-amendment-2/ (support/amendment-2.ts). The made-up module
// itself is never changed: scenarios 28 and 30 run the command on it as it stands.
import { rmSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { run, tail, type Ran } from '../../site/support/commands.js';
import {
  accountOf,
  browserKitSetUp,
  browserSettingsFile,
  copyWithKit,
  editPackage,
  linesWith,
  madeUpScenarioFile,
  mockedSentence,
  namesScenario,
  nodeTestCount,
  nodeTestFile,
  nodeTestNames,
  nodeWord,
  packageOf,
  putKit,
  testsAfter,
  timeZoneScenario,
  typeCheckPart,
  vitestTestCount,
  vitestWord,
} from '../support/amendment-2.js';
import { madeUp } from '../support/env.js';
import { marks } from '../support/marks.js';
import { addFile, copyOfMadeUp, removeCopies } from '../support/module.js';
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

const tests = "the module's tests";
const browser = "the module's browser scenarios";

/** Each part named said `passed`, and none said `RED`. */
function expectPassed(lines: PartLine[], parts: readonly string[], output: string): void {
  for (const part of parts) {
    expect(firstAt(lines, part, 'passed'), `${part}: passed\n${output}`).toBeGreaterThanOrEqual(0);
    expect(firstAt(lines, part, 'RED'), `${part}: never RED\n${output}`).toBe(-1);
  }
}

/** `part` said RED and never passed, and no other part said RED: the red is that part's alone. */
function expectRedAlone(lines: PartLine[], part: string, output: string): void {
  expect(firstAt(lines, part, 'RED'), `${part}: RED\n${output}`).toBeGreaterThanOrEqual(0);
  expect(firstAt(lines, part, 'passed'), `${part}: never passed\n${output}`).toBe(-1);
  const others = [
    ...new Set(lines.filter((l) => l.said === 'RED' && l.part !== part).map((l) => l.part)),
  ];
  expect(others, `no other part is RED\n${output}`).toEqual([]);
}

/** Lines of the output that name a file and say it was not run. */
const notRunLines = (output: string, file: string): string[] =>
  linesWith(
    output.split('\n'),
    new RegExp(file.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')),
    /not run/i,
  );

// ---------------------------------------------------------------------------------------------
// 23 and 24. Tests for Node's own runner.
// ---------------------------------------------------------------------------------------------

test.describe("23 and 24. Tests for Node's own runner are run", () => {
  test(
    "23. check:module passes on the made-up module with a second test file for Node's runner, and says two files ran and how many tests each runner ran",
    marks('23-node-tests', '@piece'),
    async () => {
      test.setTimeout(50 * 60_000);
      const dir = copyWithKit('23-node-tests', 'node-tests');
      const ran = await checkModule(dir);
      const output = shown(ran);
      expect(ran.code, `check:module passes\n${output}`).toBe(0);
      const lines = partLines(ran.output);
      expectPassed(lines, fiveParts, output);
      const all = ran.output.split('\n');
      expect(
        linesWith(all, /module'?s tests/i, /\b2 files\b/i),
        `a line says, for the module's tests, that 2 files ran\n${output}`,
      ).not.toEqual([]);
      expect(
        all.some((line) => testsAfter(line, vitestWord).includes(vitestTestCount)),
        `a line says Vitest ran ${String(vitestTestCount)} tests\n${output}`,
      ).toBe(true);
      expect(
        all.some((line) => testsAfter(line, nodeWord).includes(nodeTestCount)),
        `a line says Node's own runner ran ${String(nodeTestCount)} tests\n${output}`,
      ).toBe(true);
    },
  );

  test(
    "24. check:module fails, and names the test, with the test for Node's runner made to fail",
    marks('24-node-test-fails', '@piece'),
    async () => {
      test.setTimeout(50 * 60_000);
      const dir = copyWithKit('24-node-test-fails', 'node-tests');
      const name = 'made to fail by the check of scenario 24';
      addFile(
        dir,
        nodeTestFile,
        `// The Node test file of scenario 23, made to fail by the check of scenario 24.\nimport assert from 'node:assert/strict';\nimport { describe, test } from 'node:test';\nimport { ageInYears } from '../src/clinical/age.js';\n\ndescribe('ageInYears, run by Node own test runner', () => {\n  test('${nodeTestNames[0]}', () => {\n    assert.equal(ageInYears('1990-02-10', new Date(2026, 1, 10)), 36);\n  });\n\n  test('${name}', () => {\n    assert.equal(ageInYears('1990-02-10', new Date(2026, 1, 9)), 36);\n  });\n});\n`,
      );
      const ran = await checkModule(dir);
      const output = shown(ran);
      expect(ran.code, `check:module fails with exit code 1\n${output}`).toBe(1);
      expect(ran.output, `the output names the test\n${output}`).toContain(name);
      expectRedAlone(partLines(ran.output), tests, output);
    },
  );
});

// ---------------------------------------------------------------------------------------------
// 25. A check file that cannot be run is not passed over.
// ---------------------------------------------------------------------------------------------

const cannotRun = [
  {
    id: '25-neither-runner',
    title: 'a file checks/other.test.js written for neither runner',
    file: 'checks/other.test.js',
    text: `// Made up by the check of scenario 25: written for neither runner (it imports neither vitest\n// nor node:test).\nimport assert from 'node:assert';\n\nassert.equal(1 + 1, 2);\n`,
  },
  {
    id: '25-spec-file',
    title: 'a file checks/other.spec.js',
    file: 'checks/other.spec.js',
    text: `// Made up by the check of scenario 25: a .spec. file written for neither runner.\nimport assert from 'node:assert';\n\nassert.equal(2 + 2, 4);\n`,
  },
  {
    id: '25-node-no-test',
    title: "a test file for Node's runner that holds no test",
    file: 'checks/empty.test.mts',
    text: `// Made up by the check of scenario 25: written for Node's own runner, and holds no test.\nimport { test } from 'node:test';\n\nexport const noTestHere = typeof test;\n`,
  },
] as const;

test.describe('25. A check file that cannot be run is not passed over', () => {
  for (const one of cannotRun) {
    test(
      `25. check:module is red, names the file and says it was not run: ${one.title}`,
      marks(one.id, '@piece'),
      async () => {
        test.setTimeout(50 * 60_000);
        const dir = copyOfMadeUp(one.id);
        addFile(dir, one.file, one.text);
        const ran = await checkModule(dir);
        const output = shown(ran);
        expect(ran.code, `check:module is red, exit code 1\n${output}`).toBe(1);
        expect(
          notRunLines(ran.output, one.file),
          `a line names ${one.file} and says it was not run\n${output}`,
        ).not.toEqual([]);
        expect(
          firstAt(partLines(ran.output), tests, 'passed'),
          `${tests}: not passed (rule 19: a part is passed only when everything in it ran and passed)\n${output}`,
        ).toBe(-1);
      },
    );
  }
});

// ---------------------------------------------------------------------------------------------
// 26 and 27. The module's own browser settings; the same names with the same meaning.
// ---------------------------------------------------------------------------------------------

let browserRun: Promise<Ran> | undefined;

/**
 * One run on the copy that brings its own browser settings (a time zone) and a set-up script, for
 * scenarios 26 and 27 ("In that run"). The made-up module's own browser scenario is taken out of
 * this copy: it needs the foundation's login, and the module's own settings bring none.
 */
function theBrowserRun(): Promise<Ran> {
  browserRun ??= (async () => {
    const dir = copyWithKit('26-browser-settings', 'browser-settings');
    const named = (packageOf(dir)['o4Check'] as Record<string, unknown> | undefined)?.[
      'browserSettings'
    ];
    if (named !== browserSettingsFile) {
      throw new Error(`the copy's o4Check names ${String(named)}, not ${browserSettingsFile}`);
    }
    rmSync(path.join(dir, ...madeUpScenarioFile.split('/')));
    return checkModule(dir);
  })();
  return browserRun;
}

test.describe("26 and 27. The module's own browser settings, and the same names", () => {
  test(
    '26. check:module passes on a copy that names a browser settings file setting a time zone, with a scenario that passes only in that time zone and reaches the site by O4_MODULE_SITE_URL',
    marks('26-browser-settings', '@piece'),
    async () => {
      test.setTimeout(50 * 60_000);
      const ran = await theBrowserRun();
      const output = shown(ran);
      expect(ran.code, `check:module passes\n${output}`).toBe(0);
      const lines = partLines(ran.output);
      expectPassed(lines, [browser], output);
      expect(ran.output, `the time-zone scenario ran\n${output}`).toContain(timeZoneScenario);
    },
  );

  test(
    '27. in that run, the set-up script and a browser scenario each reach the backend by joining /ws/rest/v1/session to O4_BACKEND_URL as given, answered as the logged-in admin',
    marks('27-same-names', '@piece'),
    async () => {
      test.setTimeout(50 * 60_000);
      const ran = await theBrowserRun();
      const output = shown(ran);
      expect(ran.code, `check:module passes\n${output}`).toBe(0);
      const lines = partLines(ran.output);
      const setUp = otherParts(lines).filter((part) => /set[- ]?up/i.test(part));
      expect(setUp, `the set-up is a part it ran\n${output}`).toHaveLength(1);
      // The set-up script (test-backend/session.mjs) exits 1 unless it was answered as the user
      // it was told, logged in; so its part passing is the set-up's half of the scenario.
      expectPassed(lines, [setUp[0] ?? 'the set-up', browser], output);
      expect(ran.output, `the scenario that reaches the backend ran\n${output}`).toContain(
        namesScenario,
      );
      expect(ran.output, `the output names the set-up script\n${output}`).toContain(
        browserKitSetUp,
      );
    },
  );

  test(
    '26. check:module is red before anything is built, and names the file, with browserSettings naming a file that is not there',
    marks('26-settings-missing', '@piece'),
    async () => {
      test.setTimeout(50 * 60_000);
      const dir = copyWithKit('26-settings-missing', 'browser-settings');
      const file = 'not-there.browser-settings.mjs';
      editPackage(dir, (raw) => {
        raw['o4Check'] = { ...(raw['o4Check'] as Record<string, unknown>), browserSettings: file };
      });
      const ran = await checkModule(dir);
      const output = shown(ran);
      expect(ran.code, `check:module is red, exit code 1\n${output}`).toBe(1);
      expect(ran.output, `the output names the file\n${output}`).toContain(file);
      expect(ran.output, `the output names the module\n${output}`).toContain(madeUp.name);
      const lines = partLines(ran.output);
      for (const said of ['running', 'passed'] as const) {
        expect(
          firstAt(lines, 'the build', said),
          `nothing is built: the build never says ${said}\n${output}`,
        ).toBe(-1);
      }
      expect(firstAt(lines, browser, 'running'), `${browser}: not run\n${output}`).toBe(-1);
    },
  );
});

// ---------------------------------------------------------------------------------------------
// 28 and 30. The account; no type check for a module with no TypeScript file.
// ---------------------------------------------------------------------------------------------

let asItStandsRun: Promise<Ran> | undefined;
const theRunAsItStands = (): Promise<Ran> =>
  (asItStandsRun ??= checkModule(copyOfMadeUp('28-account')));

test.describe('28 and 30. The account, on the made-up module as it stands', () => {
  test(
    '28. check:module on the made-up module ends with an account: the files and tests of each part, no type check because there is no TypeScript file, not mocked; the part lines are as before',
    marks('28-account', '@piece'),
    async () => {
      test.setTimeout(50 * 60_000);
      const ran = await theRunAsItStands();
      const output = shown(ran);
      expect(ran.code, `check:module passes\n${output}`).toBe(0);
      const lines = partLines(ran.output);
      // The part lines are what they were: exactly the five, each running and passed.
      expect(
        otherParts(lines).filter((part) => part !== inO3Part),
        `no part but the five is named\n${output}`,
      ).toEqual([]);
      for (const part of fiveParts) {
        expect(
          firstAt(lines, part, 'running'),
          `${part}: running\n${output}`,
        ).toBeGreaterThanOrEqual(0);
      }
      expectPassed(lines, fiveParts, output);

      const account = accountOf(ran.output, lines);
      const said = `the account:\n${account.join('\n')}`;
      for (const part of fiveParts) {
        expect(
          linesWith(account, new RegExp(part.replace(/^the /, '').replace(/'/g, "'?"), 'i'), /\d/),
          `the account gives a number for ${part}\n${said}`,
        ).not.toEqual([]);
      }
      expect(
        linesWith(account, /type check/i, /typescript/i),
        `the account says there is no type check because the module has no TypeScript file\n${said}`,
      ).not.toEqual([]);
      expect(
        linesWith(account, /mocked/i, /\b(not|no)\b/i),
        `the account says the module is not mocked\n${said}`,
      ).not.toEqual([]);
    },
  );

  test(
    '30. a module with no TypeScript file has no type check part (the made-up module as it stands)',
    marks('30-no-type-check', '@piece'),
    async () => {
      test.setTimeout(50 * 60_000);
      const ran = await theRunAsItStands();
      const output = shown(ran);
      expect(ran.code, `check:module passes\n${output}`).toBe(0);
      const lines = partLines(ran.output);
      expect(
        lines.filter((l) => l.part === typeCheckPart),
        `no line names ${typeCheckPart} as a part\n${output}`,
      ).toEqual([]);
      expect(
        linesWith(accountOf(ran.output, lines), /type check/i, /typescript/i),
        `the account says why there is none\n${output}`,
      ).not.toEqual([]);
    },
  );
});

// ---------------------------------------------------------------------------------------------
// 29 and 31. The type check.
// ---------------------------------------------------------------------------------------------

test.describe('29 and 31. The type check', () => {
  test(
    "29. a TypeScript copy whose screen uses O3's framework, with no error, passes; the type check is a part it ran; the account gives the number of errors inside O3's files",
    marks('29-type-check-passes', '@piece'),
    async () => {
      test.setTimeout(50 * 60_000);
      const dir = copyWithKit('29-type-check-passes', 'typed');
      const ran = await checkModule(dir);
      const output = shown(ran);
      expect(ran.code, `check:module passes\n${output}`).toBe(0);
      const lines = partLines(ran.output);
      expect(
        firstAt(lines, typeCheckPart, 'running'),
        `${typeCheckPart}: running\n${output}`,
      ).toBeGreaterThanOrEqual(0);
      expectPassed(lines, [...fiveParts, typeCheckPart], output);
      const account = accountOf(ran.output, lines);
      expect(
        linesWith(
          account,
          /\b\d+\b/,
          /errors?/i,
          /\b(O3|O3's|framework|foundation|outside|not counted)\b/i,
        ),
        `the account gives the number of errors inside O3's packages or the foundation, not counted\nthe account:\n${account.join('\n')}`,
      ).not.toEqual([]);
    },
  );

  test(
    "31. a type error is red: with a number handed to a function of the module's that takes text, check:module fails, names the type check as the red part, and gives the file and the line",
    marks('31-type-error', '@piece'),
    async () => {
      test.setTimeout(50 * 60_000);
      const dir = copyOfMadeUp('31-type-error');
      putKit(dir, 'typed');
      const file = 'src/typed/wrong.ts';
      const text = `// Made wrong by the check of scenario 31: a number handed to a function that takes text.\nimport { labelFor } from './label.js';\n\nexport const wrong = labelFor(42);\n`;
      const line = 4;
      expect(text.split('\n')[line - 1], `line ${String(line)} is the wrong call`).toContain(
        'labelFor(42)',
      );
      addFile(dir, file, text);
      const ran = await checkModule(dir);
      const output = shown(ran);
      expect(ran.code, `check:module fails with exit code 1\n${output}`).toBe(1);
      expectRedAlone(partLines(ran.output), typeCheckPart, output);
      expect(
        ran.output,
        `the output gives the file and the line (${file}, line ${String(line)})\n${output}`,
      ).toMatch(new RegExp(`${file.replace(/[.]/g, '\\.')}[(:]${String(line)}\\b`));
    },
  );
});

// ---------------------------------------------------------------------------------------------
// 42. The command tries a mocked module and says so.
// ---------------------------------------------------------------------------------------------

test(
  '42. check:module on the mocked copy passes, and its account says the module is mocked and gives the sentence',
  marks('42-command-mocked', '@piece'),
  async () => {
    test.setTimeout(50 * 60_000);
    const dir = copyWithKit('42-command-mocked', 'mocked');
    const ran = await checkModule(dir);
    const output = shown(ran);
    expect(ran.code, `check:module passes\n${output}`).toBe(0);
    const lines = partLines(ran.output);
    expectPassed(lines, fiveParts, output);
    const account = accountOf(ran.output, lines);
    const said = `the account:\n${account.join('\n')}`;
    expect(account.join('\n'), `the account gives the sentence\n${said}`).toContain(mockedSentence);
    expect(
      linesWith(account, /\bmocked\b/i),
      `the account says the module is mocked\n${said}`,
    ).not.toEqual([]);
    expect(
      linesWith(account, /\bnot mocked\b/i),
      `the account does not say the module is not mocked\n${said}`,
    ).toEqual([]);
  },
);
