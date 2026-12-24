// specs/o4-modules.md, amendment 2, scenarios 32 to 37: the clinical folder stands alone (rule 21,
// with way B of question 2, approved 19 Dec 2026: it also reads no clock, chance or browser).
// Moment 1 (the amendment's check plan: "The build's own refusals and its report, on made-up module
// files. No backend" and "The lint setting on the same files").
//
// Written on 19 Dec 2026 by a checks session from the amendment's text and the interfaces the spec
// already states; the build's code and the lint setting's insides were not read. Copies of the
// made-up module are made outside the repo, and the made-up files each scenario needs are written
// into the copy here.
//
// A refusal's wording is not stated by the amendment. As for scenarios 5, 7 to 10 (README,
// reading 8), a problem must start `<module name>: <file>: ` and hold the thing that is wrong where
// it has a word of its own, after the module and the file: the library's name, the helper's file, `Date.now`, `Date`,
// `Math.random`, `sessionStorage`, `document`, `localStorage`. Every problem of a refused build
// must be for the file the scenario added, so nothing else of the copy is refused with it.
import { existsSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import {
  failedLine,
  isBuilt,
  outDir,
  problemsOf,
  runBuild,
  said,
  type ModuleBuild,
} from '../support/build.js';
import { madeUp } from '../support/env.js';
import { marks } from '../support/marks.js';
import { addFile, copyOfMadeUp, removeCopies } from '../support/module.js';
import { lintIn } from '../support/test-backend.js';

test.afterAll(() => {
  removeCopies();
});

const buildOf = (name: string, dir: string): ModuleBuild => ({
  name,
  modules: { [madeUp.name]: dir },
});

interface MadeUpFile {
  file: string;
  text: string;
}

/** A refused file: what it is, and the word its problem must hold. */
interface Refused extends MadeUpFile {
  id: string;
  title: string;
  word: string;
  /** Files the refused file needs beside it, which are not refused themselves. */
  beside?: MadeUpFile[];
}

// ---------------------------------------------------------------------------------------------
// The made-up files.
// ---------------------------------------------------------------------------------------------

/** A screen's helper, outside src/clinical/ and outside the data folder (scenario 33). */
const helper: MadeUpFile = {
  file: 'src/screens/helper.js',
  text: `// A screen's helper of the made-up module (made up by the checks of amendment 2).\nexport function shout(text) {\n  return String(text).toUpperCase();\n}\n`,
};
const helperTypes: MadeUpFile = {
  file: 'src/screens/helper-types.ts',
  text: `// Types of a screen's helper of the made-up module (made up by the checks of amendment 2).\nexport interface Shouted {\n  text: string;\n}\n`,
};

const refusedFiles: Refused[] = [
  // 32. A library is refused.
  {
    id: '32-date-library',
    title: '32. refused: a file in src/clinical/ that imports a date library (date-fns)',
    file: 'src/clinical/uses-date-library.js',
    text: `import { differenceInYears } from 'date-fns';\n\nexport function yearsBetween(from, to) {\n  return differenceInYears(to, from);\n}\n`,
    word: 'date-fns',
  },
  {
    id: '32-carbon',
    title: '32. refused: a file in src/clinical/ that imports Carbon (@carbon/react)',
    file: 'src/clinical/uses-carbon.js',
    text: `import { Tag } from '@carbon/react';\n\nexport function tagFor(level) {\n  return level > 2 ? Tag : null;\n}\n`,
    word: '@carbon/react',
  },
  {
    // Rule 21: "no library". A library on nobody's list, so that a rule that goes by a list of
    // the libraries it knows (planted fault 14) is caught whatever its list holds.
    id: '32-other-library',
    title: "32. refused: a file in src/clinical/ that imports a library on nobody's list (lodash)",
    file: 'src/clinical/uses-other-library.js',
    text: `import clamp from 'lodash/clamp.js';\n\nexport function boundedScore(score) {\n  return clamp(score, 0, 10);\n}\n`,
    word: 'lodash',
  },
  // 33. The rest of the module is refused.
  {
    id: '33-helper',
    title: "33. refused: a file in src/clinical/ that imports a screen's helper",
    file: 'src/clinical/uses-helper.js',
    text: `import { shout } from '../screens/helper.js';\n\nexport function loudLabel(label) {\n  return shout(label);\n}\n`,
    word: 'screens/helper',
    beside: [helper],
  },
  {
    id: '33-helper-type',
    title: "33. refused: a file in src/clinical/ that imports only a type from a screen's helper",
    file: 'src/clinical/uses-helper-type.ts',
    text: `import type { Shouted } from '../screens/helper-types.js';\n\nexport function textOf(shouted: Shouted): string {\n  return shouted.text;\n}\n`,
    word: 'screens/helper-types',
    beside: [helperTypes],
  },
  // 35. The clock and chance are refused.
  {
    id: '35-date-now',
    title: '35. refused: a file in src/clinical/ that calls Date.now()',
    file: 'src/clinical/reads-date-now.js',
    text: `export function minutesSince(givenAtMs) {\n  return (Date.now() - givenAtMs) / 60000;\n}\n`,
    word: 'Date.now',
  },
  {
    id: '35-new-date',
    title:
      '35. refused: a file in src/clinical/ that calls new Date() with nothing in the brackets',
    file: 'src/clinical/reads-new-date.js',
    text: `export function isOverdue(dueAt) {\n  return new Date() > dueAt;\n}\n`,
    word: 'Date',
  },
  {
    id: '35-math-random',
    title: '35. refused: a file in src/clinical/ that calls Math.random()',
    file: 'src/clinical/reads-math-random.js',
    text: `export function pickBed(beds) {\n  return beds[Math.floor(Math.random() * beds.length)];\n}\n`,
    word: 'Math.random',
  },
  // 36. The browser's own things are refused.
  {
    id: '36-session-storage',
    title: '36. refused: a file in src/clinical/ that reads window.sessionStorage',
    file: 'src/clinical/reads-session-storage.js',
    text: `export function lastScore() {\n  return Number(window.sessionStorage.getItem('made-up-score'));\n}\n`,
    word: 'sessionStorage',
  },
  {
    id: '36-document',
    title: '36. refused: a file in src/clinical/ that reads document',
    file: 'src/clinical/reads-document.js',
    text: `export function pageLanguage() {\n  return document.documentElement.lang;\n}\n`,
    word: 'document',
  },
  {
    id: '36-local-storage',
    title: '36. refused: a file in src/clinical/ that reads localStorage',
    file: 'src/clinical/reads-local-storage.js',
    text: `export function savedThreshold() {\n  return Number(localStorage.getItem('made-up-threshold'));\n}\n`,
    word: 'localStorage',
  },
];

/** Files of src/clinical/ that must build (scenarios 34, 35 and 36). */
const ownFiles: MadeUpFile[] = [
  {
    file: 'src/clinical/units.js',
    text: `// Made up by the checks of amendment 2: a file of src/clinical/ that another imports.\nexport const minutesPerHour = 60;\n`,
  },
  {
    file: 'src/clinical/dose-timing.js',
    text: `import { minutesPerHour } from './units.js';\n\nexport function hoursLate(minutesLate) {\n  return minutesLate / minutesPerHour;\n}\n`,
  },
];
const testWithLibrary: MadeUpFile = {
  file: 'src/clinical/dose-timing.test.js',
  text: `import { describe, expect, it } from 'vitest';\nimport { hoursLate } from './dose-timing.js';\n\ndescribe('hoursLate', () => {\n  it('counts 90 minutes as 1.5 hours', () => {\n    expect(hoursLate(90)).toBe(1.5);\n  });\n});\n`,
};
const dateFromText: MadeUpFile = {
  file: 'src/clinical/date-from-text.js',
  text: `// A time handed in by whoever calls the function: not the clock.\nexport function dayOfMonth(text) {\n  return new Date(text).getUTCDate();\n}\n`,
};
const windowNumber: MadeUpFile = {
  file: 'src/clinical/dosing-window.js',
  text: `// A dosing window of the file's own, in minutes: a word of the file's, not the browser's.\nconst window = 60;\n\nexport function isOnTime(minutesFromDue) {\n  return Math.abs(minutesFromDue) <= window;\n}\n\nexport function isOnTimeWithin(minutesFromDue, window = 30) {\n  return Math.abs(minutesFromDue) <= window;\n}\n\nconst statDose = { window: 15 };\n\nexport function isStatOnTime(minutesFromDue) {\n  return Math.abs(minutesFromDue) <= statDose.window;\n}\n`,
};

// ---------------------------------------------------------------------------------------------
// The checks.
// ---------------------------------------------------------------------------------------------

async function expectRefused(one: Refused): Promise<void> {
  const dir = copyOfMadeUp(one.id);
  for (const extra of one.beside ?? []) addFile(dir, extra.file, extra.text);
  addFile(dir, one.file, one.text);
  const build = buildOf(one.id, dir);
  const ran = await runBuild(build);
  expect(ran.code, `the build is refused with exit code 1\n${said(ran)}`).toBe(1);
  expect(ran.output, `the build says ${failedLine}\n${said(ran)}`).toContain(failedLine);
  expect(existsSync(outDir(build)), 'a refused build writes nothing').toBe(false);
  const problems = problemsOf(ran.output);
  const all = problems.join('\n');
  const prefix = `${madeUp.name}: ${one.file}: `;
  const line = problems.find((p) => p.startsWith(prefix));
  expect(line, `a problem names the module and ${one.file}; the problems:\n${all}`).toBeDefined();
  expect(
    line?.slice(prefix.length),
    `the problem names what is wrong (${one.word}), after the module and the file`,
  ).toContain(one.word);
  expect(
    problems.filter((p) => !p.startsWith(prefix)),
    `no other file is refused (not ${(one.beside ?? []).map((b) => b.file).join(', ') || "the module's own files"}); the problems:\n${all}`,
  ).toEqual([]);
}

async function expectBuilds(id: string, files: MadeUpFile[]): Promise<void> {
  const dir = copyOfMadeUp(id);
  for (const one of files) addFile(dir, one.file, one.text);
  const build = buildOf(id, dir);
  const ran = await runBuild(build);
  expect(ran.code, `the build passes\n${said(ran)}`).toBe(0);
  expect(isBuilt(outDir(build)), 'the site is written').toBe(true);
}

const byId = (id: string): Refused => {
  const one = refusedFiles.find((r) => r.id === id);
  if (one === undefined) throw new Error(`no made-up file ${id}`);
  return one;
};

test.describe('32. A library is refused', () => {
  for (const id of ['32-date-library', '32-carbon', '32-other-library']) {
    const one = byId(id);
    test(one.title, marks(id, '@quick'), () => expectRefused(one));
  }
});

test.describe('33. The rest of the module is refused', () => {
  for (const id of ['33-helper', '33-helper-type']) {
    const one = byId(id);
    test(one.title, marks(id, '@quick'), () => expectRefused(one));
  }
});

test.describe('34. Its own files build', () => {
  test(
    '34. builds: files in src/clinical/ that import each other and nothing else, and a test file there that imports a library',
    marks('34-own-files', '@quick'),
    () => expectBuilds('34-own-files', [...ownFiles, testWithLibrary]),
  );
});

test.describe('35. The clock and chance are refused', () => {
  for (const id of ['35-date-now', '35-new-date', '35-math-random']) {
    const one = byId(id);
    test(one.title, marks(id, '@quick'), () => expectRefused(one));
  }
  test(
    '35. builds: a file in src/clinical/ that calls new Date(text) with a time handed to it',
    marks('35-new-date-text', '@quick'),
    () => expectBuilds('35-new-date-text', [dateFromText]),
  );
});

test.describe("36. The browser's own things are refused, and a word of the file's own is not", () => {
  for (const id of ['36-session-storage', '36-document', '36-local-storage']) {
    const one = byId(id);
    test(one.title, marks(id, '@quick'), () => expectRefused(one));
  }
  test(
    '36. builds: a file in src/clinical/ with a number of its own called window (a dosing window, in minutes)',
    marks('36-window-number', '@quick'),
    () => expectBuilds('36-window-number', [windowNumber]),
  );
});

test.describe('37. The lint setting agrees, in the module folder', () => {
  const allowed: MadeUpFile[] = [
    ...ownFiles,
    testWithLibrary,
    dateFromText,
    windowNumber,
    helper,
    helperTypes,
  ];

  test(
    '37. the lint setting passes the files of scenarios 34 to 36 that build',
    marks('37-passes', '@quick'),
    () => {
      const dir = copyOfMadeUp('37-passes');
      for (const one of allowed) addFile(dir, one.file, one.text);
      const linted = lintIn(dir);
      expect(linted.code, `the lint setting passes them\n${linted.said}`).toBe(0);
      expect([...linted.errors.keys()], `no file has an error\n${linted.said}`).toEqual([]);
    },
  );

  test(
    '37. the lint setting refuses each file of scenarios 32 to 36 the build refuses, and no other',
    marks('37-agrees', '@quick'),
    () => {
      const dir = copyOfMadeUp('37-agrees');
      for (const one of allowed) addFile(dir, one.file, one.text);
      for (const one of refusedFiles) addFile(dir, one.file, one.text);
      const linted = lintIn(dir);
      const shown = linted.said;
      expect(linted.code, `the lint setting fails with exit code 1\n${shown}`).toBe(1);
      for (const one of refusedFiles) {
        expect(
          (linted.errors.get(one.file) ?? []).some((m) => m.includes(one.word)),
          `${one.file}: an error names ${one.word}\n${shown}`,
        ).toBe(true);
      }
      const refused = refusedFiles.map((r) => r.file);
      expect(
        [...linted.errors.keys()].filter((file) => !refused.includes(file)),
        `only those files have errors: not ${allowed.map((a) => a.file).join(', ')}, not the module's own files\n${shown}`,
      ).toEqual([]);
    },
  );
});
