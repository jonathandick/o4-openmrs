// Three things the first run of `npm run check:module` on the fourteen demonstration modules
// found on 22 Dec 2026, each the foundation's fault and not a module's (docs/misses.md has no
// entry: a session's run found them, not the project owner by hand). Every module's own browser
// scenarios passed and every module still ended with exit code 1, because:
//
//   A. the type check could not find `react-i18next` or `i18next`, which the build supplies to
//      every module (rule 20: only errors in the module's own files count; a library the build
//      gives is not the module's error);
//   B. the smoke test counted "Unknown config key '<module>.<setting>' provided. Ignoring." on
//      every screen that draws a piece of a module a site gives settings to: the piece's settings
//      were read before the module's start file, which declares them, had been loaded (rule 13:
//      "the module reads its settings as it would at a real site");
//   C. the module's own browser settings were used for everything but how long an assertion
//      waits (rule 17: "the module's browser scenarios run under it").
//
// One run of the command, on a copy of the made-up module that has all three: the test-backend/
// folder of amendment 1 (a set-up and a site's settings for the module), a piece in the top bar,
// which every screen the smoke test opens draws, a TypeScript file that uses both translation
// libraries, and browser settings that give assertions 12 s with a scenario whose text arrives
// after 8 s. Written on 22 Dec 2026 by the session that mended the three (there was no approved
// scenario for any of them to write from; the rules named above are the spec's).
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { run, tail, type Ran } from '../../site/support/commands.js';
import { editPackage, typeCheckPart } from '../support/amendment-2.js';
import { madeUp } from '../support/env.js';
import { marks } from '../support/marks.js';
import { addFile, removeCopies } from '../support/module.js';
import {
  copyWithTestBackend,
  firstAt,
  partLines,
  settingName,
  type PartLine,
} from '../support/test-backend.js';

test.afterAll(() => {
  removeCopies();
});

const smoke = 'the smoke test';
const browser = "the module's browser scenarios";
const lateScenario = 'the module scenario waits as long as its own browser settings give';
const topBarPiece = 'made-up-module-top-bar-entry';

const shown = (ran: Ran, lines = 120): string =>
  `exit code ${String(ran.code)}${ran.timedOut ? ' (timed out)' : ''} after ${ran.seconds.toFixed(0)} s:\n${tail(ran.output, lines)}`;

function expectPassed(lines: PartLine[], part: string, output: string): void {
  expect(firstAt(lines, part, 'passed'), `${part}: passed\n${output}`).toBeGreaterThanOrEqual(0);
  expect(firstAt(lines, part, 'RED'), `${part}: never RED\n${output}`).toBe(-1);
}

let theRun: Promise<Ran> | undefined;

function theFirstRun(): Promise<Ran> {
  theRun ??= (() => {
    const dir = copyWithTestBackend('first-runs');

    // A. A TypeScript file of the module that uses both translation libraries.
    addFile(
      dir,
      'src/typed/translated.ts',
      "// A TypeScript file of the made-up module that uses the two translation libraries the build\n// supplies (e2e/o4-modules/command/first-runs.scenario.ts, A). Synthetic content only.\nimport type { TFunction } from 'i18next';\nimport { useTranslation } from 'react-i18next';\n\nexport function sayIt(t: TFunction): string {\n  return t('madeUpHelpEntry', 'Made-up module');\n}\n\nexport function useSaid(): string {\n  const { t } = useTranslation();\n  return sayIt(t);\n}\n",
    );

    // B. A piece of the module in the top bar, which every screen the smoke test opens draws.
    const routesFile = path.join(dir, 'src', 'routes.json');
    const routes = JSON.parse(readFileSync(routesFile, 'utf8')) as {
      extensions: Record<string, unknown>[];
    };
    routes.extensions.push({
      name: topBarPiece,
      slot: 'top-nav-actions-slot',
      component: 'madeUpHelpEntry',
      online: true,
      offline: true,
    });
    writeFileSync(routesFile, `${JSON.stringify(routes, null, 2)}\n`);

    // C. Browser settings that give an assertion 12 s, and a scenario that needs more than 5 s.
    addFile(
      dir,
      'browser-settings.mjs',
      '// The made-up module browser settings of e2e/o4-modules/command/first-runs.scenario.ts (C):\n// an assertion waits 12 s (the foundation gives 5 s). Nothing else is set, so the rest stays\n// the foundation own, its login among it.\nexport default {\n  expect: { timeout: 12_000 },\n};\n',
    );
    editPackage(dir, (raw) => {
      raw['o4Check'] = {
        ...(raw['o4Check'] as Record<string, unknown>),
        browserSettings: 'browser-settings.mjs',
      };
    });
    addFile(
      dir,
      'scenarios/late.scenario.js',
      `// A browser scenario of the made-up module that passes only when an assertion waits longer\n// than the foundation's 5 s: its text arrives after 8 s. Needs no site and no login.\nimport { expect, test } from '@playwright/test';\n\ntest('${lateScenario}', async ({ page }) => {\n  await page.setContent('<p id="late"></p>');\n  await page.evaluate(() => {\n    setTimeout(() => {\n      document.getElementById('late').textContent = 'the made-up late text';\n    }, 8000);\n  });\n  await expect(page.getByText('the made-up late text')).toBeVisible();\n});\n`,
    );

    return run('npm', ['run', 'check:module', '--', dir], { timeoutMs: 45 * 60_000 });
  })();
  return theRun;
}

test.describe('The first runs on real modules: what the foundation had wrong', () => {
  test(
    'A. the type check passes on a module whose TypeScript uses react-i18next and i18next, which the build supplies',
    marks('first-runs-translation-libraries', '@piece'),
    async () => {
      test.setTimeout(50 * 60_000);
      const ran = await theFirstRun();
      const output = shown(ran);
      expect(ran.output, `neither library is reported as not found\n${output}`).not.toMatch(
        /Cannot find module '(?:react-)?i18next'/,
      );
      expectPassed(partLines(ran.output), typeCheckPart, output);
    },
  );

  test(
    'B. the smoke test passes on a module that a site gives settings to and that has a piece on every screen: its settings are never called unknown',
    marks('first-runs-settings-known', '@piece'),
    async () => {
      test.setTimeout(50 * 60_000);
      const ran = await theFirstRun();
      const output = shown(ran);
      expect(ran.output, `no line says the module's setting is unknown\n${output}`).not.toContain(
        `Unknown config key '${madeUp.name}.${settingName}'`,
      );
      expectPassed(partLines(ran.output), smoke, output);
    },
  );

  test(
    'C. a browser scenario that needs an assertion to wait 8 s passes when the module browser settings give assertions 12 s',
    marks('first-runs-assertion-wait', '@piece'),
    async () => {
      test.setTimeout(50 * 60_000);
      const ran = await theFirstRun();
      const output = shown(ran);
      expect(ran.output, `the scenario ran\n${output}`).toContain(lateScenario);
      expectPassed(partLines(ran.output), browser, output);
    },
  );

  test(
    'in that run every part passed: exit code 0',
    marks('first-runs-all-passed', '@piece'),
    async () => {
      test.setTimeout(50 * 60_000);
      const ran = await theFirstRun();
      expect(ran.code, `check:module passes\n${shown(ran)}`).toBe(0);
    },
  );
});
