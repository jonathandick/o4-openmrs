// Where things are for the checks of specs/local-view.md. Every address, limit and path
// the scenarios use is defined here, and each comes from the spec's own words.
import path from 'node:path';

export const repoRoot = path.resolve(import.meta.dirname, '..', '..', '..');

/** An environment variable's value, or the fallback when it is unset or empty (as in bash). */
export function envOr(name: string, fallback: string): string {
  const value = process.env[name];
  return value === undefined || value === '' ? fallback : value;
}

/** "One script, scripts/local.sh, run from the repo folder." */
export const contractScript = 'scripts/local.sh';

/**
 * The script the scenarios run. Always the contract's script, unless LOCAL_SCRIPT names
 * another file: that exists only to prove the checks against a stand-in (see README.md)
 * and must never be set where pass or fail is decided.
 */
export const scriptOverride = process.env['LOCAL_SCRIPT'] ?? '';

/** The spec's table of addresses. */
export const o4Origin = 'http://localhost:8040';
export const o3Origin = 'http://localhost:8030';
export const o4Address = `${o4Origin}/openmrs/spa`;
export const o3Address = `${o3Origin}/openmrs/spa`;
export const versionAddress = `${o4Origin}/o4-version`;
/** The ports of those addresses: the ones scenario 10 can name without guessing. */
export const addressPorts = [8040, 8030] as const;

/** "Log in as admin / Admin123." */
export const loginUser = 'admin';
export const loginPassword = 'Admin123';

/** Scenario 6: "finishes within 60 seconds". Scenario 7: "no more than 240 seconds". */
export const unchangedUpLimitSeconds = 60;
export const restartUpLimitSeconds = 240;

/**
 * When to give up waiting for a command. These are not limits of the spec: they only stop
 * a hung command from holding the run for ever. The spec guesses 5 to 15 minutes for a
 * first `up`, plus a download of about 1 GB.
 */
export const giveUpSeconds = {
  firstUp: Number(envOr('LOCAL_FIRST_UP_TIMEOUT', '2700')),
  rebuildUp: 1800,
  quickUp: 900,
  down: 300,
  reset: 1200,
  status: 120,
  cannotStart: 300,
};

/**
 * Scratch space, git-ignored (test-results/). The folder is named "dist" on purpose, as in
 * e2e/site: the repo's lint skips folders with that name, and the fresh clone inside holds a
 * whole copy of the repo that must not be linted as part of this one.
 */
export const workDir = path.join(repoRoot, 'test-results', 'local-work', 'dist');
/** Scenario 1's "fresh clone": a new `git clone` of this repo's checked-out commit. */
export const cloneDir = path.join(workDir, 'fresh-clone');
export const stateFile = path.join(workDir, 'state.json');
export const barePathDir = path.join(workDir, 'bare-path');

/** Scenario 5: the fixture module whose on-screen text is changed, and how it joins the site. */
export const fixture = {
  name: '@o4-fixtures/esm-clean-app',
  /** In the site's module list, a path beginning with "." is a local folder (packages/assemble). */
  pathFromSite: '../../harness/fixtures/module-clean',
  textFile: 'harness/fixtures/module-clean/src/fixture-note.extension.js',
  /** What its one extension shows, in the top bar. */
  text: 'O4 fixture module',
  changedText: 'O4 fixture module, changed by check local',
};
/** The site shown at port 8040 (specs/local-view.md, "Changes of 4 Dec 2026"). */
export const siteModulesFile = 'sites/reference-48/modules.json';
