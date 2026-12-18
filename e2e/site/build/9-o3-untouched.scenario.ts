// specs/site-build-first-experiment.md, scenario 2: "The installed copy of every package in
// the module list, and of every @openmrs/* package, is identical before and after the build."
//
// This file runs last in the build group, so "after" means after every build of the run:
// the two builds of the reference site, the build with a module added and the build that
// is meant to fail. "Before" was recorded straight after site:install, by
// 1-install-and-build.scenario.ts.
import { existsSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { differences } from '../support/commands.js';
import {
  fingerprintO3Packages,
  loadFingerprints,
  o3PackagesBeforeFile,
} from '../support/installed.js';

test(
  '2. O3 untouched: every installed O3 package is identical before and after the builds',
  { tag: '@candidate' },
  () => {
    expect(
      existsSync(o3PackagesBeforeFile),
      'the fingerprints taken after site:install (run the whole build group, not this file alone)',
    ).toBe(true);
    const before = loadFingerprints(o3PackagesBeforeFile);
    expect(before.size, 'files fingerprinted before the builds').toBeGreaterThan(0);
    expect(
      differences(before, fingerprintO3Packages()),
      'files of installed O3 packages that changed, appeared or disappeared',
    ).toEqual([]);
  },
);
