// specs/o4-modules.md, scenarios 1, 3 and 4: the made-up module from outside, built into the full
// site, served against the Docker backend. Moment 2 (the check plan: "A browser test on the full
// site with the made-up module ... It says what must be true"). Why a browser: the screen, the
// piece in O3's help menu and the name read from the backend are only true of a running app.
//
// The made-up module is copied, unread, to a folder OUTSIDE the repo and named there, as a module
// checked out beside the foundation would be (scenario 1: "named by its folder").
import { expect, test } from '@playwright/test';
import type { Server } from '../../site/support/commands.js';
import { restGet } from '../../fixtures/openmrs-rest.js';
import { isBuilt, outDir, readReport, runBuild, said, type ModuleBuild } from '../support/build.js';
import { backendPackage, madeUp, sitePort } from '../support/env.js';
import { marks } from '../support/marks.js';
import { copyOfMadeUp, removeCopies } from '../support/module.js';
import {
  chartPath,
  expectEntryOpensScreen,
  helpButton,
  helpEntry,
  logIn,
  logOut,
  screen,
  serve,
  spa,
} from '../support/site.js';

const base = `http://localhost:${String(sitePort)}${spa}`;
let build: ModuleBuild | undefined;
let server: Server | undefined;

test.describe.configure({ mode: 'serial' });

test.beforeAll(async () => {
  test.setTimeout(15 * 60_000);
  const dir = copyOfMadeUp('site');
  build = { name: 'made-up-site', modules: { [madeUp.name]: dir } };
  const ran = await runBuild(build);
  if (ran.code !== 0 || !isBuilt(outDir(build))) {
    throw new Error(`The full site with the made-up module did not build.\n${said(ran)}`);
  }
  server = await serve(build, sitePort);
});

test.afterAll(async () => {
  await server?.stop();
  removeCopies();
});

test.describe('1. It builds in by being named', () => {
  test(
    '1. the build report lists the module, its contract number and its screen',
    marks('1-report', '@piece'),
    () => {
      if (build === undefined) throw new Error('not built');
      const report = readReport(outDir(build));
      const entry = (report.o4Modules ?? []).find((m) => m.name === madeUp.name);
      expect(entry, `o4Modules lists ${madeUp.name}`).toBeDefined();
      expect(entry?.contract, 'its contract number').toBe(madeUp.contract);
      expect(entry?.screens, 'its screen').toEqual([madeUp.screen]);
      expect(entry?.pieces, 'its piece').toEqual([
        { name: madeUp.piece.name, slots: [madeUp.piece.slot], component: madeUp.piece.component },
      ]);
      const packages = Object.keys(report.packages ?? {});
      expect(packages, 'packages lists the module').toContain(madeUp.name);
      expect(packages, `packages lists ${backendPackage}`).toContain(backendPackage);
    },
  );

  test(
    "1. after login, the module's screen is at its address, with the top bar and left menu around it",
    marks('1-screen', '@piece'),
    async ({ page }) => {
      await logIn(page, base);
      await page.goto(new URL(madeUp.screen.path, base).href);
      await expect(page).toHaveURL(new RegExp(`${spa}${madeUp.screen.path}$`));
      await expect(screen(page), "the module's screen").toBeVisible();
      await expect(
        screen(page).getByRole('heading', { name: 'Made-up module' }),
        'its heading',
      ).toBeVisible();
      await expect(page.getByRole('banner'), 'the top bar').toBeVisible();
      await expect(helpButton(page), "the top bar's help menu").toBeVisible();
      await expect(
        page.getByRole('navigation', { name: 'Left navigation' }),
        'the left menu',
      ).toBeVisible();
      await expect(page.getByText(/page not found/i), 'no "Page not found"').toHaveCount(0);
    },
  );
});

test.describe('3. Its piece is on every page', () => {
  test(
    "3. logged in, on the home page, the help menu holds the module's entry, which opens its screen",
    marks('3-home', '@piece'),
    async ({ page }) => {
      await logIn(page, base);
      await expectEntryOpensScreen(page, 'the home page', madeUp.screen.path);
    },
  );

  test(
    "3. logged in, on a patient's chart, the help menu holds the module's entry, which opens its screen",
    marks('3-chart', '@piece'),
    async ({ page }) => {
      await logIn(page, base);
      await page.goto(new URL(await chartPath(), base).href);
      await expect(page.getByLabel(/patient banner/i).first(), 'the chart is shown').toBeVisible();
      await expectEntryOpensScreen(page, "a patient's chart", madeUp.screen.path);
    },
  );

  test('3. logged out, it is not there', marks('3-logged-out', '@piece'), async ({ page }) => {
    await logIn(page, base);
    await logOut(page, base);
    for (const address of ['login', 'home', madeUp.screen.path]) {
      await page.goto(new URL(address, base).href);
      await expect(
        page.getByLabel('Username', { exact: true }),
        `${address}: the login page`,
      ).toBeVisible();
      // Let anything that would draw the piece draw it before looking.
      await page.waitForLoadState('networkidle');
      await expect(helpEntry(page), `${address}, logged out: no entry`).toHaveCount(0);
      await expect(helpButton(page), `${address}, logged out: no help menu to open`).toHaveCount(0);
    }
  });
});

test.describe('4. Its data folder reaches the backend', () => {
  test(
    "4. the module's screen shows the logged-in user's name, as the backend gives it",
    marks('4-name', '@piece'),
    async ({ page }) => {
      const session = await restGet<{ user?: { person?: { display?: string } } }>('/session');
      const name = session.user?.person?.display;
      expect(name, "the backend's name for the logged-in user").toBeTruthy();
      await logIn(page, base);
      await page.goto(new URL(madeUp.screen.path, base).href);
      const shown = page.locator('[data-made-up-module-user]');
      await expect(shown, 'the name is shown').toHaveAttribute(
        'data-made-up-module-user',
        name ?? '',
      );
      await expect(shown).toContainText(`Logged in as: ${name ?? ''}`);
      await expect(page.locator('[data-made-up-module-user-state]')).toHaveCount(0);
    },
  );

  test(
    "4. the name is read from the backend: with the backend's answer refused, the screen says the read failed",
    marks('4-from-the-backend', '@piece'),
    async ({ page }) => {
      await logIn(page, base);
      // O3 has read the session by now. From here on the backend's session answer is refused,
      // so a screen that took the name from what O3 already holds would still show it.
      let refused = 0;
      await page.route('**/ws/rest/v1/session**', (route) => {
        refused += 1;
        return route.abort();
      });
      // A move inside the app (not a page load), so O3 itself is not started again.
      await helpButton(page).click();
      await helpEntry(page).click();
      await expect(page).toHaveURL(new RegExp(`${spa}${madeUp.screen.path}$`));
      await expect(screen(page)).toBeVisible();
      await expect(
        page.locator('[data-made-up-module-user-state]'),
        'the screen says the read failed',
      ).toHaveAttribute('data-made-up-module-user-state', 'failed');
      await expect(page.locator('[data-made-up-module-user]'), 'no name is shown').toHaveCount(0);
      expect(refused, 'the screen asked the backend').toBeGreaterThan(0);
    },
  );
});
