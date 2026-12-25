// The made-up pieces' own browser scenario, run by `npm run check:module` in O4. It opens what
// this copy's routes.json declares, so that a twin that fails in O3 is known to draw in O4.
// Synthetic data only.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';

test('every piece this copy declares draws in O4, with its data', async ({ page }) => {
  // This file's own place: the copy the command runs is read as a CommonJS or an ES module.
  const own = path.dirname(test.info().file);
  const routes = JSON.parse(readFileSync(path.join(own, '..', 'src', 'routes.json'), 'utf8'));
  const extensions = routes.extensions ?? [];

  const read = (name) =>
    expect(
      page.locator(`[data-made-up-read="${name}"]`).first(),
      `${name} shows the name it read`,
    ).toHaveAttribute('data-made-up-state', 'read', { timeout: 30_000 });

  await page.goto('home');
  await expect(page.getByRole('banner')).toBeVisible();

  for (const { name } of extensions.filter((one) => one.slot === 'app-menu-slot')) {
    await page.goto('home');
    await page.getByRole('button', { name: 'App Menu' }).click();
    await read(name);
  }

  const entries = extensions.filter((one) => one.slot === 'patient-chart-dashboard-slot');
  if (entries.length === 0) return;
  const found = await page.request.get(
    '/openmrs/ws/rest/v1/patient?q=Joshua%20Johnson&v=custom:(uuid)',
  );
  const { results } = await found.json();
  for (const entry of entries) {
    await page.goto(`patient/${results[0].uuid}/chart/${entry.meta.path}`);
    await read(entry.name);
    for (const { name } of extensions.filter((one) => one.slot === entry.meta.slot)) {
      await read(name);
    }
    for (const { name } of routes.workspaces2 ?? []) {
      await page.getByRole('button', { name: `Open ${name}`, exact: true }).click();
      await read(name);
    }
  }
});
