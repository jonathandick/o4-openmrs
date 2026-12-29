// Four scenarios, for the checks of the part "the scenarios in O3" (e2e/o4-modules/command/
// scenarios-in-o3.scenario.ts, which knows them by these titles). All but the last pass in O4.
import { expect, test } from '@playwright/test';

test('the page draws its line', async ({ page }) => {
  await page.goto('made-up-draws-less');
  await expect(page.getByRole('heading', { name: 'Made-up page that draws less' })).toBeVisible();
  await expect(page.getByText('Made-up line of the page')).toBeVisible({ timeout: 5_000 });
});

test('the page draws its heading', async ({ page }) => {
  await page.goto('made-up-draws-less');
  await expect(page.getByRole('heading', { name: 'Made-up page that draws less' })).toBeVisible();
});

// The copy's package.json declares, with its reason, that this one cannot run in O3.
test('only O4 shows this', async ({ page }) => {
  await page.goto('made-up-draws-less');
  await expect(page.getByText('Made-up line of the page')).toBeVisible({ timeout: 5_000 });
});

test('passed over by the scenario itself', () => {
  test.skip(true, 'a made-up reason the scenario gives itself');
});
