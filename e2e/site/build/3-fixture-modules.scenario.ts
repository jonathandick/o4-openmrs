// specs/site-build-first-experiment.md, scenario 6 (a module that does not fit fails the
// build) and scenario 8 (adding a module leaves the others alone). Both build the reference
// site with one more module, taken from a local folder in harness/fixtures/.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { adminPassword, adminUser } from '../../fixtures/openmrs-rest.js';
import { assemble, fingerprintTree, startServer, tail, type Ran } from '../support/commands.js';
import {
  assembleCli,
  cleanFixture,
  modulesFile,
  readModuleList,
  removedApiFixture,
  repoRoot,
  siteDir,
  variantsDir,
} from '../support/env.js';
import { loginLocationName, openSession } from '../support/flow.js';
import { analyse, describeViolations, inlineImportMaps } from '../support/network.js';
import { readReport, reportName, type BuildReport } from '../support/report.js';

const referenceDist = path.join(siteDir, 'dist');
const withFixtureOut = path.join(variantsDir, 'with-clean-fixture');
const removedApiOut = path.join(variantsDir, 'with-removed-api-fixture');
const fixturePort = 4319;

/** Builds the reference site plus one module from a local folder, into `out`. */
function buildWith(fixture: { name: string; dir: string }, out: string): Promise<Ran> {
  expect(existsSync(assembleCli), `${assembleCli} exists`).toBe(true);
  expect(
    existsSync(path.join(referenceDist, 'index.html')),
    'the reference site is built (1-install-and-build.scenario.ts runs first)',
  ).toBe(true);
  mkdirSync(variantsDir, { recursive: true });
  rmSync(out, { recursive: true, force: true });
  // The site's own module list file, with one more entry: the fixture's folder.
  const list = JSON.parse(readFileSync(modulesFile, 'utf8')) as { modules: Record<string, string> };
  list.modules = { ...list.modules, [fixture.name]: fixture.dir };
  const listFile = `${out}.modules.json`;
  writeFileSync(listFile, JSON.stringify(list, null, 2));
  return assemble(
    ['build', '--site', path.relative(repoRoot, siteDir), '--modules', listFile, '--out', out],
    { timeoutMs: 10 * 60_000 },
  );
}

// Built once and used by several tests below.
let withFixture: Promise<Ran> | undefined;
function buildWithCleanFixture(): Promise<Ran> {
  withFixture ??= buildWith(cleanFixture, withFixtureOut);
  return withFixture;
}

test(
  'Fixtures: the two fixture modules differ only in their name and the launchWorkspace lines',
  { tag: '@candidate' },
  () => {
    const clean = fingerprintTree(cleanFixture.dir);
    const planted = fingerprintTree(removedApiFixture.dir);
    expect([...planted.keys()].sort()).toEqual([...clean.keys()].sort());
    const call = /^.*launchWorkspace\(.*\n|^import \{ launchWorkspace \}.*\n/gm;
    for (const file of clean.keys()) {
      const cleanText = readFileSync(path.join(cleanFixture.dir, file), 'utf8');
      const plantedText = readFileSync(path.join(removedApiFixture.dir, file), 'utf8')
        .replaceAll(removedApiFixture.name, cleanFixture.name)
        .replaceAll('o4-fixtures-esm-removed-api-app', 'o4-fixtures-esm-clean-app')
        .replace(call, '');
      expect(plantedText, `${file} with the name put back and the call removed`).toBe(cleanText);
    }
    // The planted fault is there, and the clean module only mentions the name without using it.
    const component = 'src/fixture-note.extension.js';
    expect(readFileSync(path.join(removedApiFixture.dir, component), 'utf8')).toMatch(call);
    const cleanComponent = readFileSync(path.join(cleanFixture.dir, component), 'utf8');
    expect(cleanComponent).not.toMatch(call);
    expect(
      cleanComponent,
      'the clean module mentions the name in a comment and a string',
    ).toContain('launchWorkspace');
  },
);

test(
  '6 and 8. The site builds cleanly with the clean fixture module added',
  { tag: '@candidate' },
  async () => {
    const build = await buildWithCleanFixture();
    expect(
      build.code,
      `the build with ${cleanFixture.name} added failed:\n${tail(build.output)}`,
    ).toBe(0);
    const report = readReport(withFixtureOut);
    expect(Object.keys(report.modules).sort(), 'modules the report says were built').toEqual(
      [...Object.keys(readModuleList()), cleanFixture.name].sort(),
    );
  },
);

test('8. Adding a module leaves the others alone', { tag: '@candidate' }, async () => {
  expect((await buildWithCleanFixture()).code, 'the build with the fixture added').toBe(0);
  const before = fingerprintTree(referenceDist);
  const after = fingerprintTree(withFixtureOut);
  const beforeHtml = readFileSync(path.join(referenceDist, 'index.html'), 'utf8');
  const afterHtml = readFileSync(path.join(withFixtureOut, 'index.html'), 'utf8');
  const report = readReport(withFixtureOut);
  const owner = new Map(report.files.map((file) => [file.path, file.module]));

  // "Every .js and .css file from the first build is byte-identical in the second, except
  // the one entry file and index.html."
  const code = (file: string) => file.endsWith('.js') || file.endsWith('.css');
  const changed = [...before.keys()]
    .filter(code)
    .filter((file) => after.get(file)?.sha256 !== before.get(file)?.sha256);
  expect(
    changed.length,
    `.js and .css files that changed or went: ${changed.join(', ')}`,
  ).toBeLessThanOrEqual(1);
  // The one that may change is the entry file: a script, loaded by index.html itself.
  for (const file of changed) {
    expect(file.endsWith('.js'), `${file} is a script`).toBe(true);
    expect(beforeHtml, `index.html of the first build loads ${file}`).toContain(
      path.basename(file),
    );
  }

  // "The only new files belong to the fixture." A renamed entry file (and its source map)
  // is the same exception as above, not a new module file.
  const added = [...after.keys()].filter((file) => !before.has(file));
  const newEntry = added.filter(
    (file) =>
      file.endsWith('.js') && owner.get(file) === null && afterHtml.includes(path.basename(file)),
  );
  expect(
    newEntry.length,
    'new shared scripts loaded by index.html (the entry file)',
  ).toBeLessThanOrEqual(changed.length);
  const allowed = new Set([...newEntry, ...newEntry.map((file) => `${file}.map`)]);
  const fixtureFiles = added.filter((file) => owner.get(file) === cleanFixture.name);
  const others = added.filter((file) => !allowed.has(file) && !fixtureFiles.includes(file));
  expect(others, 'new files that do not belong to the fixture').toEqual([]);
  // The fixture was really built: it has script files of its own, and its text is in them.
  const fixtureScripts = fixtureFiles.filter((file) => file.endsWith('.js'));
  expect(fixtureScripts, `new script files assigned to ${cleanFixture.name}`).not.toEqual([]);
  const holdsText = fixtureScripts.filter((file) =>
    readFileSync(path.join(withFixtureOut, file), 'utf8').includes(cleanFixture.buttonText),
  );
  expect(holdsText, `fixture files that contain "${cleanFixture.buttonText}"`).not.toEqual([]);
  // And no file of another module was reassigned to make that true.
  const first = readReport(referenceDist);
  const reassigned = first.files
    .filter(
      (file) => file.path !== reportName && after.has(file.path) && !changed.includes(file.path),
    )
    .filter((file) => owner.get(file.path) !== file.module)
    .map((file) => file.path);
  expect(reassigned, 'unchanged files whose module differs between the two reports').toEqual([]);
});

test(
  '8. The added module is really in the app: its extension shows in the top bar',
  { tag: '@candidate' },
  async ({ browser }) => {
    expect((await buildWithCleanFixture()).code, 'the build with the fixture added').toBe(0);
    const baseUrl = `http://localhost:${String(fixturePort)}/openmrs/spa/`;
    const target = {
      kind: 'o4',
      label: 'the site with the fixture added',
      baseUrl,
      dist: withFixtureOut,
    } as const;
    const server = await startServer(
      process.execPath,
      [
        path.relative(repoRoot, assembleCli),
        'serve',
        '--dir',
        withFixtureOut,
        '--port',
        String(fixturePort),
      ],
      baseUrl,
    );
    const session = await openSession(browser, target);
    try {
      const { page, log } = session;
      const locationName = await loginLocationName();
      await page.goto('login');
      await page.getByLabel('Username', { exact: true }).fill(adminUser);
      await page.getByRole('button', { name: 'Continue', exact: true }).click();
      await page.getByLabel('Password', { exact: true }).fill(adminPassword);
      await page.getByRole('button', { name: 'Log in', exact: true }).click();
      await page.getByText(locationName, { exact: true }).click();
      await page.getByRole('button', { name: 'Confirm', exact: true }).click();
      await expect(page).toHaveURL(/\/openmrs\/spa\/home$/);

      // The fixture's one extension: a button in the top bar.
      const button = page
        .getByRole('banner')
        .getByRole('button', { name: cleanFixture.buttonText });
      await expect(button).toBeVisible();
      await log.settle(page);

      // It got there from the fixture's own built files, served from this build, with
      // nothing joined in the browser.
      const result = analyse(log.seen, target, page.url(), await inlineImportMaps(page));
      expect(result.violations, describeViolations(result.violations)).toEqual([]);
      const report: BuildReport = readReport(withFixtureOut);
      const fixtureFiles = new Set(
        report.files.filter((file) => file.module === cleanFixture.name).map((file) => file.path),
      );
      const fetched = [...result.buildFiles.keys()].filter((file) => fixtureFiles.has(file));
      expect(fetched, `files of ${cleanFixture.name} the browser fetched`).not.toEqual([]);
      expect(session.pageErrors, 'errors the app threw').toEqual([]);
    } finally {
      await session.context.close();
      await server.stop();
    }
  },
);

test(
  '6. A module that does not fit fails the build, naming the module and launchWorkspace',
  { tag: '@candidate' },
  async () => {
    // The same module without the call builds: so a failure here is about the call.
    expect((await buildWithCleanFixture()).code, 'the build with the clean fixture').toBe(0);

    const build = await buildWith(removedApiFixture, removedApiOut);
    expect(build.timedOut, 'the build finished').toBe(false);
    expect(build.code, 'the build ended by itself, not by a crash signal').not.toBeNull();
    expect(
      build.code,
      `the build must fail for a module that calls ${removedApiFixture.removedName}:\n${tail(build.output)}`,
    ).not.toBe(0);
    expect(build.output, 'the message names the module').toContain(removedApiFixture.name);
    expect(build.output, 'the message names what is missing').toContain(
      removedApiFixture.removedName,
    );
  },
);
