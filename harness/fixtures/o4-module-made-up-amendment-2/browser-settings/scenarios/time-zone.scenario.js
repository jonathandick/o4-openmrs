// A browser scenario of the made-up module that passes only in the time zone its own browser
// settings give (amendment 2 of specs/o4-modules.md, scenario 26). It reaches the site by the
// address the command gives in O4_MODULE_SITE_URL (rule 18), not by a name of its own, and needs
// no login.
/* global process */
import { expect, test } from '@playwright/test';

test('the module scenario runs in the time zone its own browser settings give', async ({
  page,
}) => {
  const site = process.env.O4_MODULE_SITE_URL ?? '';
  expect(site, 'O4_MODULE_SITE_URL is the site, ending /openmrs/spa/').toMatch(
    /^https?:\/\/.+\/openmrs\/spa\/$/,
  );
  const answer = await page.goto(`${site}login`);
  expect(answer?.ok(), `the site answers at ${site}login`).toBe(true);
  const zone = await page.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone);
  expect(zone, 'the time zone of the browser settings file').toBe('Pacific/Chatham');
  const offset = await page.evaluate(() =>
    new Date(Date.UTC(2026, 0, 15, 12, 0, 0)).getTimezoneOffset(),
  );
  expect(offset, 'Chatham Island in January: UTC+13:45').toBe(-825);
});
