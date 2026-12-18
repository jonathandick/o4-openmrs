// specs/o4-modules.md, amendment 1 (a module's own test-backend/ folder), scenarios 14 to 17:
// what the build and the lint setting do with it. Moment 1 (the amendment's check plan: "The
// build's own refusals, on made-up module files. No backend" and "The lint setting on the same
// files").
//
// Written on 18 Dec 2026 by a checks session from the amendment's text and the interfaces the
// spec already states ("The slice's interface", "The builder's interface"); the build's code, the
// lint setting's insides and scripts/check-module.sh were not read. Copies of the made-up module
// are made outside the repo; "with its test-backend/ folder" is a copy with what
// harness/fixtures/o4-module-made-up-test-backend/ holds put in (support/test-backend.ts).
//
// Scenario 6's refusals are matched whole, in the interface's words. A refused import from
// test-backend/ (scenario 15) has no wording of its own yet: its problem must name the module,
// the file and test-backend (README, "For the builder").
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import {
  backendFaults,
  backendRefusal,
  failedLine,
  isBuilt,
  outDir,
  problemsOf,
  readReport,
  runBuild,
  said,
  type ModuleBuild,
} from '../support/build.js';
import { madeUp } from '../support/env.js';
import { marks } from '../support/marks.js';
import { addFile, copyOfMadeUp, removeCopies } from '../support/module.js';
import {
  copyWithTestBackend,
  lintIn,
  setUpFile,
  setUpMarker,
  setUpText,
  settingAsShipped,
  settingAsSiteSetsIt,
} from '../support/test-backend.js';

test.afterAll(() => {
  removeCopies();
});

const buildOf = (name: string, dir: string): ModuleBuild => ({
  name,
  modules: { [madeUp.name]: dir },
});

/** Builds a copy and expects it refused: exit code 1, the FAILED line, nothing written. */
async function refusedProblems(name: string, dir: string): Promise<string[]> {
  const build = buildOf(name, dir);
  const ran = await runBuild(build);
  expect(ran.code, `the build is refused with exit code 1\n${said(ran)}`).toBe(1);
  expect(ran.output, `the build says ${failedLine}\n${said(ran)}`).toContain(failedLine);
  expect(existsSync(outDir(build)), 'a refused build writes nothing').toBe(false);
  return problemsOf(ran.output);
}

/** A problem's line for a file: `<module name>: <file>: ...`. */
const problemFor = (problems: string[], file: string): string | undefined =>
  problems.find((p) => p.startsWith(`${madeUp.name}: ${file}: `));

/** Every file under `dir`, with its place from `dir`. */
function filesUnder(dir: string): string[] {
  const out: string[] = [];
  const walk = (at: string): void => {
    for (const entry of readdirSync(at, { withFileTypes: true })) {
      const full = path.join(at, entry.name);
      if (entry.isDirectory()) walk(full);
      else out.push(full);
    }
  };
  walk(dir);
  return out;
}

/** The set-up script, unchanged, at another place in a copy without the test-backend folder. */
const moved = {
  top: 'set-up.mjs',
  underSrc: 'src/screens/test-backend/set-up.mjs',
} as const;

/** Scenario 15's two importers: a screen file and a file of src/data/. */
const importers = {
  screen: {
    file: 'src/screens/reads-test-backend.js',
    text: `import React from 'react';\nimport * as setUp from '../../test-backend/set-up.mjs';\n\nexport function ReadsTestBackend() {\n  return React.createElement('p', null, String(Object.keys(setUp).length));\n}\n`,
  },
  data: {
    file: 'src/data/reads-test-backend.js',
    text: `import * as setUp from '../../test-backend/set-up.mjs';\n\nexport function readsTestBackend() {\n  return Object.keys(setUp).length;\n}\n`,
  },
} as const;

/** Scenario 16's file: a string run as code, inside test-backend/. */
const evalFile = {
  file: 'test-backend/runs-eval.mjs',
  text: `export function run(text) {\n  return eval(text);\n}\n`,
} as const;

test.describe('14. A set-up script inside builds', () => {
  test(
    '14. builds: the made-up module with its test-backend/ folder, whose set-up script calls fetch; nothing of the folder is in the built site',
    marks('14-builds', '@quick'),
    async () => {
      const dir = copyWithTestBackend('14-builds');
      expect(setUpText(), 'the fixture set-up script calls fetch').toMatch(/\bfetch\(/);
      expect(settingAsSiteSetsIt, 'the settings file gives the setting').toBeDefined();
      expect(settingAsSiteSetsIt, "the settings file's value is not the module's own").not.toBe(
        settingAsShipped,
      );
      const build = buildOf('14-builds', dir);
      const ran = await runBuild(build);
      expect(ran.code, `the build passes\n${said(ran)}`).toBe(0);
      expect(isBuilt(outDir(build)), 'the site is written').toBe(true);
      const listed = (readReport(outDir(build)).o4Modules ?? []).map((m) => m.name);
      expect(listed, 'the build report lists the module').toContain(madeUp.name);

      // Rule 11: nothing in test-backend/ reaches a site.
      const reached: string[] = [];
      for (const file of filesUnder(outDir(build))) {
        const text = readFileSync(file);
        for (const words of [setUpMarker, settingAsSiteSetsIt ?? '']) {
          if (text.includes(words)) reached.push(`${path.relative(outDir(build), file)}: ${words}`);
        }
      }
      expect(
        reached,
        'no built file holds words of the set-up script or the settings file',
      ).toEqual([]);
    },
  );

  for (const [id, where, file] of [
    ['14-moved-top', "the module's top folder", moved.top],
    ['14-moved-under-src', 'src/screens/test-backend/', moved.underSrc],
  ] as const) {
    test(
      `14. refused as scenario 6 says: the same set-up script moved to ${where}`,
      marks(id, '@quick'),
      async () => {
        const dir = copyOfMadeUp(id);
        addFile(dir, file, setUpText());
        const problems = await refusedProblems(id, dir);
        expect(problems, "the one problem, in the interface's words").toEqual([
          backendRefusal(madeUp.name, file, 'fetch'),
        ]);
      },
    );
  }
});

test.describe('15. Nothing from it reaches the site', () => {
  for (const [id, which, one] of [
    ['15-screen-imports', 'a screen file', importers.screen],
    ['15-data-imports', 'a file of src/data/', importers.data],
  ] as const) {
    test(`15. refused: ${which} that imports from test-backend/`, marks(id, '@quick'), async () => {
      const dir = copyWithTestBackend(id);
      addFile(dir, one.file, one.text);
      const problems = await refusedProblems(id, dir);
      const all = problems.join('\n');
      const line = problemFor(problems, one.file);
      expect(
        line,
        `a problem names the module and ${one.file}; the problems:\n${all}`,
      ).toBeDefined();
      expect(line, 'the problem names test-backend').toContain('test-backend');
      expect(
        problemFor(problems, setUpFile),
        `the set-up script itself is not refused; the problems:\n${all}`,
      ).toBeUndefined();
    });
  }
});

test.describe('16. The other rules hold there', () => {
  test('16. refused: a file in test-backend/ with eval', marks('16-eval', '@quick'), async () => {
    const dir = copyWithTestBackend('16-eval');
    addFile(dir, evalFile.file, evalFile.text);
    const problems = await refusedProblems('16-eval', dir);
    const line = problemFor(problems, evalFile.file);
    expect(
      line,
      `a problem names the module and ${evalFile.file}; the problems:\n${problems.join('\n')}`,
    ).toBeDefined();
    expect(line, 'the problem names eval').toContain('eval');
  });
});

test.describe('17. The lint setting agrees, in the module folder', () => {
  test(
    '17. the lint setting passes the made-up module with its test-backend/ folder',
    marks('17-passes', '@quick'),
    () => {
      const dir = copyWithTestBackend('17-passes');
      const linted = lintIn(dir);
      expect(linted.code, `the lint setting passes the module\n${linted.said}`).toBe(0);
      expect([...linted.errors.keys()], `no file has an error\n${linted.said}`).toEqual([]);
    },
  );

  test(
    '17. the lint setting refuses the files of scenarios 14 to 16, and passes the set-up script in test-backend/',
    marks('17-agrees', '@quick'),
    () => {
      const dir = copyWithTestBackend('17-agrees');
      addFile(dir, moved.top, setUpText());
      addFile(dir, moved.underSrc, setUpText());
      addFile(dir, importers.screen.file, importers.screen.text);
      addFile(dir, importers.data.file, importers.data.text);
      addFile(dir, evalFile.file, evalFile.text);

      const linted = lintIn(dir);
      const said = linted.said;
      expect(linted.code, `the lint setting fails with exit code 1\n${said}`).toBe(1);
      for (const file of [moved.top, moved.underSrc]) {
        expect(
          linted.errors.get(file),
          `${file}: exactly one error, scenario 6's\n${said}`,
        ).toHaveLength(1);
        expect(linted.errors.get(file)?.[0], `${file}: the fault's words\n${said}`).toContain(
          backendFaults.fetch,
        );
      }
      for (const file of [importers.screen.file, importers.data.file]) {
        expect(
          (linted.errors.get(file) ?? []).some((m) => m.includes('test-backend')),
          `${file}: an error names test-backend\n${said}`,
        ).toBe(true);
      }
      expect(
        (linted.errors.get(evalFile.file) ?? []).some((m) => m.includes('eval')),
        `${evalFile.file}: an error names eval\n${said}`,
      ).toBe(true);
      const expected: string[] = [
        moved.top,
        moved.underSrc,
        importers.screen.file,
        importers.data.file,
        evalFile.file,
      ];
      const others = [...linted.errors.keys()].filter((file) => !expected.includes(file));
      expect(
        others,
        `only those files have errors: not ${setUpFile}, not the module's own files\n${said}`,
      ).toEqual([]);
    },
  );
});
