// specs/o4-modules.md, amendment 1 (a module's own test-backend/ folder), scenarios 18 to 22:
// what `npm run check:module -- <folder>` does with it. Moment 2 (the amendment's check plan: "The
// command itself, on the made-up module and its faulty copies"), with the Docker backend.
//
// Written on 18 Dec 2026 by a checks session from the amendment's text and "The builder's
// interface" (the part lines `check:module: <part>: running` then `passed` or `RED`, the five
// parts' names, exit code 0 only when all passed and 1 otherwise); scripts/check-module.sh and the
// build's code were not read. The amendment does not name the set-up's part, so it is found as
// the part that is not one of the five, and must hold the amendment's own word ("set-up"); its
// exact name, and how the command tells the set-up the backend's address and login, are for the
// builder to state (README, "For the builder").
//
// Copies of the made-up module are made outside the repo. "With its test-backend/ folder" is a
// copy with what harness/fixtures/o4-module-made-up-test-backend/ holds put in
// (support/test-backend.ts). The made-up module itself, which has neither, is scenario 22's.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { restDelete, restGet, type Results } from '../../fixtures/openmrs-rest.js';
import { run, tail, type Ran } from '../../site/support/commands.js';
import { madeUp } from '../support/env.js';
import { marks } from '../support/marks.js';
import { addFile, copyOfMadeUp, removeCopies } from '../support/module.js';
import {
  copyWithTestBackend,
  firstAt,
  fiveParts,
  inO3Part,
  o4Check,
  otherParts,
  partLines,
  setO4Check,
  setUpFile,
  setUpWord,
  settingAsShipped,
  settingAsSiteSetsIt,
  settingScenario,
  settingsFile,
  thingName,
  thingScenario,
  type PartLine,
} from '../support/test-backend.js';

test.afterAll(() => {
  removeCopies();
});

const checkModule = (folder: string): Promise<Ran> =>
  run('npm', ['run', 'check:module', '--', folder], { timeoutMs: 45 * 60_000 });

const shown = (ran: Ran, lines = 80): string =>
  `exit code ${String(ran.code)}${ran.timedOut ? ' (timed out)' : ''} after ${ran.seconds.toFixed(0)} s:\n${tail(ran.output, lines)}`;

const browser = "the module's browser scenarios";

// ---------------------------------------------------------------------------------------------
// The made-up thing in the backend: an encounter type, found by its name.
// ---------------------------------------------------------------------------------------------

interface Named {
  uuid: string;
  name: string;
}

/** Every encounter type with the made-up name, retired ones too. */
async function thingsInBackend(): Promise<Named[]> {
  const found = await restGet<Results<Named>>(
    `/encountertype?q=${encodeURIComponent(thingName)}&includeAll=true&v=custom:(uuid,name)`,
  );
  return found.results.filter((one) => one.name === thingName);
}

/** Takes the made-up thing out of the backend, so that a run's set-up must add it. */
async function removeThing(): Promise<void> {
  for (const one of await thingsInBackend()) {
    await restDelete(`/encountertype/${one.uuid}?purge=true`);
  }
  expect(await thingsInBackend(), 'before the first run, the backend has no made-up thing').toEqual(
    [],
  );
}

// ---------------------------------------------------------------------------------------------
// What the part lines say.
// ---------------------------------------------------------------------------------------------

/** The set-up's part: the one part named that is not one of the five, holding "set-up". */
function setUpPart(lines: PartLine[], output: string): string {
  const others = otherParts(lines).filter((part) => part !== inO3Part);
  expect(others, `one part besides the five is named: the set-up\n${output}`).toHaveLength(1);
  const part = others[0] ?? '';
  expect(part, `that part is named for the set-up\n${output}`).toMatch(setUpWord);
  return part;
}

/** Each of the five parts said `passed` and never `RED`. */
function expectFivePassed(lines: PartLine[], output: string): void {
  for (const part of fiveParts) {
    expect(firstAt(lines, part, 'passed'), `${part}: passed\n${output}`).toBeGreaterThanOrEqual(0);
    expect(firstAt(lines, part, 'RED'), `${part}: never RED\n${output}`).toBe(-1);
  }
}

/** The browser scenarios were not run: no line says they are running or passed. */
function expectBrowserNotRun(ran: Ran, lines: PartLine[], output: string): void {
  expect(firstAt(lines, browser, 'running'), `${browser}: not run\n${output}`).toBe(-1);
  expect(firstAt(lines, browser, 'passed'), `${browser}: not passed\n${output}`).toBe(-1);
  for (const title of [thingScenario, settingScenario]) {
    expect(ran.output, `the scenario "${title}" was not run\n${output}`).not.toContain(title);
  }
}

// ---------------------------------------------------------------------------------------------
// Scenarios 18 and 19: one run on the made-up module with its test-backend/ folder, then a
// second on the same backend.
// ---------------------------------------------------------------------------------------------

let firstRun: Promise<Ran> | undefined;
let folder: string | undefined;

/** The first run, made once: the made-up thing taken out of the backend first. */
function theFirstRun(): Promise<Ran> {
  firstRun ??= (async () => {
    folder = copyWithTestBackend('18-check-module');
    await removeThing();
    return checkModule(folder);
  })();
  return firstRun;
}

test.describe('18 and 19. The command runs the set-up, and the settings reach the module', () => {
  test(
    '18. check:module passes on the made-up module with its test-backend/ folder, runs the set-up, and a scenario that needs the made-up thing passes',
    marks('18-runs-set-up', '@piece'),
    async () => {
      test.setTimeout(50 * 60_000);
      const ran = await theFirstRun();
      const output = shown(ran);
      expect(ran.code, `check:module passes\n${output}`).toBe(0);
      const lines = partLines(ran.output);
      expectFivePassed(lines, output);
      const part = setUpPart(lines, output);
      const running = firstAt(lines, part, 'running');
      expect(running, `the set-up ran\n${output}`).toBeGreaterThanOrEqual(0);
      expect(firstAt(lines, part, 'passed'), `the set-up passed\n${output}`).toBeGreaterThan(
        running,
      );
      expect(firstAt(lines, part, 'RED'), `the set-up was never RED\n${output}`).toBe(-1);
      expect(running, `the set-up ran after the build\n${output}`).toBeGreaterThan(
        firstAt(lines, 'the build', 'passed'),
      );
      expect(
        firstAt(lines, part, 'passed'),
        `the set-up ended before the browser scenarios started\n${output}`,
      ).toBeLessThan(firstAt(lines, browser, 'running'));
      expect(ran.output, `the scenario that needs the made-up thing ran\n${output}`).toContain(
        thingScenario,
      );
      expect(
        await thingsInBackend(),
        'after the run, the backend has the made-up thing, once',
      ).toHaveLength(1);
    },
  );

  test(
    '19. in that same run, a browser scenario finds on the screen the value the site settings file gives',
    marks('19-settings-reach', '@piece'),
    async () => {
      test.setTimeout(50 * 60_000);
      expect(settingAsSiteSetsIt, `${settingsFile} gives the setting`).toBeDefined();
      expect(settingAsSiteSetsIt, "the settings file's value is not the module's own").not.toBe(
        settingAsShipped,
      );
      const ran = await theFirstRun();
      const output = shown(ran);
      expect(ran.code, `check:module passes\n${output}`).toBe(0);
      const lines = partLines(ran.output);
      expect(
        firstAt(lines, browser, 'passed'),
        `${browser}: passed\n${output}`,
      ).toBeGreaterThanOrEqual(0);
      expect(ran.output, `the scenario that reads the setting ran\n${output}`).toContain(
        settingScenario,
      );
    },
  );

  test(
    '18. run a second time on the same backend, check:module passes again',
    marks('18-second-run', '@piece'),
    async () => {
      test.setTimeout(90 * 60_000);
      await theFirstRun();
      expect(await thingsInBackend(), 'the first run left the made-up thing, once').toHaveLength(1);
      const dir = folder ?? copyWithTestBackend('18-check-module-again');
      const ran = await checkModule(dir);
      const output = shown(ran);
      expect(ran.code, `check:module passes the second time\n${output}`).toBe(0);
      const lines = partLines(ran.output);
      expectFivePassed(lines, output);
      const part = setUpPart(lines, output);
      expect(
        firstAt(lines, part, 'passed'),
        `the set-up passed again\n${output}`,
      ).toBeGreaterThanOrEqual(0);
      expect(ran.output, `the scenario that needs the made-up thing ran\n${output}`).toContain(
        thingScenario,
      );
      expect(
        await thingsInBackend(),
        'after the second run, the backend still has the made-up thing once',
      ).toHaveLength(1);
    },
  );
});

// ---------------------------------------------------------------------------------------------
// Scenario 20: a failing set-up.
// ---------------------------------------------------------------------------------------------

test(
  '20. check:module fails on a failing set-up, names the set-up as the red part, and does not run the browser scenarios',
  marks('20-set-up-fails', '@piece'),
  async () => {
    test.setTimeout(50 * 60_000);
    const dir = copyWithTestBackend('20-set-up-fails');
    addFile(
      dir,
      setUpFile,
      `// Made to fail by the check of scenario 20.\nthrow new Error('made to fail by the check of scenario 20');\n`,
    );
    const ran = await checkModule(dir);
    const output = shown(ran);
    expect(ran.code, `check:module fails with exit code 1\n${output}`).toBe(1);
    const lines = partLines(ran.output);
    const part = setUpPart(lines, output);
    expect(
      firstAt(lines, part, 'RED'),
      `the set-up is the red part\n${output}`,
    ).toBeGreaterThanOrEqual(0);
    expect(firstAt(lines, part, 'passed'), `the set-up never passed\n${output}`).toBe(-1);
    for (const earlier of ['the rules', 'the build'] as const) {
      expect(
        firstAt(lines, earlier, 'passed'),
        `${earlier}: passed\n${output}`,
      ).toBeGreaterThanOrEqual(0);
    }
    expectBrowserNotRun(ran, lines, output);
    expect(ran.output, `the output names the module\n${output}`).toContain(madeUp.name);
    expect(ran.output, `the output names the set-up file\n${output}`).toContain(setUpFile);
  },
);

// ---------------------------------------------------------------------------------------------
// Scenario 21: a named file that is not there, or not inside test-backend/.
// ---------------------------------------------------------------------------------------------

interface Wrong {
  id: string;
  title: string;
  /** Changes the copy; returns the file the output must name. */
  plant: (dir: string) => string;
  /** Rule 14 (a file that is not there): the message also names the module. */
  namesModule: boolean;
}

const wrong: Wrong[] = [
  {
    id: '21-set-up-missing',
    title: 'o4Check names a set-up script that is not there',
    plant: (dir) => {
      const file = 'test-backend/not-there.mjs';
      setO4Check(dir, { ...o4Check, setUp: file });
      expect(existsSync(path.join(dir, file)), `${file} is not there`).toBe(false);
      return file;
    },
    namesModule: true,
  },
  {
    id: '21-settings-missing',
    title: 'o4Check names a settings file that is not there',
    plant: (dir) => {
      const file = 'test-backend/not-there.json';
      setO4Check(dir, { ...o4Check, siteSettings: file });
      expect(existsSync(path.join(dir, file)), `${file} is not there`).toBe(false);
      return file;
    },
    namesModule: true,
  },
  {
    id: '21-set-up-outside',
    title: 'o4Check names a set-up script outside test-backend/',
    plant: (dir) => {
      // A script that is there, calls nothing and passes every other rule: only its place is wrong.
      const file = 'tools/set-up.mjs';
      addFile(dir, file, `// Made up by the check of scenario 21. It does nothing.\nexport {};\n`);
      setO4Check(dir, { ...o4Check, setUp: file });
      return file;
    },
    namesModule: false,
  },
  {
    id: '21-settings-outside',
    title: 'o4Check names a settings file outside test-backend/',
    plant: (dir) => {
      const file = 'site-settings.json';
      addFile(
        dir,
        file,
        `${JSON.stringify({ [madeUp.name]: { madeUpSetting: settingAsSiteSetsIt } }, null, 2)}\n`,
      );
      setO4Check(dir, { ...o4Check, siteSettings: file });
      return file;
    },
    namesModule: false,
  },
];

test.describe('21. It goes red on a missing file', () => {
  for (const one of wrong) {
    test(
      `21. check:module fails, and names the file: ${one.title}`,
      marks(one.id, '@piece'),
      async () => {
        test.setTimeout(50 * 60_000);
        const dir = copyWithTestBackend(one.id);
        const file = one.plant(dir);
        const ran = await checkModule(dir);
        const output = shown(ran);
        expect(ran.code, `check:module fails with exit code 1\n${output}`).toBe(1);
        expect(ran.output, `the output names the file\n${output}`).toContain(file);
        if (one.namesModule) {
          expect(ran.output, `the output names the module\n${output}`).toContain(madeUp.name);
          expectBrowserNotRun(ran, partLines(ran.output), output);
        }
      },
    );
  }
});

// ---------------------------------------------------------------------------------------------
// Scenario 22: without it, nothing changes.
// ---------------------------------------------------------------------------------------------

test(
  '22. check:module on the made-up module with no o4Check and no test-backend/ folder gives the five parts, as before',
  marks('22-without', '@piece'),
  async () => {
    test.setTimeout(50 * 60_000);
    const dir = copyOfMadeUp('22-without');
    expect(
      existsSync(path.join(dir, 'test-backend')),
      'the module has no test-backend/ folder',
    ).toBe(false);
    const raw = JSON.parse(readFileSync(path.join(dir, 'package.json'), 'utf8')) as Record<
      string,
      unknown
    >;
    expect(raw['o4Check'], 'the module names no o4Check').toBeUndefined();
    const ran = await checkModule(dir);
    const output = shown(ran);
    expect(ran.code, `check:module passes\n${output}`).toBe(0);
    const lines = partLines(ran.output);
    expect(
      otherParts(lines).filter((part) => part !== inO3Part),
      `no part but the five is named\n${output}`,
    ).toEqual([]);
    for (const part of fiveParts) {
      expect(firstAt(lines, part, 'running'), `${part}: running\n${output}`).toBeGreaterThanOrEqual(
        0,
      );
    }
    expectFivePassed(lines, output);
  },
);
