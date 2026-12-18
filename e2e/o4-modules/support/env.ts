// Where things are for the checks of specs/o4-modules.md. Every fact here comes from the spec and
// its section "The slice's interface"; nothing was read from the slice's code.
import path from 'node:path';
import { repoRoot } from '../../site/support/env.js';

export { repoRoot };

const fromRoot = (value: string): string => path.resolve(repoRoot, value);

/** The full site (specs/o4-modules.md, "Words": a site is a module list and settings). */
export const fullSiteArg = 'sites/reference-48';
export const fullSiteDist = fromRoot('sites/reference-48/dist');
export const reportName = 'o4-build-report.json';

/** The interface: "--o4-package <name>=<folder> on o4-assemble build". */
export const o4PackageOption = '--o4-package';

/** The interface, "The made-up module". Its folder is copied, never read or changed. */
export const madeUp = {
  dir: fromRoot('harness/fixtures/o4-module-made-up'),
  name: '@o4-fixtures/made-up-module',
  contract: 1,
  screen: { path: 'made-up-module', component: 'madeUpScreen' },
  piece: {
    name: 'made-up-module-help-entry',
    slot: 'help-menu-slot',
    component: 'madeUpHelpEntry',
  },
} as const;

/** The interface, "The backend function". */
export const backendPackage = '@o4/backend';

/** The checks' own faulty modules (harness/fixtures/o4-modules-faults/). */
export const faultsDir = fromRoot('harness/fixtures/o4-modules-faults');

/** Everything the checks make inside the repo goes here; module copies go outside it. */
export const workDir = fromRoot('test-results/o4-modules-work');

/** The port the site group serves the full site with the made-up module on. */
export const sitePort = Number(process.env['O4_MODULES_SITE_PORT'] ?? '4370');
/** The port the planted group serves its faulty site on. */
export const plantedPort = Number(process.env['O4_MODULES_PLANTED_PORT'] ?? '4372');
