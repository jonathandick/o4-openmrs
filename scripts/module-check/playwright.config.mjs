/* global process */
// How a module's browser scenarios are run by `npm run check:module` (specs/o4-modules.md, "How a
// module's own tests and browser scenarios are written and run"). A module's browser scenarios are
// files named `*.scenario.{ts,js}` anywhere in its folder (not in node_modules). They are run by
// this repo's Playwright, on a copy of the module's folder, against the full site built with the
// module and the Docker backend. Each starts already logged in as the backend's admin, with the
// location chosen, and its `baseURL` is the site's address, so `page.goto('home')` works.
// The environment names: O4_MODULE_SITE_URL (the site), O4_MODULE_COPY (the copy's folder).
import path from 'node:path';
import { defineConfig, devices } from '@playwright/test';

const copy = process.env['O4_MODULE_COPY'] ?? process.cwd();

export default defineConfig({
  testDir: copy,
  testMatch: '**/*.scenario.{ts,js}',
  testIgnore: '**/node_modules/**',
  globalSetup: path.join(import.meta.dirname, 'login.setup.mjs'),
  fullyParallel: false,
  workers: 1,
  retries: 0, // A flaky check is a failing check (AGENTS.md).
  timeout: 3 * 60_000,
  reporter: [['list']],
  outputDir: path.join(copy, '..', 'playwright-output'),
  use: {
    ...devices['Desktop Chrome'],
    viewport: { width: 1280, height: 800 },
    baseURL: process.env['O4_MODULE_SITE_URL'] ?? 'http://localhost:4380/openmrs/spa/',
    storageState: path.join(copy, '..', 'logged-in.json'),
    trace: 'off',
  },
});
