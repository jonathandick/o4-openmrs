/* global process, URL */
// Logs in once as the Docker backend's admin (synthetic) and saves the browser's state, so every
// browser scenario of a module starts logged in with the location chosen.
import path from 'node:path';
import { chromium, expect } from '@playwright/test';
const adminUser = process.env['OPENMRS_USER'] ?? 'admin';
const adminPassword = process.env['OPENMRS_PASSWORD'] ?? 'Admin123';
const smokeLocation = process.env['SMOKE_LOCATION'] ?? 'Outpatient Clinic';

export default async function login() {
  const copy = process.env['O4_MODULE_COPY'] ?? process.cwd();
  const base = process.env['O4_MODULE_SITE_URL'] ?? 'http://localhost:4380/openmrs/spa/';
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ baseURL: base });
    await page.goto(new URL('login', base).href);
    await page.getByLabel('Username', { exact: true }).fill(adminUser);
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await page.getByLabel('Password', { exact: true }).fill(adminPassword);
    await page.getByRole('button', { name: 'Log in', exact: true }).click();
    await page.getByText(smokeLocation, { exact: true }).click();
    await page.getByRole('button', { name: 'Confirm', exact: true }).click();
    await expect(page).toHaveURL(/\/home(\/|$)/);
    await page.context().storageState({ path: path.join(copy, '..', 'logged-in.json') });
  } finally {
    await browser.close();
  }
}
