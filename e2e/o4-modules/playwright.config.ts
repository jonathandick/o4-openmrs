// Scenarios for specs/o4-modules.md. Run by `npm run check:o4-modules` (harness/check-o4-modules.sh).
// Never dev3.
//
// Groups, following the spec's check plan:
//   build    scenarios 2 and 5 to 10, and the inputs of planted faults 1 and 2: the build's own
//            refusals and its report. No backend. Moment 1: check:quick runs its quick tests in
//            its "one-build" step, after the full site is installed and built.
//   site     scenarios 1, 3 and 4: the full site built with the made-up module, against the
//            Docker backend. Moment 2.
//   planted  planted fault 5 in a running full site. Moment 2.
//   command  scenarios 12 and 13: `npm run check:module`. Moment 2.
//   o3       scenarios 43 to 46 (amendment 3): a module's O3 version in the pinned standard O3
//            frontend (port 4374), against the Docker backend. Moment 2.
// Tests of what the slice did not build are pending (pending.json, support/marks.ts).
//
// The files end in .scenario.ts, so the repo's main Playwright and Vitest runs leave them alone.
import path from 'node:path';
import { defineConfig, devices } from '@playwright/test';
import { repoRoot } from './support/env.js';

export default defineConfig({
  testDir: '.',
  testMatch: '**/*.scenario.ts',
  fullyParallel: false,
  workers: 1,
  retries: 0, // A flaky check is a failing check (AGENTS.md).
  forbidOnly: true,
  reporter: [
    ['list'],
    ['html', { open: 'never', outputFolder: path.join(repoRoot, 'e2e-report', 'o4-modules') }],
  ],
  outputDir: path.join(repoRoot, 'test-results', 'o4-modules'),
  use: {
    ...devices['Desktop Chrome'],
    viewport: { width: 1280, height: 800 },
    trace: 'off',
    actionTimeout: 15_000,
    navigationTimeout: 45_000,
  },
  expect: { timeout: 15_000 },
  projects: [
    { name: 'build', testDir: './build', timeout: 10 * 60_000 },
    { name: 'site', testDir: './site', timeout: 5 * 60_000 },
    { name: 'planted', testDir: './planted', timeout: 5 * 60_000 },
    { name: 'o3', testDir: './o3', timeout: 5 * 60_000 },
    { name: 'command', testDir: './command', timeout: 50 * 60_000 },
  ],
});
