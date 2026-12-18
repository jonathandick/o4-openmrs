// specs/pipeline.md, scenario 7: the smoke test passes on today's full site, within the moment 1
// budget. Moment mark: quick. UNPROVED (e2e/smoke/smoke.ts).
import { test } from '@playwright/test';
import { readO3ConsoleErrors, runSmoke } from './smoke.js';

test(
  'scenario 7: the smoke test, steps 1 to 7, on the full site as built',
  { tag: '@quick' },
  async ({ page, baseURL }) => {
    await runSmoke(page, baseURL ?? '', readO3ConsoleErrors());
  },
);
