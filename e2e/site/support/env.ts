// Where things are for the site-build scenarios (specs/site-build-first-experiment.md).
// Every path and URL the scenarios use is defined here, so a scenario can be pointed at
// another server with environment variables:
//
//   SITE_URL           the app under test       (default http://localhost:4300/openmrs/spa/)
//   SITE_DIST          the folder it serves     (default sites/reference/dist)
//   SITE_KIND          "o4" (default) or "o3". "o3" means SITE_URL is itself a standard O3
//                      build, used to prove the scenarios against real O3. It has no build
//                      report, so file ownership is read from O3's own folder layout.
//   REFERENCE_O3_URL   the like-for-like O3     (default http://localhost:4310/openmrs/spa/)
//   REFERENCE_O3_DIST  the folder it serves     (default harness/reference-o3/.work/dist)
import { readFileSync } from 'node:fs';
import path from 'node:path';

export const repoRoot = path.resolve(import.meta.dirname, '..', '..', '..');

function fromRoot(value: string): string {
  return path.resolve(repoRoot, value);
}

function withSlash(url: string): string {
  return url.endsWith('/') ? url : `${url}/`;
}

/** A running app and the built folder its files must come from. */
export interface Target {
  kind: 'o4' | 'o3';
  label: string;
  /** Ends with "/openmrs/spa/". */
  baseUrl: string;
  dist: string;
}

const siteKind = process.env['SITE_KIND'] === 'o3' ? 'o3' : 'o4';

export const site: Target = {
  kind: siteKind,
  label: siteKind === 'o4' ? 'the O4 site build' : 'a standard O3 build (SITE_KIND=o3)',
  baseUrl: withSlash(process.env['SITE_URL'] ?? 'http://localhost:4300/openmrs/spa/'),
  dist: fromRoot(process.env['SITE_DIST'] ?? 'sites/reference/dist'),
};

export const referenceO3: Target = {
  kind: 'o3',
  label: 'the like-for-like O3',
  baseUrl: withSlash(process.env['REFERENCE_O3_URL'] ?? 'http://localhost:4310/openmrs/spa/'),
  dist: fromRoot(process.env['REFERENCE_O3_DIST'] ?? 'harness/reference-o3/.work/dist'),
};

/** The site this spec is about, and its module list. */
export const siteDir = fromRoot('sites/reference');
export const modulesFile = path.join(siteDir, 'modules.json');
export const assembleCli = fromRoot('packages/assemble/bin/o4-assemble.js');

export const fixturesDir = fromRoot('harness/fixtures');
export const cleanFixture = {
  name: '@o4-fixtures/esm-clean-app',
  dir: path.join(fixturesDir, 'module-clean'),
  /** What its one extension shows, in the top bar. */
  buttonText: 'O4 fixture module',
};
export const removedApiFixture = {
  name: '@o4-fixtures/esm-removed-api-app',
  dir: path.join(fixturesDir, 'module-removed-api'),
  removedName: 'launchWorkspace',
};

/** Scratch space for notes passed between scenarios and O3's screenshots. Git-ignored. */
export const workDir = fromRoot('test-results/site-work');
/**
 * Where the scenarios build variants of the site. The folder is named "dist" on purpose:
 * the repo's lint skips folders with that name, and built files must not be linted.
 */
export const variantsDir = path.join(workDir, 'dist');

export const appShellVersion = '11.0.0';

/** The three modules scenario 9 says must not load on the login page. */
export const lateModules = [
  '@openmrs/esm-patient-chart-app',
  '@openmrs/esm-patient-banner-app',
  '@madiro/esm-nutrition-app',
] as const;
export const loginModule = '@openmrs/esm-login-app';

export function readModuleList(file: string = modulesFile): Record<string, string> {
  const raw: unknown = JSON.parse(readFileSync(file, 'utf8'));
  if (typeof raw !== 'object' || raw === null || !('modules' in raw)) {
    throw new Error(`${file} has no "modules" key`);
  }
  const modules = raw.modules;
  if (typeof modules !== 'object' || modules === null) {
    throw new Error(`${file}: "modules" is not an object`);
  }
  const list: Record<string, string> = {};
  for (const [name, value] of Object.entries(modules)) {
    if (typeof value !== 'string') throw new Error(`${file}: ${name} is not a string`);
    list[name] = value;
  }
  return list;
}
