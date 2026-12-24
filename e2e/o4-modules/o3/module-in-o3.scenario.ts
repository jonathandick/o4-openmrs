// specs/o4-modules.md, amendment 3, scenarios 43 to 46: a module's O3 version in standard O3.
// Moment 2 (the amendment's check plan: "A browser test in O3 against the Docker backend").
//
// Written on 24 Dec 2026 by a checks session from the amendment's text and the interfaces the spec
// already states. Nothing of the amendment was built, so there was no code to read.
//
// Each O3 version is made by the command (`npm run module:for-o3 -- <folder> --out <folder>`) from
// a copy of the made-up module outside the repo, and goes into the pinned standard O3 frontend
// through O3's own `openmrs assemble` (support/o3.ts). Nothing is compared with O3: the checks say
// what must be on the page. What they look for is in support/o3.ts, and is shown to pass and to go
// red on a hand-made O3 module in harness.scenario.ts beside this file.
import { expect, test } from '@playwright/test';
import {
  copyWithChangingAddress,
  moduleForO3,
  newOutFolder,
  onePackageFile,
  removeOutFolders,
  saidByRun,
} from '../support/amendment-3.js';
import { madeUp } from '../support/env.js';
import { marks } from '../support/marks.js';
import { copyOfMadeUp, removeCopies } from '../support/module.js';
import {
  expectChangingAddress,
  expectPageDraws,
  expectPieceDraws,
  expectSettingReaches,
  o3Base,
  putInO3,
  stopO3,
} from '../support/o3.js';
import { logIn } from '../support/site.js';
import { settingAsShipped, settingAsSiteSetsIt, settingName } from '../support/test-backend.js';

test.setTimeout(10 * 60_000);

test.afterAll(() => {
  stopO3();
  removeCopies();
  removeOutFolders();
});

/** Makes the module's O3 version with the command, and puts it into standard O3. */
async function inO3(folder: string, label: string, settings?: object): Promise<void> {
  const out = newOutFolder(label);
  const ran = await moduleForO3(folder, out);
  expect(ran.code, `the module's O3 version is made\n${saidByRun(ran)}`).toBe(0);
  await putInO3(onePackageFile(out, ran), settings);
}

test(
  "43. in O3, logged in, the made-up module's address shows its heading and the logged-in user's name, read from the backend",
  marks('43-page-draws', '@piece'),
  async ({ page }) => {
    await inO3(copyOfMadeUp('43-page-draws'), '43');
    await logIn(page, o3Base);
    await expectPageDraws(page);
  },
);

test(
  "44. in O3, the help menu holds the made-up module's entry, and choosing it opens the module's page",
  marks('44-piece-draws', '@piece'),
  async ({ page }) => {
    await inO3(copyOfMadeUp('44-piece-draws'), '44');
    await logIn(page, o3Base);
    await expectPieceDraws(page);
  },
);

test(
  "45. in O3, a page at an address with a changing part, using react-router's functions, shows that part; its link to another such address shows the other",
  marks('45-changing-address', '@piece'),
  async ({ page }) => {
    await inO3(copyWithChangingAddress('45-changing-address'), '45');
    await logIn(page, o3Base);
    await expectChangingAddress(page);
  },
);

test(
  "46. in O3, a value given in the site's settings file shows on the module's screen",
  marks('46-settings-reach', '@piece'),
  async ({ page }) => {
    expect(settingAsSiteSetsIt, "the site's value is not the module's own").not.toBe(
      settingAsShipped,
    );
    await inO3(copyOfMadeUp('46-settings-reach'), '46', {
      [madeUp.name]: { [settingName]: settingAsSiteSetsIt },
    });
    await logIn(page, o3Base);
    await expectSettingReaches(page, settingAsSiteSetsIt ?? '');
  },
);
