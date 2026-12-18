// Acceptance scenarios in a real browser, against the built app (vite preview)
// and the Docker backend. Never dev3.
import { defineConfig, devices } from '@playwright/test';

const baseURL = process.env['O4_URL'] ?? 'http://localhost:4173/o4/';

export default defineConfig({
  testDir: 'e2e',
  testMatch: '**/*.spec.ts',
  // Creates the spec's synthetic test patients through the OpenMRS REST API, once per run.
  globalSetup: './e2e/fixtures/global-setup.ts',
  fullyParallel: false,
  workers: 1,
  retries: 0, // A flaky check is a failing check (AGENTS.md).
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'e2e-report' }]],
  use: {
    baseURL,
    trace: 'off',
    video: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } },
    },
    {
      name: 'tablet',
      use: { ...devices['Desktop Chrome'], viewport: { width: 768, height: 1024 } },
    },
    // Scenario 19 (specs/find-and-open-patient.md): scenarios 14 to 16 and 23, tagged @timezone,
    // with the browser at the two ends of the world's time zones.
    {
      name: 'desktop-kiritimati',
      grep: /@timezone/,
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1280, height: 800 },
        timezoneId: 'Pacific/Kiritimati', // UTC+14
      },
    },
    {
      name: 'desktop-pago-pago',
      grep: /@timezone/,
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1280, height: 800 },
        timezoneId: 'Pacific/Pago_Pago', // UTC-11
      },
    },
  ],
  webServer: process.env['O4_URL']
    ? []
    : {
        command: 'npm run build -w @o4/core && npm run preview -w @o4/core',
        url: 'http://localhost:4173/o4/',
        reuseExistingServer: !process.env['CI'],
        timeout: 180_000,
      },
});
