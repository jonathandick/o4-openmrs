// A permanent check for a miss (docs/misses.md, 3 Dec 2026): every strip of tabs in the app was
// drawn empty, on the O4 build and on the like-for-like O3 alike, and the pipeline said green.
//
// Cause: npm installed react-is 19 beside React 18. Carbon's Tabs ask react-is whether each
// child is a React element, react-is 19 says no for React 18 elements, and Carbon then draws no
// tab. "Same as O3" could not see it, because both sides were built here with the same mistake.
// O3's own browser tests found it.
//
// So this check does not compare the two apps. It states what must be on screen, for each.
import { expect } from '@playwright/test';
import { createTestPatients } from '../../fixtures/global-setup.js';
import { referenceO3, site, type Target } from '../support/env.js';
import { loginLocationName, runFlow, test, type FlowData } from '../support/flow.js';

let data: FlowData;

test.beforeAll(async () => {
  const created = await createTestPatients();
  data = { patient: created.patients.ama, locationName: await loginLocationName() };
});

const targets: [string, Target][] = [
  ['the site', site],
  ['the like-for-like O3', referenceO3],
];

for (const [label, target] of targets) {
  test(
    `Tabs are drawn: the chart's Visits page shows its tabs on ${label}`,
    { tag: '@candidate' },
    async ({ open }) => {
      const session = await open(target);
      await runFlow(session, data, 'chart');
      session.log.step = 'visits';
      await session.page
        .getByRole('navigation', { name: 'Left navigation' })
        .getByRole('link', { name: 'Visits', exact: true })
        .click();
      await expect(session.page).toHaveURL(
        new RegExp(`/patient/${data.patient.uuid}/chart/Visits$`, 'i'),
      );

      const strip = session.page.getByRole('tablist', { name: 'Visit detail tabs' });
      await expect(strip, 'the strip of tabs on the Visits page').toBeVisible();
      await expect(
        strip.getByRole('tab', { name: 'Visits', exact: true }),
        'the "Visits" tab. If the strip is there and empty, check that the installed react-is ' +
          "matches React's major version",
      ).toBeVisible();
      expect(await strip.getByRole('tab').count(), 'tabs in the strip').toBeGreaterThanOrEqual(2);
    },
  );
}
