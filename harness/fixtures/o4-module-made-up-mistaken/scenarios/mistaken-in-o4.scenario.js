// Put into copies of the made-up pieces by e2e/o4-modules/support/amendment-3-mistaken.ts: the
// places the module's own scenario (in-o4.scenario.js) does not look at, the top bar and the help
// menu, so that what is wrong in O3 is known to draw in O4. Synthetic data only.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';

test('every piece of the top bar and the help menu draws in O4, with its data', async ({
  page,
}) => {
  const own = path.dirname(test.info().file);
  const routes = JSON.parse(readFileSync(path.join(own, '..', 'src', 'routes.json'), 'utf8'));
  const inSlot = (slot) => (routes.extensions ?? []).filter((one) => one.slot === slot);
  const read = (name) =>
    expect(
      page.locator(`[data-made-up-read="${name}"]`).first(),
      `${name} shows the name it read`,
    ).toHaveAttribute('data-made-up-state', 'read', { timeout: 30_000 });

  await page.goto('home');
  await expect(page.getByRole('banner')).toBeVisible();
  for (const { name } of inSlot('top-nav-actions-slot')) await read(name);
  const help = inSlot('help-menu-slot');
  if (help.length === 0) return;
  await page.getByRole('button', { name: 'Help menu', exact: true }).click();
  for (const { name } of help) await read(name);
});
