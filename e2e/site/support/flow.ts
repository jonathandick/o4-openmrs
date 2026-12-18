// Scenario 4 of specs/site-build-first-experiment.md as a list of steps: log in, choose a
// location, reach the home page, search for a synthetic patient, open the chart, open the
// outside module's "Nutrition" entry. Scenarios 3, 5 and 9 replay the same steps.
//
// Each step acts as a user would (roles, labels and visible text only) and then checks what
// the spec says must be true at that point. A step is finished when the page has settled.
import {
  expect,
  test as base,
  type Browser,
  type BrowserContext,
  type Page,
} from '@playwright/test';
import { adminPassword, adminUser, restGet, type Results } from '../../fixtures/openmrs-rest.js';
import { openmrsId, type TestPatient } from '../../fixtures/test-data.js';
import type { Target } from './env.js';
import { NetworkLog } from './network.js';

export const viewport = { width: 1280, height: 800 };

/** One browser, logged out, pointed at one running app, with everything it requests recorded. */
export interface Session {
  target: Target;
  context: BrowserContext;
  page: Page;
  log: NetworkLog;
  /** Errors the page's own code threw and nobody caught. */
  pageErrors: string[];
}

export async function openSession(browser: Browser, target: Target): Promise<Session> {
  const context = await browser.newContext({
    baseURL: target.baseUrl,
    viewport,
    deviceScaleFactor: 1,
    locale: 'en-US',
    reducedMotion: 'reduce',
    // A service worker could fetch files where the recorder cannot see them.
    serviceWorkers: 'block',
  });
  const log = await NetworkLog.attach(context);
  const page = await context.newPage();
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  return { target, context, page, log, pageErrors };
}

/** `open(target)` gives a fresh Session; on failure a screenshot of each is kept. */
export const test = base.extend<{ open: (target: Target) => Promise<Session> }>({
  open: async ({ browser }, use, testInfo) => {
    const sessions: Session[] = [];
    await use(async (target) => {
      const session = await openSession(browser, target);
      sessions.push(session);
      return session;
    });
    for (const session of sessions) {
      if (testInfo.status !== testInfo.expectedStatus) {
        const body = await session.page.screenshot().catch(() => undefined);
        if (body !== undefined) {
          await testInfo.attach(`${session.target.kind} at failure`, {
            body,
            contentType: 'image/png',
          });
        }
      }
      await session.context.close();
    }
  },
});

export interface FlowData {
  patient: TestPatient;
  /** A location the backend offers at login, chosen once so every run picks the same one. */
  locationName: string;
}

export async function loginLocationName(): Promise<string> {
  const found = await restGet<Results<{ display: string }>>(
    `/location?tag=${encodeURIComponent('Login Location')}&v=custom:(display)&limit=1`,
  );
  const first = found.results[0];
  if (first === undefined) throw new Error('The backend has no location tagged "Login Location"');
  return first.display;
}

/** Completed years of age today, in the time zone the tests run in. */
export function ageInYears(birthdate: string, today = new Date()): number {
  const [year = 0, month = 1, day = 1] = birthdate.split('-').map(Number);
  const hadBirthday =
    today.getMonth() + 1 > month || (today.getMonth() + 1 === month && today.getDate() >= day);
  return today.getFullYear() - year - (hadBirthday ? 0 : 1);
}

const chartLink = (page: Page, patient: TestPatient) =>
  page.locator(`a[href*="/patient/${patient.uuid}/chart"]`).filter({ hasText: patient.fullName });

export const patientBanner = (page: Page) => page.getByRole('banner', { name: 'patient banner' });

export const stepNames = [
  'login',
  'password',
  'location',
  'home',
  'search',
  'chart',
  'nutrition',
] as const;
export type StepName = (typeof stepNames)[number];

type Step = (session: Session, data: FlowData) => Promise<void>;

const steps: Record<StepName, Step> = {
  // The login page.
  login: async ({ page }) => {
    await page.goto('login');
    await expect(page.getByLabel('Username', { exact: true })).toBeVisible();
  },

  // The user gives a username and is asked for the password.
  password: async ({ page }) => {
    await page.getByLabel('Username', { exact: true }).fill(adminUser);
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await expect(page.getByLabel('Password', { exact: true })).toBeVisible();
  },

  // "A user logs in": they are asked to choose a location.
  location: async ({ page }, { locationName }) => {
    await page.getByLabel('Password', { exact: true }).fill(adminPassword);
    await page.getByRole('button', { name: 'Log in', exact: true }).click();
    await expect(page).toHaveURL(/\/openmrs\/spa\/login\/location$/);
    await expect(page.getByRole('radio', { name: locationName, exact: true })).toBeVisible();
  },

  // "chooses a location and reaches the home page".
  home: async ({ page }, { locationName }) => {
    await page.getByText(locationName, { exact: true }).click();
    await expect(page.getByRole('radio', { name: locationName, exact: true })).toBeChecked();
    await page.getByRole('button', { name: 'Confirm', exact: true }).click();
    await expect(page).toHaveURL(/\/openmrs\/spa\/home$/);
    // The top bar is there and shows the chosen location.
    const topBar = page.getByRole('banner').first();
    await expect(topBar.getByRole('button', { name: 'Change location' })).toContainText(
      locationName,
    );
    await expect(topBar.getByRole('button', { name: 'Search patient' })).toBeVisible();
  },

  // "They search for a synthetic patient".
  search: async ({ page }, { patient }) => {
    await page.getByRole('button', { name: 'Search patient' }).click();
    const box = page.getByRole('searchbox', { name: /Search for a patient/ });
    await box.fill(patient.fullName);
    await box.press('Enter');
    await expect(chartLink(page, patient)).toBeVisible();
  },

  // "and open the chart. The banner shows that patient's name, age, sex and identifier.
  // The chart's left menu has a "Nutrition" entry from the outside module".
  chart: async ({ page }, { patient }) => {
    await chartLink(page, patient).click();
    await expect(page).toHaveURL(new RegExp(`/openmrs/spa/patient/${patient.uuid}/chart`));
    const banner = patientBanner(page);
    await expect(banner).toContainText(patient.fullName);
    await expect(banner).toContainText(patient.sex);
    await expect(banner).toContainText(openmrsId(patient));
    const years = String(ageInYears(patient.birthdate));
    await expect(banner).toContainText(new RegExp(`(^|\\D)${years}\\s*(yrs|years)\\b`));
    await expect(
      page.getByRole('navigation', { name: 'Left navigation' }).getByRole('link', {
        name: 'Nutrition',
        exact: true,
      }),
    ).toBeVisible();
  },

  // "and opening it shows that module's widget."
  nutrition: async ({ page }, { patient }) => {
    await page
      .getByRole('navigation', { name: 'Left navigation' })
      .getByRole('link', { name: 'Nutrition', exact: true })
      .click();
    await expect(page).toHaveURL(new RegExp(`/patient/${patient.uuid}/chart/Nutrition$`));
    await expect(page.getByRole('heading', { name: 'Nutrition Summary' })).toBeVisible();
    // Still the same patient's chart.
    await expect(patientBanner(page)).toContainText(patient.fullName);
  },
};

/** Runs one step in one session and waits for the page to settle. */
export async function runStep(session: Session, name: StepName, data: FlowData): Promise<void> {
  session.log.step = name;
  await base.step(`${session.target.kind}: ${name}`, async () => {
    await steps[name](session, data);
    await session.log.settle(session.page);
  });
}

/** Runs the steps up to and including `last` (default: all of scenario 4). */
export async function runFlow(
  session: Session,
  data: FlowData,
  last: StepName = 'nutrition',
): Promise<void> {
  for (const name of stepNames) {
    await runStep(session, name, data);
    if (name === last) break;
  }
}
