// The checks' own O3 (support/o3.ts), shown to work, for scenarios 43 to 46 of amendment 3 of
// specs/o4-modules.md. Moment 2, with the Docker backend.
//
// Those scenarios are pending until the command that makes a module's O3 version is built, so
// until then nothing they say is ever seen to pass. This file runs the same functions they run
// (support/o3.ts) on a small O3 module written by hand (harness/fixtures/o4-modules-o3/hand-made:
// the made-up module's name, address and page marks, in the form O3's own build gives). It is not
// made by any conversion. It shows two things: a package that is right passes, and one with
// planted fault 18, 19 or 24's effect in it goes red, for that fault.
//
// The faults themselves are in the command, and are planted there after it is built (README,
// "For the planter of faults 18 to 24"). These are the same effects, put where they can be today.
import { expect, test, type Page } from '@playwright/test';
import { packHandMade, removeOutFolders, replaceOnce } from '../support/amendment-3.js';
import { madeUp } from '../support/env.js';
import { marks } from '../support/marks.js';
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

test.afterAll(() => {
  stopO3();
  removeOutFolders();
});

/** Runs one of the checks, which must fail, and gives what it said. */
async function redFrom(check: Promise<void>): Promise<string> {
  let caught: unknown;
  try {
    await check;
  } catch (error) {
    caught = error;
  }
  expect(caught, 'the check went red').toBeInstanceOf(Error);
  return String(caught);
}

/** The plant took nothing else: the module is loaded, and its piece still draws. */
async function expectEntryStill(page: Page): Promise<void> {
  await page.goto(new URL('home', o3Base).href);
  await page.getByRole('button', { name: 'Help menu', exact: true }).click();
  await expect(
    page.locator('[data-made-up-module-help-entry]'),
    'the module is in O3: its entry is in the help menu',
  ).toBeVisible();
}

test(
  "the checks' own O3: the checks of scenarios 43 to 46 pass on an O3 module written by hand",
  marks('o3-harness-passes', '@piece'),
  async ({ page }) => {
    expect(settingAsSiteSetsIt, "the site's value is not the module's own").not.toBe(
      settingAsShipped,
    );
    await putInO3(packHandMade('hand-made'), {
      [madeUp.name]: { [settingName]: settingAsSiteSetsIt },
    });
    await logIn(page, o3Base);
    await expectPageDraws(page);
    await expectPieceDraws(page);
    await expectChangingAddress(page);
    await expectSettingReaches(page, settingAsSiteSetsIt ?? '');
  },
);

test(
  "fault 18's effect: with the pages left out of its routes.json, scenario 43's check goes red",
  marks('o3-harness-18', '@piece'),
  async ({ page }) => {
    await putInO3(
      packHandMade('hand-made-18', (files) => {
        expect(files.routes.pages, 'there is a page to leave out').toHaveLength(1);
        files.routes.pages = [];
      }),
    );
    await logIn(page, o3Base);
    await expectEntryStill(page);
    expect(await redFrom(expectPageDraws(page))).toContain(
      "43: the module's address shows its heading",
    );
  },
);

test(
  "fault 19's effect: with no router supplied, scenario 45's check goes red and scenario 43's does not",
  marks('o3-harness-19', '@piece'),
  async ({ page }) => {
    await putInO3(
      packHandMade('hand-made-19', (files) => {
        files.script = replaceOnce(
          files.script,
          'const withRouter = true;',
          'const withRouter = false;',
        );
      }),
    );
    await logIn(page, o3Base);
    await expectPageDraws(page);
    expect(await redFrom(expectChangingAddress(page))).toContain(
      '45: the page shows the changing part of its address',
    );
  },
);

test(
  "a page that fails in O3: O3 shows its own error message in the page's place, and scenario 43's check goes red",
  marks('o3-harness-24', '@piece'),
  async ({ page }) => {
    await putInO3(
      packHandMade('hand-made-24', (files) => {
        files.script = replaceOnce(
          files.script,
          'const { madeUpSetting } = framework.useConfig();',
          "const { madeUpSetting } = framework.useConfig();\n      throw new Error('made to fail by the check: this page fails in O3');",
        );
      }),
    );
    await logIn(page, o3Base);
    await expectEntryStill(page);
    expect(await redFrom(expectPageDraws(page))).toContain(
      "43: the module's address shows its heading",
    );
    // What planted fault 24 is about: O3 has put its own message where the page would be.
    await expect(
      page.getByText(/an error has occurred/i).first(),
      "O3's own message is on the page",
    ).toBeVisible();
  },
);
