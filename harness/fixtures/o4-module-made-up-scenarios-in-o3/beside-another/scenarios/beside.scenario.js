// A scenario of the second of two modules in one O3 (`--with`): the first module is there too, and
// the settings the site reads hold both modules'.
import { expect, test } from '@playwright/test';

test('the first module is in the same O3', async ({ page }) => {
  await page.goto('made-up-module');
  await expect(page.locator('[data-made-up-module-screen]')).toBeVisible();
  const settings = await (await page.request.get('o4-module-site-settings.json')).json();
  expect(Object.keys(settings).sort()).toEqual([
    '@o4-fixtures/made-up-module',
    '@o4-fixtures/made-up-pieces',
  ]);
});
