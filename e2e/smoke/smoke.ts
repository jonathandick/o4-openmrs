// The smoke test of specs/pipeline.md ("The smoke test", steps 1 to 7), written by the checks
// session from the spec text. The only browser test every change gets: on the full site as built,
// against the Docker backend, with synthetic data. It says outright what must be true; it does
// not build or look at O3.
//
// UNPROVED: written before the moment 1 builder's work. It has not run against a real site
// (scenario 7) or against the four planted faults (scenario 8). e2e/pipeline/README.md lists
// what its builder must confirm against the running site; what it says must be true is not
// to be loosened to make it pass.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, type Locator, type Page } from '@playwright/test';
import { adminPassword, adminUser } from '../fixtures/openmrs-rest.js';

export const repoRoot = path.resolve(import.meta.dirname, '..', '..');

/** The synthetic location and patient (the backend's demo data). */
export const smokeLocation = process.env['SMOKE_LOCATION'] ?? 'Outpatient Clinic';
export const smokePatient = process.env['SMOKE_PATIENT'] ?? 'Joshua Johnson';

/** "Page not found" and O3's error page. Their wording is to be confirmed on the running site. */
export const errorPageTexts = [/page not found/i, /something went wrong/i];

export const leftMenu = (page: Page): Locator =>
  page.getByRole('navigation', { name: 'Left navigation' });

/** The main area of the page: everything but the menus and the top bar. */
export const mainArea = (page: Page): Locator => page.locator('main, [role="main"]').first();

/** The entries of the left menu on the page now shown, read from the page itself. */
export async function leftMenuEntries(page: Page): Promise<{ name: string; href: string }[]> {
  const links = leftMenu(page).getByRole('link');
  await expect(links.first(), 'the left menu has entries').toBeVisible();
  const out: { name: string; href: string }[] = [];
  for (const link of await links.all()) {
    const name = (await link.innerText()).trim();
    const href = (await link.getAttribute('href')) ?? '';
    if (name !== '' && !out.some((e) => e.name === name)) out.push({ name, href });
  }
  return out;
}

/** A screen is shown: visible text in its main area, and neither the error page nor "Page not found". */
export async function expectScreen(page: Page, what: string): Promise<void> {
  const main = mainArea(page);
  await expect(main, `${what}: the main area`).toBeVisible();
  await expect
    .poll(async () => (await main.innerText()).trim().length, {
      message: `${what}: visible text in the main area`,
    })
    .toBeGreaterThan(0);
  for (const text of errorPageTexts) {
    await expect(page.getByText(text), `${what}: the page says ${String(text)}`).toHaveCount(0);
  }
}

/**
 * Step 5 for one menu: open every entry of the left menu shown at `menuUrl`, once each, and
 * judge each screen. Returns the names opened. `onScreen` names the screen for step 7.
 */
export async function openEveryMenuEntry(
  page: Page,
  menuUrl: string,
  label: string,
  onScreen: (screen: string) => void,
): Promise<string[]> {
  await page.goto(menuUrl);
  const entries = await leftMenuEntries(page);
  const opened: string[] = [];
  for (const entry of entries) {
    onScreen(`${label}: ${entry.name}`);
    await page.goto(menuUrl);
    await leftMenu(page).getByRole('link', { name: entry.name, exact: true }).first().click();
    await expectScreen(page, `${label} entry "${entry.name}"`);
    opened.push(entry.name);
  }
  return opened;
}

/** One entry of harness/o3-console-errors.json: an error O3 itself writes on a screen. */
export interface O3ConsoleError {
  screen: string;
  /** A part of the message, matched as plain text. */
  error: string;
}

export function readO3ConsoleErrors(
  file = path.join(repoRoot, 'harness/o3-console-errors.json'),
): O3ConsoleError[] {
  return JSON.parse(readFileSync(file, 'utf8')) as O3ConsoleError[];
}

export class SmokeFailure extends Error {
  constructor(
    readonly step: number,
    readonly reason: unknown,
  ) {
    super(
      `smoke test step ${String(step)}: ${reason instanceof Error ? reason.message : String(reason)}`,
    );
  }
}

/**
 * The smoke test's seven steps on the site at `base` (ending in "/", e.g.
 * http://localhost:4320/openmrs/spa/). Throws SmokeFailure naming the first step that failed.
 */
export async function runSmoke(page: Page, base: string, allowed: O3ConsoleError[]): Promise<void> {
  let screen = 'login';
  const errors: { screen: string; text: string }[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push({ screen, text: m.text() });
  });
  page.on('pageerror', (e) => errors.push({ screen, text: `uncaught: ${e.message}` }));

  const step = async (n: number, run: () => Promise<void>) => {
    try {
      await run();
    } catch (e) {
      throw new SmokeFailure(n, e);
    }
  };
  const url = (p: string) => new URL(p, base).href;

  // 1. Log in as a synthetic user and choose a location.
  await step(1, async () => {
    await page.goto(url('login'));
    await page.getByLabel('Username', { exact: true }).fill(adminUser);
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await page.getByLabel('Password', { exact: true }).fill(adminPassword);
    await page.getByRole('button', { name: 'Log in', exact: true }).click();
    screen = 'location';
    await page.getByText(smokeLocation, { exact: true }).click();
    await page.getByRole('button', { name: 'Confirm', exact: true }).click();
  });

  // 2. The home page shows the content its module puts there, and a left menu with entries.
  //    It does not say "Page not found".
  await step(2, async () => {
    screen = 'home';
    await expect(page).toHaveURL(/\/home(\/|$)/);
    await expectScreen(page, 'the home page');
    await expect(
      leftMenu(page).getByRole('link').first(),
      "the home page's left menu",
    ).toBeVisible();
  });
  const homeUrl = page.url();

  // 3. Search for a synthetic patient by name from the top bar, and open that patient's chart.
  //    The banner shows the patient's name.
  await step(3, async () => {
    screen = 'search';
    await page.getByRole('button', { name: 'Search patient' }).click();
    const box = page.getByRole('searchbox', { name: /Search for a patient/ });
    await box.fill(smokePatient);
    await box.press('Enter');
    screen = 'chart';
    await page
      .locator('a[href*="/patient/"][href*="/chart"]')
      .filter({ hasText: smokePatient })
      .first()
      .click();
    await expect(page).toHaveURL(/\/patient\/[^/]+\/chart/);
    await expect(page.getByLabel(/patient banner/i).first(), 'the patient banner').toContainText(
      smokePatient,
    );
  });
  const chartUrl = page.url();

  // 4. The chart's Visits page shows its strip of tabs with at least one tab.
  await step(4, async () => {
    screen = 'visits';
    await leftMenu(page).getByRole('link', { name: 'Visits', exact: true }).click();
    const strip = mainArea(page).getByRole('tablist').first();
    await expect(strip, 'the strip of tabs on the Visits page').toBeVisible();
    expect(await strip.getByRole('tab').count(), 'tabs in the strip').toBeGreaterThanOrEqual(1);
  });

  // 5. Open every entry of the home page's left menu and of the chart's, once each.
  await step(5, async () => {
    await openEveryMenuEntry(page, homeUrl, 'home menu', (s) => (screen = s));
    await openEveryMenuEntry(page, chartUrl, 'chart menu', (s) => (screen = s));
  });

  // 6. Log out. The login page appears.
  await step(6, async () => {
    screen = 'logout';
    await page.goto(homeUrl);
    await page
      .getByRole('button', { name: /user|my account/i })
      .first()
      .click();
    await page.getByRole('button', { name: /log ?out/i }).click();
    await expect(page.getByLabel('Username', { exact: true })).toBeVisible();
  });

  // 7. No console error and no uncaught failure, except those O3 itself writes on these screens.
  await step(7, () => {
    const own = errors.filter(
      (e) => !allowed.some((a) => a.screen === e.screen && e.text.includes(a.error)),
    );
    expect(own, 'console errors not on harness/o3-console-errors.json').toEqual([]);
    return Promise.resolve();
  });
}
