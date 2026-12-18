// specs/find-and-open-patient.md, acceptance scenarios 5 to 7 (stay logged in, log out).
import { expect, test, type Page } from '@playwright/test';
import { fixtureData, openmrsId } from '../fixtures/test-data.js';
import {
  logIn,
  logOutButton,
  search,
  searchField,
  summaryHeading,
  summaryPath,
  usernameField,
} from './ui.js';

async function openAmaFromSearch(page: Page): Promise<void> {
  const { ama } = fixtureData().patients;
  await search(page, 'Testpatient');
  await page.getByRole('link', { name: ama.fullName, exact: true }).click();
  await expect(summaryHeading(page, ama.fullName)).toBeVisible();
}

test('5. Reload keeps session', { tag: '@release' }, async ({ page }) => {
  const { ama } = fixtureData().patients;
  await logIn(page);
  await openAmaFromSearch(page);
  const summaryUrl = page.url();

  await page.reload();

  await expect(summaryHeading(page, ama.fullName)).toBeVisible();
  expect(page.url()).toBe(summaryUrl);
  await expect(usernameField(page)).toHaveCount(0);
});

test('6. Log out', { tag: '@release' }, async ({ page }) => {
  const { ama } = fixtureData().patients;
  await logIn(page);
  await openAmaFromSearch(page);

  await logOutButton(page).click();
  await expect(usernameField(page)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Log in' })).toBeVisible();

  // Back must not show patient data: not the summary, not the search results.
  await page.goBack();
  await page.waitForLoadState('networkidle');
  await expect(page.getByText(ama.fullName)).toHaveCount(0);
  await expect(page.getByText(openmrsId(ama))).toHaveCount(0);

  // Opening a summary address directly returns to login.
  await page.goto(summaryPath(ama.uuid));
  await expect(usernameField(page)).toBeVisible();
  await expect(page).toHaveURL(/\/login(\?|#|$)/);
  await expect(page.getByText(ama.fullName)).toHaveCount(0);
});

test('7. Expired session', { tag: '@release' }, async ({ page }) => {
  // Remember where the app talks to OpenMRS, so the session can be ended there.
  const sessionUrls: string[] = [];
  page.on('request', (request) => {
    if (/\/ws\/rest\/v1\/session(\?|$)/.test(request.url())) sessionUrls.push(request.url());
  });
  await logIn(page);
  await expect(searchField(page)).toBeVisible();

  // End the OpenMRS session outside O4. page.request shares the browser's cookies, so this
  // logs out the very session the app is using.
  const appSessionUrl = sessionUrls[0]?.split('?')[0];
  const sessionUrl = appSessionUrl ?? new URL('/openmrs/ws/rest/v1/session', page.url()).href;
  const ended = await page.request.delete(sessionUrl);
  expect(ended.ok(), `DELETE ${sessionUrl} returned ${String(ended.status())}`).toBe(true);
  const after = (await (await page.request.get(sessionUrl)).json()) as { authenticated?: boolean };
  expect(after.authenticated, 'the OpenMRS session should now be ended').toBe(false);

  await search(page, 'Testpatient');

  await expect(
    page.getByText('Your session has ended. Please log in again.', { exact: true }),
  ).toBeVisible();
  await expect(usernameField(page)).toBeVisible();
  await expect(page.getByRole('link', { name: 'Ama Testpatient', exact: true })).toHaveCount(0);
});
