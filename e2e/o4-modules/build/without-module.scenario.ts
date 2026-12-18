// specs/o4-modules.md, scenario 2: "The site without it is unchanged. The full site built with no
// module has the same build report and the same files as before this spec." Moment 1, on the one
// build of the full site that check:quick makes (`npm run site-full:build`, sites/reference-48/dist).
//
// What a lasting check can say (README, reading 2): the interface states that the build report
// gains `o4Modules` only when the site has a module, and that the build supplies `@o4/backend`
// only to a site that has one. So, of the site as built: no `o4Modules` key, no module and no
// `@o4/backend` among its packages, and no file of the build belongs to either. The byte-for-byte
// comparison with the build from before the spec was made once, by hand, on 17 Dec 2026 (README);
// it is not repeated on every change, because every later change to the foundation would turn it
// red.
import { existsSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { readReport } from '../support/build.js';
import { backendPackage, fullSiteDist, madeUp, reportName } from '../support/env.js';
import { marks } from '../support/marks.js';

test(
  "2. the full site built with no module: no module's trace in its report or its files",
  marks('2-without-module', '@quick'),
  () => {
    expect(
      existsSync(path.join(fullSiteDist, reportName)),
      `the full site is built (npm run site-full:build writes ${reportName})`,
    ).toBe(true);
    const report = readReport(fullSiteDist);
    expect(Object.keys(report), 'the report has no o4Modules key').not.toContain('o4Modules');
    const packages = Object.keys(report.packages ?? {});
    expect(packages.length, 'the report lists packages').toBeGreaterThan(0);
    expect(packages, `the packages do not include ${backendPackage}`).not.toContain(backendPackage);
    expect(packages, `the packages do not include ${madeUp.name}`).not.toContain(madeUp.name);
    const files = report.files ?? [];
    expect(files.length, 'the report lists files').toBeGreaterThan(0);
    const theirs = files.filter((f) => f.module === backendPackage || f.module === madeUp.name);
    expect(theirs, `no file belongs to ${backendPackage} or a module`).toEqual([]);
  },
);
