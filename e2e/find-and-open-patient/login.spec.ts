// specs/find-and-open-patient.md, acceptance scenarios 1 to 4 (log in).
import { expect, test } from '@playwright/test';
import { fixtureData } from '../fixtures/test-data.js';
import {
  adminPassword,
  adminUser,
  fillLogin,
  logIn,
  logOutButton,
  passwordField,
  search,
  searchField,
  usernameField,
  visiblePhrase,
} from './ui.js';

test('1. Log in', { tag: '@release' }, async ({ page }) => {
  const { adminDisplayName } = fixtureData();
  await fillLogin(page, adminUser, adminPassword);

  await expect(searchField(page)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Search', exact: true })).toBeVisible();
  await expect(visiblePhrase(page, adminDisplayName)).toBeVisible();
  await expect(logOutButton(page)).toBeVisible();
});

test('2. Wrong password', { tag: '@release' }, async ({ page }) => {
  await fillLogin(page, adminUser, 'not-the-password');

  await expect(page.getByText('Wrong username or password.', { exact: true })).toBeVisible();
  await expect(passwordField(page)).toHaveValue('');
  await expect(usernameField(page)).toHaveValue(adminUser);
  await expect(searchField(page)).toHaveCount(0);
});

test('3. Backend down', { tag: '@release' }, async ({ page }) => {
  // The OpenMRS server cannot be reached at all, from the moment O4 opens.
  await page.route('**/openmrs/**', (route) => route.abort('connectionrefused'));
  await page.goto('login');

  await usernameField(page).fill(adminUser);
  await passwordField(page).fill(adminPassword);
  await page.getByRole('button', { name: 'Log in' }).click();

  await expect(page.getByText('Cannot reach the OpenMRS server.', { exact: true })).toBeVisible();
  await expect(page.getByText('Wrong username or password.')).toHaveCount(0);
  await expect(searchField(page)).toHaveCount(0);
});

test('4. No stored password', { tag: '@release' }, async ({ page, context }) => {
  await logIn(page);
  // Use the app a little so anything it would store has been stored.
  await search(page, 'Testpatient');
  await expect(page.getByRole('link', { name: 'Ama Testpatient', exact: true })).toBeVisible();

  const stored = await page.evaluate(() => {
    const dump = (s: Storage) =>
      Array.from({ length: s.length }, (_, i) => {
        const key = s.key(i) ?? '';
        return `${key}=${s.getItem(key) ?? ''}`;
      });
    return {
      localStorage: dump(window.localStorage),
      sessionStorage: dump(window.sessionStorage),
      readableCookies: document.cookie,
    };
  });
  const allCookies = (await context.cookies()).map((c) => `${c.name}=${c.value}`);

  // The password itself, and the Basic auth token that encodes it.
  const secrets = [adminPassword, btoa(`${adminUser}:${adminPassword}`)];
  for (const secret of secrets) {
    expect(stored.localStorage.join('\n')).not.toContain(secret);
    expect(stored.sessionStorage.join('\n')).not.toContain(secret);
    expect(stored.readableCookies).not.toContain(secret);
    expect(allCookies.join('\n')).not.toContain(secret);
  }
});
