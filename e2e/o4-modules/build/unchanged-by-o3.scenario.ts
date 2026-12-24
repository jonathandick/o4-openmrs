// specs/o4-modules.md, amendment 3, scenario 55: "O4 is unchanged. The full site built with the
// made-up module has the same files as before this amendment." Moment 1 (the amendment's check
// plan), on two builds: the full site with no module, which check:quick makes
// (sites/reference-48/dist), and the full site with the made-up module, made here.
//
// Written on 24 Dec 2026 by a checks session, before anything of the amendment was built. As for
// scenario 2 (README, readings 2 and 38), a lasting check cannot compare with a build from before:
// every later change to the foundation would turn it red. So this check says what the module adds
// to a site today and requires that it adds nothing else; and the comparison itself is a command,
// `harness/compare-module-build.sh <commit>`, which the builder runs once, against the commit
// before the amendment's work.
import { existsSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { differences, fingerprintTree } from '../../site/support/commands.js';
import { isBuilt, outDir, readReport, runBuild, said, type ModuleBuild } from '../support/build.js';
import { backendPackage, fullSiteDist, madeUp, reportName } from '../support/env.js';
import { marks } from '../support/marks.js';
import { copyOfMadeUp, removeCopies } from '../support/module.js';

test.afterAll(() => {
  removeCopies();
});

test(
  '55. the full site built with the made-up module differs from the site without it by the module and @o4/backend alone',
  marks('55-o4-unchanged', '@quick'),
  async () => {
    expect(
      existsSync(path.join(fullSiteDist, reportName)),
      `the full site is built (npm run site-full:build writes ${reportName})`,
    ).toBe(true);
    const build: ModuleBuild = {
      name: '55-o4-unchanged',
      modules: { [madeUp.name]: copyOfMadeUp('55-o4-unchanged') },
    };
    const ran = await runBuild(build);
    expect(ran.code, `the build passes\n${said(ran)}`).toBe(0);
    expect(isBuilt(outDir(build)), 'the site is written').toBe(true);
    const without = readReport(fullSiteDist);
    const withModule = readReport(outDir(build));

    // The build report: what a site with a module gains (the slice's interface), and no more.
    const gained = (now: object, before: object): string[] =>
      Object.keys(now)
        .filter((key) => !(key in before))
        .sort();
    expect(gained(withModule, without), 'what the build report gains').toEqual(['o4Modules']);
    expect(
      gained(withModule.packages ?? {}, without.packages ?? {}),
      'the packages the site gains',
    ).toEqual([madeUp.name, backendPackage].sort());
    const entry = (withModule.o4Modules ?? []).find((one) => one.name === madeUp.name);
    expect(Object.keys(entry ?? {}).sort(), "the module's entry in the report").toEqual([
      'contract',
      'name',
      'pieces',
      'screens',
    ]);

    // The files: the module's own are new; of the rest, only the page, the app's entry file (whose
    // name holds its content's fingerprint) and the report differ.
    const moduleOf = new Map((withModule.files ?? []).map((file) => [file.path, file.module]));
    const entryFile = /^openmrs\.[0-9a-f]+\.js(\.map)?$/;
    const unexpected = differences(
      fingerprintTree(fullSiteDist),
      fingerprintTree(outDir(build)),
    ).filter((line) => {
      const [file = ''] = line.split(': ');
      if (line.endsWith(': new')) {
        const owner = moduleOf.get(file);
        return !(owner === madeUp.name || owner === backendPackage || entryFile.test(file));
      }
      if (line.endsWith(': gone')) return !entryFile.test(file);
      return !(file === 'index.html' || file === reportName);
    });
    expect(unexpected, 'files that differ and are not the module’s doing').toEqual([]);
  },
);
