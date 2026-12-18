// The twelve scenarios of specs/local-view.md. Run by `npm run check:local`, after the unit
// tests of the checks' own logic (vitest.config.ts in this folder). Never dev3: the
// scenarios start the Docker backend themselves, through scripts/local.sh.
//
// One worker, files in name order, because the scenarios share one running system:
//   1-start         scenarios 1, 12 (first half), 9, 2, 3, 4 (first half)
//   2-change        scenarios 4 (second half), 5, 6
//   3-data          scenarios 7, 12 (second half), 8
//   4-cannot-start  scenario 10
//   5-nothing-else  scenario 11
// Every scenario runs even if an earlier one failed, and says so plainly when what it needs
// is not there. The files end in .scenario.ts, so the repo's other test runs leave them alone.
import path from 'node:path';
import { defineConfig, devices } from '@playwright/test';
import { repoRoot } from './support/env.js';

export default defineConfig({
  testDir: '.',
  testMatch: '*.scenario.ts',
  globalSetup: './global-setup.ts',
  globalTeardown: './global-teardown.ts',
  fullyParallel: false,
  workers: 1,
  retries: 0, // A flaky check is a failing check (AGENTS.md).
  forbidOnly: true,
  // Each step has its own time limit (support/env.ts); this one is only a last resort.
  timeout: 2 * 60 * 60_000,
  reporter: [
    ['list'],
    ['html', { open: 'never', outputFolder: path.join(repoRoot, 'e2e-report', 'local') }],
  ],
  outputDir: path.join(repoRoot, 'test-results', 'local'),
  use: {
    ...devices['Desktop Chrome'],
    viewport: { width: 1280, height: 800 },
    trace: 'off',
    screenshot: 'only-on-failure',
  },
});
