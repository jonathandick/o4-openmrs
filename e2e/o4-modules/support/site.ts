// The running full site of scenarios 1, 3 and 4 (and planted fault 5): built with a module, served
// by the build's own server against the Docker backend. What is looked for on the page is the
// interface's ("The made-up module"); what is looked for in O3's own parts (the help menu's
// button, the left menu, the top bar) is O3's, as the running app shows it.
import { expect, type Locator, type Page } from '@playwright/test';
import { adminPassword, adminUser, restGet, type Results } from '../../fixtures/openmrs-rest.js';
import { startServer, type Server } from '../../site/support/commands.js';
import { smokeLocation, smokePatient } from '../../smoke/smoke.js';
import { outDir, type ModuleBuild } from './build.js';

export const spa = '/openmrs/spa/';

export function serve(build: ModuleBuild, port: number): Promise<Server> {
  return startServer(
    process.execPath,
    [
      'packages/assemble/bin/o4-assemble.js',
      'serve',
      '--dir',
      outDir(build),
      '--port',
      String(port),
    ],
    `http://localhost:${String(port)}${spa}`,
  );
}

/** Logs in as the backend's admin (synthetic) and chooses the location. Ends on the home page. */
export async function logIn(page: Page, base: string): Promise<void> {
  await page.goto(new URL('login', base).href);
  await page.getByLabel('Username', { exact: true }).fill(adminUser);
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await page.getByLabel('Password', { exact: true }).fill(adminPassword);
  await page.getByRole('button', { name: 'Log in', exact: true }).click();
  await page.getByText(smokeLocation, { exact: true }).click();
  await page.getByRole('button', { name: 'Confirm', exact: true }).click();
  await expect(page).toHaveURL(/\/home(\/|$)/);
}

/** Logs out through O3's own account menu. Ends on the login page. */
export async function logOut(page: Page, base: string): Promise<void> {
  await page.goto(new URL('home', base).href);
  await page
    .getByRole('button', { name: /my account/i })
    .first()
    .click();
  await page.getByRole('button', { name: /log ?out/i }).click();
  await expect(page.getByLabel('Username', { exact: true })).toBeVisible();
}

/** A synthetic patient's chart address (the backend's demo data, as the smoke test uses). */
export async function chartPath(): Promise<string> {
  const found = await restGet<Results<{ uuid: string; display: string }>>(
    `/patient?q=${encodeURIComponent(smokePatient)}&v=custom:(uuid,display)`,
  );
  const patient = found.results[0];
  if (patient === undefined) throw new Error(`The backend has no patient "${smokePatient}"`);
  return `patient/${patient.uuid}/chart`;
}

/** O3's help menu: the "?" in the top bar. */
export const helpButton = (page: Page): Locator =>
  page.getByRole('button', { name: 'Help menu', exact: true });

/** The made-up module's piece in the help menu (the interface). */
export const helpEntry = (page: Page): Locator => page.locator('[data-made-up-module-help-entry]');

/** The made-up module's screen (the interface). */
export const screen = (page: Page): Locator => page.locator('[data-made-up-module-screen]');

/**
 * Scenario 3 on one page: the help menu holds the module's entry, reading "Made-up module", and
 * choosing it opens the module's screen at its address.
 */
export async function expectEntryOpensScreen(
  page: Page,
  where: string,
  screenPath: string,
): Promise<void> {
  await expect(helpButton(page), `${where}: the help menu's button`).toBeVisible();
  await helpButton(page).click();
  const entry = helpEntry(page);
  await expect(entry, `${where}: the help menu holds the module's entry`).toBeVisible();
  await expect(entry, `${where}: the entry reads "Made-up module"`).toHaveText('Made-up module');
  await entry.click();
  await expect(page, `${where}: choosing the entry goes to the module's screen`).toHaveURL(
    new RegExp(`${spa}${screenPath}$`),
  );
  await expect(screen(page), `${where}: the module's screen is shown`).toBeVisible();
}
