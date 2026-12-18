// specs/site-build-first-experiment.md, scenarios 1 (clean build), 10 (timings) and the
// install half of 2 (O3 untouched). These tests run the build side's commands themselves.
// The other half of scenario 2 is in 9-o3-untouched.scenario.ts, which runs last.
import { chmodSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { differences, fingerprintTree, npmRun, tail } from '../support/commands.js';
import {
  appShellVersion,
  assembleCli,
  readModuleList,
  repoRoot,
  siteDir,
  workDir,
} from '../support/env.js';
import {
  fingerprintO3Packages,
  installedPackageDirs,
  o3PackagesBeforeFile,
  saveFingerprints,
} from '../support/installed.js';
import { readReport, reportName, reportWithoutTimings } from '../support/report.js';

// One story told in order: a failed step makes the later ones meaningless.
test.describe.configure({ mode: 'serial' });

const dist = path.join(siteDir, 'dist');
const scriptLog = path.join(workDir, 'npm-scripts-run-during-install.log');
const buildLimitSeconds = 120;

/** A build's files, with the report's timings (which must differ) left out of the comparison. */
function fingerprintBuild(outDir: string) {
  const files = fingerprintTree(outDir);
  const report = reportWithoutTimings(outDir);
  files.set(reportName, { sha256: report, size: report.length });
  return files;
}

let firstBuild: ReturnType<typeof fingerprintBuild>;
let firstBuildSeconds = 0;
let firstBuildTimings: Record<string, number> = {};

/** The module list this experiment is fixed to, copied from the spec's table. */
const specModules = {
  '@openmrs/esm-login-app': '11.0.0',
  '@openmrs/esm-primary-navigation-app': '11.0.0',
  '@openmrs/esm-home-app': '12.1.1',
  '@openmrs/esm-patient-search-app': '12.1.1',
  '@openmrs/esm-patient-chart-app': '13.0.1',
  '@openmrs/esm-patient-banner-app': '13.0.1',
  '@madiro/esm-nutrition-app': '1.2.0',
};

test(
  'The site is the one the spec describes, and the build side provides its commands',
  { tag: '@candidate' },
  () => {
    // "The build side ... may not change the modules key."
    expect(readModuleList(), 'the "modules" key of sites/reference/modules.json').toEqual(
      specModules,
    );

    const scripts = (
      JSON.parse(readFileSync(path.join(repoRoot, 'package.json'), 'utf8')) as {
        scripts?: Record<string, string>;
      }
    ).scripts;
    for (const script of ['site:install', 'site:build', 'site:serve']) {
      expect(scripts?.[script], `"npm run ${script}" in the root package.json`).toBeTruthy();
    }
    expect(existsSync(assembleCli), `${assembleCli} exists`).toBe(true);
  },
);

test(
  '1. Clean build: from a clean checkout, site:install succeeds',
  { tag: '@candidate' },
  async () => {
    // A clean checkout has neither of these (both are git-ignored), nor our scratch folder.
    rmSync(path.join(siteDir, 'node_modules'), { recursive: true, force: true });
    rmSync(dist, { recursive: true, force: true });
    rmSync(workDir, { recursive: true, force: true });
    mkdirSync(workDir, { recursive: true });

    // npm runs every script through this shell, so it leaves a line for each script that ran:
    // "site:install" itself, and any package's install script (scenario 2 says there are none).
    const shell = path.join(workDir, 'recording-shell.sh');
    writeFileSync(
      shell,
      '#!/bin/sh\n' +
        'printf \'%s %s\\n\' "${npm_lifecycle_event:-unknown}" "${npm_package_name:-unknown}" >> "$O4_SCRIPT_LOG"\n' +
        'exec /bin/sh "$@"\n',
    );
    chmodSync(shell, 0o755);

    const install = await npmRun('site:install', {
      timeoutMs: 15 * 60_000,
      env: { npm_config_script_shell: shell, O4_SCRIPT_LOG: scriptLog },
    });
    expect(install.code, `npm run site:install failed:\n${tail(install.output)}`).toBe(0);

    // What was installed is what the spec lists, at exactly those versions.
    const wanted = {
      ...readModuleList(),
      '@openmrs/esm-app-shell': appShellVersion,
      '@openmrs/esm-framework': appShellVersion,
    };
    for (const [name, version] of Object.entries(wanted)) {
      const dirs = installedPackageDirs(siteDir, (candidate) => candidate === name);
      expect(dirs, `${name} is installed in sites/reference/node_modules`).not.toEqual([]);
      for (const dir of dirs) {
        const installed = (
          JSON.parse(readFileSync(path.join(dir, 'package.json'), 'utf8')) as { version: string }
        ).version;
        expect(installed, `version of ${name} in ${dir}`).toBe(version);
      }
    }

    // Scenario 2 compares these packages before and after every build of this run.
    saveFingerprints(o3PackagesBeforeFile, fingerprintO3Packages());
  },
);

test(
  '2. O3 untouched: installed from a lockfile with integrity hashes, without install scripts, with no patching tool',
  { tag: '@candidate' },
  () => {
    // A lockfile, with an integrity hash for every package fetched from a registry.
    const lockFile = path.join(siteDir, 'package-lock.json');
    expect(existsSync(lockFile), 'sites/reference/package-lock.json exists').toBe(true);
    const lock = JSON.parse(readFileSync(lockFile, 'utf8')) as {
      packages?: Record<string, { resolved?: string; integrity?: string; link?: boolean }>;
    };
    const packages = Object.entries(lock.packages ?? {}).filter(([key]) => key !== '');
    expect(packages.length, 'packages in the lockfile').toBeGreaterThan(0);
    const unverified = packages
      .filter(([, entry]) => entry.link !== true && !/^sha512-/.test(entry.integrity ?? ''))
      .map(([key]) => key);
    expect(unverified, 'lockfile entries without an integrity hash').toEqual([]);

    // The listed modules and O3's own packages come from the npm registry, not from a copy
    // somewhere else that could have been edited.
    const list = readModuleList();
    const notFromNpm = packages
      .filter(([key]) => {
        const name = key.slice(key.lastIndexOf('node_modules/') + 'node_modules/'.length);
        return name.startsWith('@openmrs/') || name in list;
      })
      .filter(([, entry]) => !(entry.resolved ?? '').startsWith('https://registry.npmjs.org/'))
      .map(([key, entry]) => `${key} <- ${entry.resolved ?? '(no source)'}`);
    expect(notFromNpm, 'O3 packages not fetched from the npm registry').toEqual([]);

    // No install scripts: the recording shell saw "site:install" and nothing a package runs
    // when it is installed.
    const ran = readFileSync(scriptLog, 'utf8').trim().split('\n');
    expect(
      ran.some((line) => line.startsWith('site:install ')),
      'the recorder was active',
    ).toBe(true);
    const installScripts = ran.filter((line) =>
      /^(preinstall|install|postinstall|prepublish|preprepare|prepare|postprepare) /.test(line),
    );
    expect(installScripts, 'install scripts that ran during site:install').toEqual([]);

    // No patching tool among the dependencies, and no folder of patches.
    const patchTools =
      /(^|\/)(patch-package|postinstall-postinstall|pnpm-patch|yarn-patch|custompatch|patch-manager)$/;
    const lockedTools = packages.map(([key]) => key).filter((key) => patchTools.test(key));
    expect(lockedTools, 'patching tools in the lockfile').toEqual([]);
    const manifest = JSON.parse(readFileSync(path.join(siteDir, 'package.json'), 'utf8')) as Record<
      string,
      Record<string, string> | undefined
    >;
    const declared = ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies']
      .flatMap((group) => Object.keys(manifest[group] ?? {}))
      .filter((name) => patchTools.test(name));
    expect(declared, 'patching tools in sites/reference/package.json').toEqual([]);
    expect(existsSync(path.join(siteDir, 'patches')), 'sites/reference/patches exists').toBe(false);
  },
);

test(
  '1. Clean build: site:build succeeds and writes the site and its report',
  { tag: '@candidate' },
  async () => {
    const build = await npmRun('site:build', { timeoutMs: 10 * 60_000 });
    expect(build.code, `npm run site:build failed:\n${tail(build.output)}`).toBe(0);
    firstBuildSeconds = build.seconds;
    expect(existsSync(path.join(dist, 'index.html')), 'sites/reference/dist/index.html').toBe(true);
    firstBuild = fingerprintBuild(dist);

    const report = readReport(dist);
    firstBuildTimings = report.timings;
    // "modules: the names and versions built": exactly the site's list.
    expect(report.modules).toEqual(readModuleList());

    // "files: every output file with its size and the module it belongs to, or null".
    // Checked against the folder itself, so the report cannot leave a file out or invent one.
    const onDisk = new Map([...fingerprintTree(dist)].filter(([file]) => file !== reportName));
    const listed = new Map(
      report.files.filter((f) => f.path !== reportName).map((f) => [f.path, f]),
    );
    expect([...listed.keys()].sort(), 'files in the report against files in dist').toEqual(
      [...onDisk.keys()].sort(),
    );
    const wrongSize = [...listed.values()]
      .filter((file) => onDisk.get(file.path)?.size !== file.size)
      .map((file) => file.path);
    expect(wrongSize, 'files whose size in the report is not their size on disk').toEqual([]);

    // Every file belongs to a module of the list or is shared, and every module has code.
    const names = Object.keys(readModuleList());
    const strangers = report.files.filter((f) => f.module !== null && !names.includes(f.module));
    expect(strangers, 'files assigned to something that is not in the module list').toEqual([]);
    for (const name of names) {
      const scripts = report.files.filter((f) => f.module === name && f.path.endsWith('.js'));
      expect(scripts.length, `script files the report assigns to ${name}`).toBeGreaterThan(0);
    }
  },
);

test(
  '1. Clean build: building twice gives byte-identical output',
  { tag: '@candidate' },
  async () => {
    const again = await npmRun('site:build', { timeoutMs: 10 * 60_000 });
    expect(again.code, `the second npm run site:build failed:\n${tail(again.output)}`).toBe(0);
    // Every file, byte for byte. The one exception is the report's "timings", which measure
    // the build and so cannot repeat; the rest of the report must be identical too.
    expect(
      differences(firstBuild, fingerprintBuild(dist)),
      'files that differ between two builds',
    ).toEqual([]);
    expect(again.seconds, 'seconds taken by the second build').toBeLessThan(buildLimitSeconds);
  },
);

test(
  '10. Timings are reported, and a build of the reference site finishes within 120 seconds',
  { tag: '@candidate' },
  () => {
    // Measured here, around the whole of "npm run site:build" from a clean checkout.
    expect(firstBuildSeconds, 'seconds taken by npm run site:build').toBeLessThan(
      buildLimitSeconds,
    );

    const timings = firstBuildTimings;
    const total = timings['total'];
    expect(total, 'the report has timings.total, in seconds').toBeDefined();
    const stages = Object.entries(timings).filter(([stage]) => stage !== 'total');
    expect(stages.length, 'the report has a timing for each stage').toBeGreaterThan(0);
    if (total === undefined) return;
    const stageSum = stages.reduce((sum, [, seconds]) => sum + seconds, 0);
    expect(stageSum, 'the stages together do not take longer than the total').toBeLessThanOrEqual(
      total + 1,
    );
    // The reported total is a measurement of that build, not a made-up number: it cannot be
    // longer than the whole command took, and it accounts for most of that time.
    expect(total, 'timings.total against the time the command took').toBeLessThanOrEqual(
      firstBuildSeconds + 0.5,
    );
    expect(total, 'timings.total against the time the command took').toBeGreaterThanOrEqual(
      firstBuildSeconds / 2 - 2,
    );
  },
);
