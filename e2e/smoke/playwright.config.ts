// The smoke test of specs/pipeline.md (scenarios 7 and 8). UNPROVED: see e2e/smoke/smoke.ts.
//   SITE_URL   the full site as built (default http://localhost:4320/openmrs/spa/)
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: '.',
  testMatch: /\.scenario\.ts$/,
  timeout: 5 * 60_000,
  retries: 0,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: process.env['SITE_URL'] ?? 'http://localhost:4320/openmrs/spa/',
    trace: 'off',
  },
});
