// The made-up module's own browser scenario (specs/o4-modules.md, "How a module's browser
// scenarios are written and run"). Run by `npm run check:module` against the full site built with
// the module and the Docker backend. It starts logged in as the backend's admin.
import { expect, test } from '@playwright/test';

test('the module screen says who is logged in', async ({ page }) => {
  await page.goto('made-up-module');
  await expect(page.locator('[data-made-up-module-screen]')).toBeVisible();
  await expect(page.locator('[data-made-up-module-user]')).toContainText('Logged in as:');
});
