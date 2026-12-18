// specs/local-view.md, scenarios 4 (second half), 5 and 6: an uncommitted change is
// reported, a changed text shows after `up`, and an unchanged copy is not rebuilt.
// Files are changed in the fresh clone only, never in the working copy.
import { expect, test, type Browser } from '@playwright/test';
import {
  contractScript,
  fixture,
  giveUpSeconds,
  o4Origin,
  siteModulesFile,
  unchangedUpLimitSeconds,
  versionAddress,
} from './support/env.js';
import { logIn, openBrowser } from './support/browser.js';
import { addFixtureToSite, changeFixtureText, cloneStatus, undoChanges } from './support/clone.js';
import { runningContainers } from './support/docker.js';
import { get } from './support/http.js';
import { containerOnPort } from './support/ports.js';
import { patientState, saveSyntheticPatient } from './support/rest.js';
import { describeRun, requireReady, runLocal } from './support/run.js';
import { note, readState, setNote } from './support/state.js';
import { changeStatements, givesCommit, uncommittedProblem } from './support/version.js';

async function upAgain(why: string): Promise<void> {
  const up = await runLocal('up', { timeoutSeconds: giveUpSeconds.rebuildUp });
  expect(up.code, `up ${why} must end with exit code 0.\n${describeRun(up)}`).toBe(0);
}

/** Log in at the O4 address and look for a button with this text in the top bar. */
async function topBarShows(browser: Browser, text: string): Promise<boolean> {
  const visit = await openBrowser(browser, o4Origin);
  try {
    await logIn(visit);
    const button = visit.page.getByRole('button', { name: text, exact: true });
    return await button
      .waitFor({ state: 'visible', timeout: 30_000 })
      .then(() => true)
      .catch(() => false);
  } finally {
    await visit.context.close();
  }
}

test(
  '4. You can tell which O4 you are looking at (second half): with an uncommitted change to a file of the site, the o4-version address and `status` both say so after the next up',
  { tag: '@release' },
  async () => {
    requireReady();
    const cleanVersion = note('cleanVersion', 'scenario 4 (first half)');
    const cleanStatus = note('cleanStatus', 'scenario 4 (first half)');
    const { head } = readState();

    // The uncommitted change: the site's module list gains the fixture module.
    addFixtureToSite();
    await upAgain(`after an uncommitted change to ${siteModulesFile}`);
    setNote('fixtureBuilt', 'yes');

    const version = await get(versionAddress);
    expect(version.status, `${versionAddress} answers`).toBe(200);
    expect(
      givesCommit(version.body, head),
      `${versionAddress} still gives the commit (${head})`,
    ).toBe(true);
    const versionProblem = uncommittedProblem(cleanVersion, version.body);
    expect(
      versionProblem,
      `${versionAddress}, for a build with an uncommitted change: ${versionProblem ?? ''}\n` +
        `Without the change it said:\n${cleanVersion.slice(0, 600)}\nWith the change it said:\n${version.body.slice(0, 600)}`,
    ).toBeNull();
    setNote('changedVersion', version.body);

    const status = await runLocal('status', { timeoutSeconds: giveUpSeconds.status });
    expect(status.code, describeRun(status)).toBe(0);
    const statusProblem = uncommittedProblem(cleanStatus, status.output);
    expect(
      statusProblem,
      `\`${contractScript} status\`, for a build with an uncommitted change: ${statusProblem ?? ''}\n` +
        `Without the change it said:\n${cleanStatus}\nWith the change it said:\n${status.output}`,
    ).toBeNull();
  },
);

test(
  '5. A change shows after `up`: a text of a fixture module is changed, and the new text is on screen at the O4 address; a patient saved before is still there',
  { tag: '@release' },
  async ({ browser }) => {
    requireReady();
    // The full site has no fixture module of its own, so the check adds one (the same
    // uncommitted change as in scenario 4) and builds it, if scenario 4 did not get that far.
    if (readState().notes['fixtureBuilt'] === undefined) {
      addFixtureToSite();
      await upAgain('with the fixture module added to the site');
      setNote('fixtureBuilt', 'yes');
    }
    expect(
      await topBarShows(browser, fixture.text),
      `Before the change: after logging in at ${o4Origin}, the top bar shows the fixture module's button "${fixture.text}". ` +
        `(The fixture was added to ${siteModulesFile} as "${fixture.pathFromSite}" and up was run.)`,
    ).toBe(true);

    const patient = await saveSyntheticPatient('beforechange');
    const versionBefore = (await get(versionAddress)).body;

    changeFixtureText();
    await upAgain(`after changing a text in ${fixture.textFile}`);

    expect(
      await topBarShows(browser, fixture.changedText),
      `After the change and up: the top bar at ${o4Origin} shows "${fixture.changedText}".`,
    ).toBe(true);
    expect(await patientState(patient.uuid), `${patient.fullName}, saved before the change`).toBe(
      'there',
    );
    // "It gives ... the time of the build": a new build cannot give the same answer as the last.
    const versionAfter = (await get(versionAddress)).body;
    expect(versionAfter, `${versionAddress} after a new build, compared with before it`).not.toBe(
      versionBefore,
    );
  },
);

test(
  '4 and 5, undone: with the changes taken back and `up` run, the o4-version address stops reporting an uncommitted change',
  { tag: '@release' },
  async () => {
    requireReady();
    const cleanVersion = note('cleanVersion', 'scenario 4 (first half)');
    undoChanges();
    expect(cloneStatus(), 'uncommitted changes left in the fresh clone').toBe('');
    await upAgain('after taking the changes back');
    setNote('cleanBuilt', 'yes');
    const version = await get(versionAddress);
    expect(
      changeStatements(version.body),
      `what ${versionAddress} says about uncommitted changes, for a build without any. It said:\n${version.body.slice(0, 600)}`,
    ).toEqual(changeStatements(cleanVersion));
  },
);

test(
  `6. Nothing changed, nothing rebuilt: a second up with no change ends within ${String(unchangedUpLimitSeconds)} seconds and builds nothing`,
  { tag: '@release' },
  async () => {
    requireReady();
    // Make sure the running O4 was built from exactly what the clone holds now.
    undoChanges();
    if (readState().notes['cleanBuilt'] === undefined) {
      await upAgain('to settle on an unchanged copy');
      setNote('cleanBuilt', 'yes');
    }
    const versionBefore = (await get(versionAddress)).body;
    const o4Before = containerOnPort(await runningContainers(), 8040);

    const up = await runLocal('up', { timeoutSeconds: giveUpSeconds.quickUp });
    expect(up.code, describeRun(up)).toBe(0);
    expect(
      up.seconds,
      `up with nothing changed took ${up.seconds.toFixed(1)} s; the limit is ${String(unchangedUpLimitSeconds)} s.`,
    ).toBeLessThanOrEqual(unchangedUpLimitSeconds);

    // "Builds nothing": the running O4 is the same build as before. Its version answer (which
    // carries the time of the build) is unchanged, and so is the image it runs from.
    const versionAfter = (await get(versionAddress)).body;
    expect(
      versionAfter,
      `${versionAddress} after an up with nothing changed: a different answer means a new build`,
    ).toBe(versionBefore);
    const o4After = containerOnPort(await runningContainers(), 8040);
    expect(o4After?.imageId, 'the image the container on port 8040 runs from').toBe(
      o4Before?.imageId,
    );
  },
);
