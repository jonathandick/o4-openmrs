// specs/find-and-open-patient.md, acceptance scenarios 8 to 13 and 22 (find a patient).
import { expect, test } from '@playwright/test';
import { expectedAge, parseDate } from '../fixtures/expected-age.js';
import { fixtureData, openmrsId } from '../fixtures/test-data.js';
import {
  ageText,
  browserToday,
  logIn,
  patientLinks,
  phrase,
  resultRow,
  search,
  searchField,
  summaryHeading,
  summaryPath,
  visiblePhrase,
} from './ui.js';

test.beforeEach(async ({ page }) => {
  await logIn(page);
});

test('8. Too short', { tag: '@release' }, async ({ page }) => {
  // Any request to the backend about patients (REST /patient or FHIR Patient).
  const patientRequests: string[] = [];
  page.on('request', (request) => {
    if (/\/openmrs\/.*patient/i.test(request.url())) patientRequests.push(request.url());
  });

  await search(page, 'A');
  await expect(page.getByText('Type at least 2 characters.', { exact: true })).toBeVisible();
  await searchField(page).press('Enter');
  await expect(page.getByText('Type at least 2 characters.', { exact: true })).toBeVisible();
  await page.waitForLoadState('networkidle');
  expect(patientRequests, 'no patient search may be sent for "A"').toEqual([]);

  // Control: the same listener does see a real search, so the empty list above means something.
  await search(page, 'Testpatient');
  await expect(page.getByRole('link', { name: 'Ama Testpatient', exact: true })).toBeVisible();
  expect(patientRequests.length).toBeGreaterThan(0);
});

test('9. Search by name', { tag: '@release' }, async ({ page }) => {
  const { ama } = fixtureData().patients;
  await search(page, 'Testpatient');

  const row = resultRow(page, ama.fullName);
  await expect(row).toHaveCount(1);
  // innerText, not textContent: table cells have no spaces between them in textContent.
  const age = expectedAge(parseDate(ama.birthdate), await browserToday(page));
  expect(age).toMatch(/^\d+ yrs$/);
  await expect.poll(() => row.innerText()).toMatch(phrase('Female'));
  await expect.poll(() => row.innerText()).toMatch(ageText(age));
  await expect.poll(() => row.innerText()).toMatch(phrase(openmrsId(ama)));
});

test('10. Search by part of a name', { tag: '@release' }, async ({ page }) => {
  const { ama } = fixtureData().patients;
  await search(page, 'Testpat');

  await expect(page.getByRole('link', { name: ama.fullName, exact: true })).toBeVisible();
});

test('11. Search by identifier', { tag: '@release' }, async ({ page }) => {
  const { ama } = fixtureData().patients;
  await search(page, openmrsId(ama));

  await expect(page.getByRole('link', { name: ama.fullName, exact: true })).toBeVisible();
  await page.waitForLoadState('networkidle');
  await expect(patientLinks(page)).toHaveCount(1);
});

test('12. No results', { tag: '@release' }, async ({ page }) => {
  await search(page, 'Zzqxnotaname');

  await expect(
    page.getByText("No patients found for 'Zzqxnotaname'.", { exact: true }),
  ).toBeVisible();
  await expect(patientLinks(page)).toHaveCount(0);
});

test('13. Voided patient hidden', { tag: '@release' }, async ({ page }) => {
  const { voided } = fixtureData().patients;
  await search(page, voided.familyName);

  await expect(
    page.getByText(`No patients found for '${voided.familyName}'.`, { exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('link', { name: voided.fullName })).toHaveCount(0);

  // Section 4 of the spec: a voided patient's summary address shows "Patient not found."
  await page.goto(summaryPath(voided.uuid));
  await expect(visiblePhrase(page, 'Patient not found.')).toBeVisible();
  await expect(summaryHeading(page, voided.fullName)).toHaveCount(0);
});

test('22. Deceased patients are found', { tag: '@release' }, async ({ page }) => {
  const { esi } = fixtureData().patients;
  await search(page, 'Deceasedtest');

  const row = resultRow(page, esi.fullName);
  await expect(row).toHaveCount(1);
  await expect.poll(() => row.innerText()).toMatch(phrase('Deceased'));
});
