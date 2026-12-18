// specs/find-and-open-patient.md, acceptance scenarios 14 to 18 and 23 (the patient summary).
//
// Scenarios 14 to 16 and 23 carry the @timezone tag. Scenario 19 runs them again in the
// Playwright projects for Pacific/Kiritimati (UTC+14) and Pacific/Pago_Pago (UTC-11); see
// playwright.config.ts. Expected ages are always worked out from the browser's own local
// date, with the scenarios' own helper (fixtures/expected-age.ts), never the app's code.
import { expect, test } from '@playwright/test';
import { expectedAge, formatDate, parseDate, type CalendarDate } from '../fixtures/expected-age.js';
import { fixtureData, openmrsId } from '../fixtures/test-data.js';
import {
  browserTimeZone,
  browserToday,
  logIn,
  logOutButton,
  pageText,
  search,
  searchField,
  summaryHeading,
  summaryPath,
  visibleAge,
  visiblePhrase,
} from './ui.js';

const timezone = { tag: ['@timezone', '@release'] };

/** True when `today` is the date the fixtures were created on (runner's time zone). */
function isCreationDay(today: CalendarDate): boolean {
  return formatDate(today) === fixtureData().createdOn;
}

test.beforeEach(async ({ page, timezoneId }) => {
  // Guard for scenario 19: the browser really is in the zone the project asks for.
  if (timezoneId !== undefined) expect(await browserTimeZone(page)).toBe(timezoneId);
  await logIn(page);
});

test('14. Open summary', timezone, async ({ page }) => {
  const { ama } = fixtureData().patients;
  const { adminDisplayName } = fixtureData();
  await search(page, 'Testpatient');
  await page.getByRole('link', { name: ama.fullName, exact: true }).click();

  await expect(summaryHeading(page, ama.fullName)).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`/patient/${ama.uuid}$`));
  await expect(visiblePhrase(page, 'Female')).toBeVisible();
  await expect(visiblePhrase(page, '14 Mar 1987')).toBeVisible();
  const age = expectedAge(parseDate(ama.birthdate), await browserToday(page));
  expect(age).toMatch(/^\d+ yrs$/);
  await expect(visibleAge(page, age)).toBeVisible();
  await expect(page.getByText('(estimated)')).toHaveCount(0);

  // Both identifiers as "<type>: <identifier>", the preferred OpenMRS ID first.
  const [first, second] = ama.identifiers;
  if (first === undefined || second === undefined) throw new Error('Ama needs two identifiers');
  expect(first.typeName).toBe('OpenMRS ID');
  const firstText = `${first.typeName}: ${first.identifier}`;
  const secondText = `${second.typeName}: ${second.identifier}`;
  await expect(visiblePhrase(page, firstText)).toBeVisible();
  await expect(visiblePhrase(page, secondText)).toBeVisible();
  const text = await pageText(page);
  expect(text.indexOf(firstText)).toBeLessThan(text.indexOf(secondText));

  // Every screen after login shows the user's name and a Log out button.
  await expect(visiblePhrase(page, adminDisplayName)).toBeVisible();
  await expect(logOutButton(page)).toBeVisible();
});

test('15. Baby age', timezone, async ({ page, timezoneId }) => {
  const { kofi } = fixtureData().patients;
  await page.goto(summaryPath(kofi.uuid));

  await expect(summaryHeading(page, kofi.fullName)).toBeVisible();
  const today = await browserToday(page);
  const age = expectedAge(parseDate(kofi.birthdate), today);
  // In the runner's own zone, on the day the patients were made, this is the spec's text.
  if (timezoneId === undefined && isCreationDay(today)) expect(age).toBe('20 days');
  await expect(visibleAge(page, age)).toBeVisible();
  await expect(visiblePhrase(page, 'Male')).toBeVisible();
});

test('16. Toddler age, estimated', timezone, async ({ page, timezoneId }) => {
  const { yaw } = fixtureData().patients;
  await page.goto(summaryPath(yaw.uuid));

  await expect(summaryHeading(page, yaw.fullName)).toBeVisible();
  const today = await browserToday(page);
  const age = expectedAge(parseDate(yaw.birthdate), today);
  if (timezoneId === undefined && isCreationDay(today)) expect(age).toBe('14 mths');
  await expect(visibleAge(page, age)).toBeVisible();
  await expect(visiblePhrase(page, '(estimated)')).toBeVisible();
});

test('17. Deceased', { tag: '@release' }, async ({ page }) => {
  const { esi } = fixtureData().patients;
  await page.goto(summaryPath(esi.uuid));

  await expect(summaryHeading(page, esi.fullName)).toBeVisible();
  await expect(visiblePhrase(page, 'Deceased')).toBeVisible();
  await expect(visiblePhrase(page, '1 Jun 2020')).toBeVisible();
  await expect(visibleAge(page, '80 yrs')).toBeVisible();
  await expect(visiblePhrase(page, '1 Jan 1940')).toBeVisible();
  await expect(visiblePhrase(page, 'Female')).toBeVisible();
});

test('18. Unknown patient', { tag: '@release' }, async ({ page }) => {
  // A well-formed patient ID that no patient has.
  await page.goto(summaryPath('00000000-0000-4000-8000-0000000004e2'));

  await expect(visiblePhrase(page, 'Patient not found.')).toBeVisible();
  const back = page.getByRole('link', { name: /search/i }).first();
  await expect(back).toBeVisible();
  await back.click();
  await expect(searchField(page)).toBeVisible();
  await expect(page.getByText(openmrsId(fixtureData().patients.ama))).toHaveCount(0);
});

test('23. Infant age', timezone, async ({ page, timezoneId }) => {
  const { afua } = fixtureData().patients;
  await page.goto(summaryPath(afua.uuid));

  await expect(summaryHeading(page, afua.fullName)).toBeVisible();
  const today = await browserToday(page);
  const age = expectedAge(parseDate(afua.birthdate), today);
  if (timezoneId === undefined && isCreationDay(today)) expect(age).toBe('10 wks, 3 days');
  await expect(visibleAge(page, age)).toBeVisible();
  await expect(visiblePhrase(page, 'Female')).toBeVisible();
});
