// specs/site-build-first-experiment.md, scenarios 3, 4, 5 and 9: the built site in a real
// browser, against the test backend, with synthetic patients only.
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { expect } from '@playwright/test';
import { createTestPatients } from '../../fixtures/global-setup.js';
import { lateModules, loginModule, referenceO3, site } from '../support/env.js';
import {
  loginLocationName,
  runFlow,
  runStep,
  stepNames,
  test,
  type FlowData,
  type Session,
  type StepName,
} from '../support/flow.js';
import {
  analyse,
  describeViolations,
  fileOwners,
  inlineImportMaps,
  type Analysis,
} from '../support/network.js';
import { readReport } from '../support/report.js';

let data: FlowData;

test.beforeAll(async () => {
  const created = await createTestPatients();
  data = { patient: created.patients.ama, locationName: await loginLocationName() };
});

async function analyseSession(session: Session): Promise<Analysis> {
  return analyse(
    session.log.seen,
    session.target,
    session.page.url(),
    await inlineImportMaps(session.page),
  );
}

test(
  '4. The flow works: log in, choose a location, find a patient, open the chart, open Nutrition',
  { tag: '@candidate' },
  async ({ open }) => {
    const session = await open(site);
    // Each step checks what the spec says must be on screen (support/flow.ts).
    await runFlow(session, data);
    expect(session.pageErrors, 'errors the app threw during the flow').toEqual([]);
  },
);

test(
  '3. Nothing joined in the browser: no import map, no routes registry, no file from outside the build',
  { tag: '@candidate' },
  async ({ open }) => {
    const session = await open(site);
    await runFlow(session, data);
    const result = await analyseSession(session);

    expect(
      result.violations,
      `Across scenario 4, ${site.label} must fetch only its own built files and the backend API:\n` +
        describeViolations(result.violations),
    ).toEqual([]);
    // The recorder did see the flow: built files and API calls went through it.
    expect(result.buildFiles.size).toBeGreaterThan(0);
    expect(result.apiCalls).toBeGreaterThan(0);

    if (site.kind === 'o4') {
      // "The one build" is what the build report lists. A file the report leaves out is not it.
      const listed = new Set(readReport(site.dist).files.map((file) => file.path));
      const unlisted = [...result.buildFiles.keys()].filter((file) => !listed.has(file));
      expect(unlisted, 'files the browser fetched that the build report does not list').toEqual([]);
    }
  },
);

test(
  '3. The check can see: the same check reports that the like-for-like O3 does fetch them',
  { tag: '@candidate' },
  async ({ open }) => {
    const session = await open(referenceO3);
    await runFlow(session, data);
    const kinds = new Set((await analyseSession(session)).violations.map((v) => v.kind));
    expect([...kinds], 'O3 fetches an import map').toContain('import-map');
    expect([...kinds], 'O3 fetches a routes registry').toContain('routes-registry');
  },
);

// Scenario 5. Differences between the app and the like-for-like O3 that have been looked at
// and accepted, each with its reason. Anything not listed here fails. Text entries name a
// line of visible text to leave out on both sides; screenshot entries name an area of the
// page to cover on both sides.
interface AcceptedDifference {
  step: StepName;
  /** A whole line of visible text to ignore on both sides. */
  textLine?: RegExp;
  /** An area of the 1280 x 800 page to cover on both sides. */
  area?: { x: number; y: number; width: number; height: number };
  reason: string;
}
const acceptedDifferences: AcceptedDifference[] = [];

/** Share of pixels that may differ between the two screenshots of one step. */
const maxDiffPixelRatio = 0.0001;

interface Captured {
  text: string[];
  screenshot: Buffer;
}

async function capture(session: Session, step: StepName): Promise<Captured> {
  const accepted = acceptedDifferences.filter((entry) => entry.step === step);
  const lines = (await session.page.locator('body').innerText())
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter((line) => line !== '')
    .filter((line) => !accepted.some((entry) => entry.textLine?.test(line) === true));

  const areas = accepted.flatMap((entry) => (entry.area === undefined ? [] : [entry.area]));
  await session.page.evaluate((boxes) => {
    for (const box of boxes) {
      const cover = document.createElement('div');
      cover.dataset['o4AcceptedDifference'] = '';
      cover.style.cssText = `position:fixed;z-index:2147483647;background:#f0f;left:${String(box.x)}px;top:${String(box.y)}px;width:${String(box.width)}px;height:${String(box.height)}px`;
      document.body.append(cover);
    }
  }, areas);
  const screenshot = await session.page.screenshot({ animations: 'disabled', caret: 'hide' });
  await session.page.evaluate(() => {
    for (const cover of document.querySelectorAll('[data-o4-accepted-difference]')) cover.remove();
  });
  return { text: lines, screenshot };
}

test(
  '5. Same as O3: at each step the visible text and the screenshot match the like-for-like O3',
  { tag: '@candidate' },
  async ({ open }, testInfo) => {
    const o3 = await open(referenceO3);
    const app = await open(site);

    // Both browsers take each step before either takes the next, so both see the backend in
    // the same state (for example the list of recently viewed patients).
    for (const step of stepNames) {
      await runStep(o3, step, data);
      await runStep(app, step, data);
      const expected = await capture(o3, step);
      const actual = await capture(app, step);

      expect
        .soft(actual.text, `visible text at step "${step}" (expected: O3)`)
        .toEqual(expected.text);

      // toMatchSnapshot compares with a file: the O3 screenshot from this same run.
      const name = `${step}.png`;
      const reference = testInfo.snapshotPath(name);
      mkdirSync(path.dirname(reference), { recursive: true });
      writeFileSync(reference, expected.screenshot);
      expect
        .soft(actual.screenshot, `screenshot at step "${step}" (expected: O3)`)
        .toMatchSnapshot(name, { maxDiffPixelRatio });
    }
  },
);

test(
  '9. Modules load only when needed: the login page fetches nothing of the chart, banner or nutrition modules',
  { tag: '@candidate' },
  async ({ open }) => {
    const ownerOf = fileOwners(site);
    const session = await open(site);

    // The login page: the username screen and the password screen.
    await runFlow(session, data, 'password');
    const atLogin = await analyseSession(session);
    const loginFiles = [...atLogin.buildFiles.keys()];

    const unknown = loginFiles.filter((file) => ownerOf(file) === undefined);
    expect(unknown, 'files fetched on the login page that the build report does not list').toEqual(
      [],
    );
    for (const module of lateModules) {
      expect(
        loginFiles.filter((file) => ownerOf(file) === module),
        `files of ${module} fetched on the login page`,
      ).toEqual([]);
    }
    // The ownership list is not empty talk: the login module's own files were fetched here.
    expect(
      loginFiles.filter((file) => ownerOf(file) === loginModule),
      `files of ${loginModule} fetched on the login page`,
    ).not.toEqual([]);

    // And the three modules do have files of their own, which arrive later, when the user
    // gets to the screens that need them. A report that hid a module's code in "shared" files
    // would have nothing to show here.
    for (const step of ['location', 'home', 'search', 'chart', 'nutrition'] as const) {
      await runStep(session, step, data);
    }
    const afterwards = await analyseSession(session);
    for (const module of lateModules) {
      const later = [...afterwards.buildFiles]
        .filter(([file]) => ownerOf(file) === module && file.endsWith('.js'))
        .map(([file, step]) => `${file} (${step})`);
      expect(later, `script files of ${module} fetched after the login page`).not.toEqual([]);
    }
  },
);
