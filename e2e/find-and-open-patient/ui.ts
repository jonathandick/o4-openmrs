// Shared steps for the find-and-open-patient scenarios. Selectors are accessible ones only
// (role, label, text), as a user or screen reader would find things.
import { expect, type Locator, type Page } from '@playwright/test';
import type { CalendarDate } from '../fixtures/expected-age.js';
import { adminPassword, adminUser } from '../fixtures/openmrs-rest.js';

export { adminPassword, adminUser };

export const loginPath = 'login';
export const searchPath = './';
export const summaryPath = (patientUuid: string) => `patient/${patientUuid}`;

export function usernameField(page: Page): Locator {
  return page.getByLabel('Username', { exact: true });
}

export function passwordField(page: Page): Locator {
  return page.getByLabel('Password', { exact: true });
}

export function searchField(page: Page): Locator {
  return page.getByLabel('Search by name or ID', { exact: true });
}

export function logOutButton(page: Page): Locator {
  return page.getByRole('button', { name: 'Log out' });
}

export function summaryHeading(page: Page, fullName: string): Locator {
  return page.getByRole('heading', { level: 1, name: fullName });
}

/** Links that open a patient summary (the search result names). */
export function patientLinks(page: Page): Locator {
  return page.getByRole('link').and(page.locator('a[href*="/patient/"]'));
}

/** The search result (list item, or table row) holding a patient's name link. */
export function resultRow(page: Page, fullName: string): Locator {
  return page
    .getByRole('row')
    .or(page.getByRole('listitem'))
    .filter({ has: page.getByRole('link', { name: fullName, exact: true }) });
}

/** Text as a whole word or phrase, so "Male" does not match "Female" and "20 days" not "120 days". */
export function phrase(text: string): RegExp {
  const escaped = text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^\\w])${escaped}($|[^\\w])`);
}

/**
 * An age as a whole, so "14 mths" does not match "14 mths, 3 days" and "3 days" does not
 * match "10 wks, 3 days".
 */
export function ageText(age: string): RegExp {
  const escaped = age.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?<!,\\s*)(?<!\\w)${escaped}(?!\\w)(?!,\\s*\\d)`);
}

/** A visible element showing exactly this age (see ageText). */
export function visibleAge(page: Page | Locator, age: string): Locator {
  return page.getByText(ageText(age)).filter({ visible: true }).first();
}

/** A visible element whose text contains `text` as a whole phrase. */
export function visiblePhrase(page: Page | Locator, text: string): Locator {
  return page.getByText(phrase(text)).filter({ visible: true }).first();
}

export async function fillLogin(page: Page, username: string, password: string): Promise<void> {
  await page.goto(loginPath);
  await usernameField(page).fill(username);
  await passwordField(page).fill(password);
  await page.getByRole('button', { name: 'Log in' }).click();
}

/** Log in as the demo admin through the login screen and wait for patient search. */
export async function logIn(page: Page): Promise<void> {
  await fillLogin(page, adminUser, adminPassword);
  await expect(searchField(page)).toBeVisible();
}

export async function search(page: Page, text: string): Promise<void> {
  await searchField(page).fill(text);
  await page.getByRole('button', { name: 'Search', exact: true }).click();
}

/** Today's date as the browser sees it (its own time zone), not the test runner's. */
export async function browserToday(page: Page): Promise<CalendarDate> {
  return page.evaluate(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() };
  });
}

export async function browserTimeZone(page: Page): Promise<string> {
  return page.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone);
}

/** Press Tab until `target` has keyboard focus. Fails if it is not reached. */
export async function tabTo(page: Page, target: Locator, maxPresses = 60): Promise<void> {
  await expect(target).toBeVisible();
  for (let presses = 0; presses <= maxPresses; presses += 1) {
    if (await target.evaluate((el) => el === document.activeElement)) return;
    await page.keyboard.press('Tab');
  }
  throw new Error(`Not reached with ${String(maxPresses)} Tab presses: ${target.toString()}`);
}

/** Text of the page in reading (DOM) order, visible text only. */
export async function pageText(page: Page): Promise<string> {
  return page.locator('body').innerText();
}
