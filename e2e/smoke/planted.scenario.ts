// specs/pipeline.md, scenario 8: the smoke test catches its four. Each must-catch fault, planted
// in a running full site, turns the smoke test red in the step that names the fault. Moment
// mark: release (it also runs whenever the smoke test changes). UNPROVED (e2e/smoke/smoke.ts).
//
// The moment 1 builder serves each planted site and names its address here:
//   SMOKE_FAULT_HOME_NOT_FOUND_URL   a site whose home page says "Page not found" (miss of 4 Dec)
//   SMOKE_FAULT_EMPTY_TABS_URL       every strip of tabs empty (miss of 3 Dec)
//   SMOKE_FAULT_PAGE_FAILS_URL       a module whose page fails when opened
//   SMOKE_FAULT_O4_CONSOLE_URL       a console error that only O4 writes
// A fault whose address is not given is red: it was not planted, so nothing was proved.
import { expect, test } from '@playwright/test';
import { readO3ConsoleErrors, runSmoke, SmokeFailure } from './smoke.js';

const faults: [string, string, number][] = [
  ['a home page that says "Page not found"', 'SMOKE_FAULT_HOME_NOT_FOUND_URL', 2],
  ['every strip of tabs empty', 'SMOKE_FAULT_EMPTY_TABS_URL', 4],
  ['a module whose page fails when opened', 'SMOKE_FAULT_PAGE_FAILS_URL', 5],
  ['a console error that only O4 writes', 'SMOKE_FAULT_O4_CONSOLE_URL', 7],
];

for (const [fault, variable, step] of faults) {
  test(
    `scenario 8: ${fault} turns the smoke test red at step ${String(step)}`,
    { tag: '@release' },
    async ({ page }) => {
      const base = process.env[variable];
      expect(base, `${variable}: the planted site's address`).toBeTruthy();
      let failure: unknown;
      try {
        await runSmoke(page, base ?? '', readO3ConsoleErrors());
      } catch (e) {
        failure = e;
      }
      expect(failure, 'the smoke test went red').toBeInstanceOf(SmokeFailure);
      expect((failure as SmokeFailure).step, String(failure)).toBe(step);
    },
  );
}
