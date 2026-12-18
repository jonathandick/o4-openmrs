// The made-up module's browser scenarios for its test-backend/ folder (amendment 1 of
// specs/o4-modules.md, scenarios 18 and 19). Run by `npm run check:module` against the full site
// built with the module and the Docker backend, after the module's set-up script. Each starts
// logged in as the backend's admin.
import { expect, test } from '@playwright/test';

test('the module screen finds the made-up thing its set-up script adds', async ({ page }) => {
  await page.goto('made-up-module');
  await expect(page.locator('[data-made-up-module-screen]')).toBeVisible();
  await expect(page.locator('[data-made-up-module-thing]')).toHaveAttribute(
    'data-made-up-module-thing',
    'O4 made-up module: made-up encounter type',
  );
});

test('the module screen shows the setting its site settings file gives', async ({ page }) => {
  await page.goto('made-up-module');
  await expect(page.locator('[data-made-up-module-screen]')).toBeVisible();
  await expect(page.locator('[data-made-up-module-setting]')).toHaveAttribute(
    'data-made-up-module-setting',
    'the made-up setting as the site sets it',
  );
});
