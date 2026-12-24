/* global process */
// How a module's browser scenarios are run by `npm run check:module` (specs/o4-modules.md, "How a
// module's own tests and browser scenarios are written and run"). A module's browser scenarios are
// files named `*.scenario.{ts,js}` anywhere in its folder (not in node_modules). They are run by
// this repo's Playwright, on a copy of the module's folder, against the full site built with the
// module and the Docker backend. Each starts already logged in as the backend's admin, with the
// location chosen, and its `baseURL` is the site's address, so `page.goto('home')` works.
// The environment names: O4_MODULE_SITE_URL (the site), O4_MODULE_COPY (the copy's folder).
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { defineConfig, devices } from '@playwright/test';

const copy = process.env['O4_MODULE_COPY'] ?? process.cwd();

// Amendment 2, rule 17: a module may bring its own browser settings (`o4Check.browserSettings`, a
// Playwright settings file in the module: its screen size, time zone, language, its own way of
// logging in). The command gives its place in O4_MODULE_BROWSER_SETTINGS. What it sets wins over
// the foundation's below; what it leaves out stays as the foundation has it.
const ownFile = process.env['O4_MODULE_BROWSER_SETTINGS'];
const own =
  ownFile === undefined || ownFile === ''
    ? {}
    : (await import(pathToFileURL(ownFile).href)).default;

export default defineConfig({
  testDir: copy,
  testMatch: '**/*.scenario.{ts,js}',
  testIgnore: '**/node_modules/**',
  globalSetup:
    own.globalSetup === undefined
      ? path.join(import.meta.dirname, 'login.setup.mjs')
      : path.resolve(path.dirname(ownFile), own.globalSetup),
  fullyParallel: false,
  workers: 1,
  retries: 0, // A flaky check is a failing check (AGENTS.md).
  timeout: own.timeout ?? 3 * 60_000,
  // How long an assertion waits is the module's too, when it says (rule 17: its scenarios "run
  // under" its own browser settings). Left out, it stays the foundation's: Playwright's own 5 s.
  ...(own.expect === undefined ? {} : { expect: own.expect }),
  reporter: [['list']],
  outputDir: path.join(copy, '..', 'playwright-output'),
  use: {
    ...devices['Desktop Chrome'],
    viewport: { width: 1280, height: 800 },
    baseURL: process.env['O4_MODULE_SITE_URL'] ?? 'http://localhost:4380/openmrs/spa/',
    storageState: path.join(copy, '..', 'logged-in.json'),
    trace: 'off',
    ...(own.use ?? {}),
  },
});
