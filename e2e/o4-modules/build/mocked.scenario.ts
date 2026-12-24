// specs/o4-modules.md, amendment 2, scenarios 38 to 41: a mocked module (rules 22 and 23, with way
// A of question 1, approved 19 Dec 2026: a mocked module is refused unless the site says
// `"allowMocked": true`). Moment 1 (the amendment's check plan: "The build's own refusals and its
// report, on made-up module files. No backend").
//
// Written on 19 Dec 2026 by a checks session from the amendment's text and the interfaces the spec
// already states; the build's code was not read.
//
// "A site that allows mocked modules" is the full site (sites/reference-48) built with a copy of its
// module list, modules.json, that says `"allowMocked": true` and is otherwise the same, given by the
// build's own option for a site's module list, `--modules <file>` (support/amendment-2.ts). "A site
// whose list does not allow" is the full site itself, whose list does not say it. "The mocked copy" is a copy of
// the made-up module with `o4Mocked` (one sentence) in its package.json and a file in
// src/data/mock/ (harness/fixtures/o4-module-made-up-amendment-2/mocked/).
import { existsSync, rmSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import {
  failedLine,
  isBuilt,
  outDir,
  problemsOf,
  readReport,
  runBuild,
  said,
  type ModuleBuild,
} from '../support/build.js';
import {
  copyWithKit,
  editPackage,
  fullSiteAllowsMocked,
  mockFolder,
  mockedSentence,
  packageOf,
  moduleListAllowingMocked,
  runBuildWithList,
} from '../support/amendment-2.js';
import { madeUp } from '../support/env.js';
import { marks } from '../support/marks.js';
import { copyOfMadeUp, removeCopies } from '../support/module.js';
import type { Ran } from '../../site/support/commands.js';

test.afterAll(() => {
  removeCopies();
});

const buildOf = (name: string, dir: string): ModuleBuild => ({
  name,
  modules: { [madeUp.name]: dir },
});

let allowing: string | undefined;
/** The full site's module list with `"allowMocked": true`, made once for this file. */
const listThatAllows = (): string => (allowing ??= moduleListAllowingMocked());

/** Expects a refused build: exit code 1, the FAILED line, nothing written. Returns its problems. */
function refusedProblems(ran: Ran, build: ModuleBuild): string[] {
  expect(ran.code, `the build is refused with exit code 1\n${said(ran)}`).toBe(1);
  expect(ran.output, `the build says ${failedLine}\n${said(ran)}`).toContain(failedLine);
  expect(existsSync(outDir(build)), 'a refused build writes nothing').toBe(false);
  return problemsOf(ran.output);
}

const ofModule = (problems: string[]): string[] =>
  problems.filter((p) => p.startsWith(`${madeUp.name}: `));

test.describe('38. Declared, and shown', () => {
  test(
    "38. the mocked copy builds at a site that allows mocked modules, and the build report's entry for it holds mocked with the sentence",
    marks('38-declared', '@quick'),
    async () => {
      const dir = copyWithKit('38-declared', 'mocked');
      expect(packageOf(dir)['o4Mocked'], 'the copy declares it is mocked').toBe(mockedSentence);
      expect(existsSync(path.join(dir, mockFolder)), `the copy has ${mockFolder}/`).toBe(true);
      const build = buildOf('38-declared', dir);
      const ran = await runBuildWithList(build, listThatAllows());
      expect(ran.code, `the build passes\n${said(ran)}`).toBe(0);
      expect(isBuilt(outDir(build)), 'the site is written').toBe(true);
      const entry = (readReport(outDir(build)).o4Modules ?? []).find((m) => m.name === madeUp.name);
      expect(entry, 'the build report lists the module').toBeDefined();
      expect(
        (entry as Record<string, unknown> | undefined)?.['mocked'],
        'its entry holds mocked, with the sentence',
      ).toBe(mockedSentence);
    },
  );
});

test.describe('39. A site that has not said yes refuses it', () => {
  test(
    '39. refused: the mocked copy at a site whose list does not allow mocked modules; the message names the module, says it is mocked, and says what to add',
    marks('39-not-allowed', '@quick'),
    async () => {
      expect(fullSiteAllowsMocked(), "the full site's list does not allow mocked modules").not.toBe(
        true,
      );
      const dir = copyWithKit('39-not-allowed', 'mocked');
      const build = buildOf('39-not-allowed', dir);
      const problems = refusedProblems(await runBuild(build), build);
      const all = problems.join('\n');
      const mine = ofModule(problems);
      expect(mine, `a problem names the module; the problems:\n${all}`).not.toEqual([]);
      expect(
        mine.some((p) => /mocked/i.test(p.slice(madeUp.name.length)) && p.includes('allowMocked')),
        `a problem of the module says it is mocked and names allowMocked, what a site adds; the problems:\n${all}`,
      ).toBe(true);
    },
  );
});

test.describe('40. The folder and the declaration agree', () => {
  test(
    `40. refused: a module with a ${mockFolder}/ folder and no o4Mocked (at a site that allows mocked modules)`,
    marks('40-folder-no-declaration', '@quick'),
    async () => {
      const dir = copyWithKit('40-folder-no-declaration', 'mocked');
      editPackage(dir, (raw) => {
        delete raw['o4Mocked'];
      });
      expect(existsSync(path.join(dir, mockFolder)), `the copy has ${mockFolder}/`).toBe(true);
      const build = buildOf('40-folder-no-declaration', dir);
      const problems = refusedProblems(await runBuildWithList(build, listThatAllows()), build);
      const all = problems.join('\n');
      expect(
        ofModule(problems).some((p) => p.includes('o4Mocked')),
        `a problem names the module and o4Mocked; the problems:\n${all}`,
      ).toBe(true);
    },
  );

  test(
    `40. refused: a module with o4Mocked and no ${mockFolder}/ folder (at a site that allows mocked modules)`,
    marks('40-declaration-no-folder', '@quick'),
    async () => {
      const dir = copyWithKit('40-declaration-no-folder', 'mocked');
      rmSync(path.join(dir, mockFolder), { recursive: true, force: true });
      expect(packageOf(dir)['o4Mocked'], 'the copy declares it is mocked').toBe(mockedSentence);
      const build = buildOf('40-declaration-no-folder', dir);
      const problems = refusedProblems(await runBuildWithList(build, listThatAllows()), build);
      const all = problems.join('\n');
      expect(
        ofModule(problems).some((p) => p.includes(mockFolder)),
        `a problem names the module and ${mockFolder}; the problems:\n${all}`,
      ).toBe(true);
    },
  );
});

test.describe('41. A module that is not mocked is unchanged', () => {
  test(
    '41. the made-up module as it stands builds at a site that does not allow mocked modules, and its entry in the build report is what it was',
    marks('41-not-mocked', '@quick'),
    async () => {
      expect(fullSiteAllowsMocked(), "the full site's list does not allow mocked modules").not.toBe(
        true,
      );
      const dir = copyOfMadeUp('41-not-mocked');
      const build = buildOf('41-not-mocked', dir);
      const ran = await runBuild(build);
      expect(ran.code, `the build passes\n${said(ran)}`).toBe(0);
      expect(isBuilt(outDir(build)), 'the site is written').toBe(true);
      const entry = (readReport(outDir(build)).o4Modules ?? []).find((m) => m.name === madeUp.name);
      expect(entry, 'the build report lists the module').toBeDefined();
      // What it was: "The slice's interface", the build report's `o4Modules` entry.
      expect(
        Object.keys(entry ?? {}).sort(),
        'its entry has the keys it had, and no mocked',
      ).toEqual(['contract', 'name', 'pieces', 'screens']);
      expect(entry?.contract, 'contract 1').toBe(madeUp.contract);
      expect(entry?.screens, 'its one screen').toEqual([madeUp.screen]);
      expect(entry?.pieces, 'its one piece').toEqual([
        { name: madeUp.piece.name, slots: [madeUp.piece.slot], component: madeUp.piece.component },
      ]);
    },
  );
});
