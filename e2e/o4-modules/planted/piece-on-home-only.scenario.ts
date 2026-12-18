// specs/o4-modules.md, planted fault 5 (as reworded on 17 Dec 2026): "The piece is registered on
// the home page only, so the entry is missing on a patient's chart." Scenario 3 must go red.
// Moment 2, as the check plan puts fault 5.
//
// Planted in a module of the checks' own (harness/fixtures/o4-modules-faults/piece-on-home-only),
// whose entry draws itself on the home page only: the foundation's registration is not read by
// these checks, so the fault is put where a module can put it (README, reading 6). The plant is
// shown to have taken: the entry is there, and opens the screen, on the home page. Then scenario
// 3's own check of the chart is run, unchanged, and must fail.
import path from 'node:path';
import { expect, test } from '@playwright/test';
import type { Server } from '../../site/support/commands.js';
import { isBuilt, outDir, runBuild, said, type ModuleBuild } from '../support/build.js';
import { faultsDir, madeUp, plantedPort } from '../support/env.js';
import { marks } from '../support/marks.js';
import { chartPath, expectEntryOpensScreen, logIn, serve, spa } from '../support/site.js';

const base = `http://localhost:${String(plantedPort)}${spa}`;
const faulty: ModuleBuild = {
  name: 'fault-5-piece-on-home-only',
  modules: {
    '@o4-fixtures/made-up-module-piece-on-home-only': path.join(faultsDir, 'piece-on-home-only'),
  },
};
let server: Server | undefined;

test.beforeAll(async () => {
  test.setTimeout(15 * 60_000);
  const ran = await runBuild(faulty);
  if (ran.code !== 0 || !isBuilt(outDir(faulty))) {
    throw new Error(`The faulty site did not build.\n${said(ran)}`);
  }
  server = await serve(faulty, plantedPort);
});

test.afterAll(async () => {
  await server?.stop();
});

test(
  "fault 5: a piece on the home page only turns scenario 3 red on a patient's chart",
  marks('fault-5', '@piece'),
  async ({ page }) => {
    await logIn(page, base);
    // The plant took: on the home page the entry is there and opens the screen.
    await expectEntryOpensScreen(page, 'the home page (the plant took)', madeUp.screen.path);
    // Scenario 3's check on a patient's chart must fail.
    await page.goto(new URL(await chartPath(), base).href);
    await expect(page.getByLabel(/patient banner/i).first(), 'the chart is shown').toBeVisible();
    let caught: unknown;
    try {
      await expectEntryOpensScreen(page, "a patient's chart", madeUp.screen.path);
    } catch (error) {
      caught = error;
    }
    expect(caught, "scenario 3's check went red on the chart").toBeInstanceOf(Error);
    expect(String(caught), 'and red for the missing entry').toContain(
      "a patient's chart: the help menu holds the module's entry",
    );
  },
);
