// Scenarios for specs/site-build-first-experiment.md. Run by `npm run check:site`
// (harness/check-site.sh), which builds and starts what they need. Never dev3.
//
// Two groups, run one after the other:
//   build    scenarios 1, 2, 6, 7, 8, 10: they run the build side's commands themselves
//   browser  scenarios 3, 4, 5, 9: a real browser against the served build and the
//            like-for-like O3 (see support/env.ts for the URLs and how to point them elsewhere)
//
// The files end in .scenario.ts, not .spec.ts or .test.ts, so the repo's main Playwright and
// Vitest runs (which take every .spec.ts and .test.ts under e2e/) leave them alone.
import path from 'node:path';
import { defineConfig, devices } from '@playwright/test';
import { repoRoot, workDir } from './support/env.js';

export default defineConfig({
  testDir: '.',
  testMatch: '**/*.scenario.ts',
  fullyParallel: false,
  workers: 1,
  retries: 0, // A flaky check is a failing check (AGENTS.md).
  forbidOnly: true,
  reporter: [
    ['list'],
    ['html', { open: 'never', outputFolder: path.join(repoRoot, 'e2e-report', 'site') }],
  ],
  outputDir: path.join(repoRoot, 'test-results', 'site'),
  // Scenario 5 compares the app's screenshots with the like-for-like O3's, taken in the same
  // run. They are written here first; nothing is kept in the repo.
  snapshotPathTemplate: path.join(workDir, 'o3-screenshots', '{arg}{ext}'),
  updateSnapshots: 'none',
  use: {
    ...devices['Desktop Chrome'],
    viewport: { width: 1280, height: 800 },
    trace: 'off',
  },
  projects: [
    { name: 'build', testDir: './build', timeout: 20 * 60_000 },
    { name: 'browser', testDir: './browser', timeout: 5 * 60_000 },
  ],
});
