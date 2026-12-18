// What a person does in the browser for scenarios 2, 3, 5 and 8, at either address: see the
// login page, log in, search for a patient, open the chart. Elements are found as a user
// finds them (labels, roles, visible text), the same way as e2e/site/support/flow.ts, whose
// steps were proved against real O3. Nothing here depends on which modules the site has.
import { expect, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { loginPassword, loginUser } from './env.js';
import type { SyntheticPatient } from './rest.js';

export interface Visit {
  origin: string;
  context: BrowserContext;
  page: Page;
}

/** A new browser with no cookies, so nothing is carried over from the other address. */
export async function openBrowser(browser: Browser, origin: string): Promise<Visit> {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    locale: 'en-US',
    serviceWorkers: 'block',
  });
  return { origin, context, page: await context.newPage() };
}

/** "At the address the login page appears." Goes to the spec's address exactly as given. */
export async function seeLoginPage({ page, origin }: Visit): Promise<void> {
  await page.goto(`${origin}/openmrs/spa`);
  await expect(
    page.getByLabel('Username', { exact: true }),
    `the login page's "Username" box at ${origin}/openmrs/spa`,
  ).toBeVisible({ timeout: 60_000 });
}

/**
 * "Logging in as admin reaches the home page." O3's login asks for the name, then the
 * password, then (unless one is remembered) a location; the first location offered is taken.
 */
export async function logIn(visit: Visit): Promise<void> {
  const { page } = visit;
  await seeLoginPage(visit);
  await page.getByLabel('Username', { exact: true }).fill(loginUser);
  const password = page.getByLabel('Password', { exact: true });
  if (!(await password.isVisible())) {
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
  }
  await password.fill(loginPassword);
  await page.getByRole('button', { name: 'Log in', exact: true }).click();
  await expect(page, 'after logging in: the location choice or the home page').toHaveURL(
    /\/openmrs\/spa\/(home|login\/location)/,
    { timeout: 60_000 },
  );
  if (page.url().includes('/login/location')) {
    const first = page.getByRole('radio').first();
    await expect(first, 'a location to choose').toBeVisible({ timeout: 30_000 });
    await first.check({ force: true });
    await page.getByRole('button', { name: 'Confirm', exact: true }).click();
  }
  await expect(page, 'the home page').toHaveURL(/\/openmrs\/spa\/home/, { timeout: 60_000 });
  await expect(
    page.getByRole('button', { name: 'Search patient' }),
    'the top bar of the home page, with its patient search',
  ).toBeVisible({ timeout: 60_000 });
  // docs/misses.md, 4 Dec 2026: the address was /home and the top bar was there, but the
  // middle of the page said "Page not found 404". Reaching the home page means it has
  // something to show. Checked once the page has stopped loading.
  await page.waitForLoadState('networkidle', { timeout: 60_000 });
  await expect(
    page.getByText('Page not found', { exact: false }),
    `the home page at ${visit.origin} after logging in says "Page not found"`,
  ).toHaveCount(0);
}

const chartLink = (page: Page, patient: SyntheticPatient) =>
  page.locator(`a[href*="/patient/${patient.uuid}/chart"]`).filter({ hasText: patient.familyName });

/** "A synthetic patient is found by search": typed into the top bar's search by name. */
export async function findBySearch(
  { page, origin }: Visit,
  patient: SyntheticPatient,
): Promise<void> {
  await page.getByRole('button', { name: 'Search patient' }).click();
  const box = page.getByRole('searchbox', { name: /Search for a patient/ });
  await box.fill(patient.fullName);
  await box.press('Enter');
  await expect(
    chartLink(page, patient).first(),
    `the search at ${origin} lists ${patient.fullName}`,
  ).toBeVisible({ timeout: 60_000 });
}

/** "and their chart opens": the found patient is clicked, and the chart shows their name and ID. */
export async function openChart({ page }: Visit, patient: SyntheticPatient): Promise<void> {
  await chartLink(page, patient).first().click();
  await expect(page).toHaveURL(new RegExp(`/openmrs/spa/patient/${patient.uuid}/chart`), {
    timeout: 60_000,
  });
  const banner = page.getByRole('banner', { name: 'patient banner' });
  await expect(banner, "the chart's patient banner").toContainText(patient.familyName, {
    timeout: 60_000,
  });
  await expect(banner).toContainText(patient.openmrsId);
}
