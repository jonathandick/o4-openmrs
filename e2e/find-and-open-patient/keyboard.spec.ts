// specs/find-and-open-patient.md, acceptance scenario 20 (keyboard only).
// Only the address bar (page.goto) and the keyboard are used: no clicks, no fill().
import { expect, test } from '@playwright/test';
import { fixtureData } from '../fixtures/test-data.js';
import {
  adminPassword,
  adminUser,
  passwordField,
  searchField,
  summaryHeading,
  tabTo,
  usernameField,
} from './ui.js';

test('20. Keyboard only', { tag: '@release' }, async ({ page }) => {
  const { ama } = fixtureData().patients;
  await page.goto('login');

  await tabTo(page, usernameField(page));
  await page.keyboard.type(adminUser);
  await tabTo(page, passwordField(page));
  await page.keyboard.type(adminPassword);
  await page.keyboard.press('Enter');

  await tabTo(page, searchField(page));
  await page.keyboard.type('Testpatient');
  await page.keyboard.press('Enter');

  const result = page.getByRole('link', { name: ama.fullName, exact: true });
  await tabTo(page, result);
  await page.keyboard.press('Enter');

  await expect(summaryHeading(page, ama.fullName)).toBeVisible();
});
