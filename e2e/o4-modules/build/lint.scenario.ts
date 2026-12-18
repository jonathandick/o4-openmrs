// specs/o4-modules.md, scenario 11: "The same rules, earlier. The lint setting, run in the made-up
// module's own folder with no site and no build, refuses each file of scenarios 5 to 8 and 10, and
// passes the module as it stands." Moment 1 (the check plan: "The lint setting on the same made-up
// files").
//
// Written on 18 Dec 2026 from the spec and "The builder's interface" alone; the lint setting's
// insides and the build's code were not read. What the interface states, and these checks lean on:
// the setting is the ESLint flat config packages/assemble/o4-module-lint.config.mjs, run in the
// module's folder as `<this repo>/node_modules/.bin/eslint --config <that file> .`, or as
// `npm run lint:module -- <folder>` from this repo; it reads the files the build reads, judged by
// their place from the folder it is run in; it exits 0 when clean and 1 with one error for each
// file and fault, and the message is the fault's words. It does not check the contract number
// (scenario 9), so neither does this file.
//
// Each run is on a copy of the made-up module OUTSIDE the repo (the made-up module's folder is
// copied whole and never read or changed), with nothing installed in it. The direct command is
// run with ESLint's own `--format json`, so that each error is read by its file, not by the look
// of ESLint's printed report.
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { run, tail } from '../../site/support/commands.js';
import { backendFaults, type BackendFault } from '../support/build.js';
import { repoRoot } from '../support/env.js';
import { marks } from '../support/marks.js';
import { addFile, copyOfMadeUp, removeCopies } from '../support/module.js';

test.afterAll(() => {
  removeCopies();
});

/** The interface: where the lint setting is, and the ESLint that runs it. */
const lintConfig = path.join(repoRoot, 'packages/assemble/o4-module-lint.config.mjs');
const eslintBin = path.join(repoRoot, 'node_modules/.bin/eslint');

interface LintMessage {
  ruleId: string | null;
  severity: number;
  message: string;
}
interface LintResult {
  filePath: string;
  messages: LintMessage[];
}
interface Linted {
  code: number | null;
  /** Errors by file, from the module's folder, with forward slashes. Files with none are left out. */
  errors: Map<string, string[]>;
  /** What ESLint printed, for failure messages. */
  said: string;
}

/** The direct command of the interface, in the module's folder, with ESLint's JSON report. */
function lintIn(moduleDir: string): Linted {
  const ran = spawnSync(eslintBin, ['--config', lintConfig, '--format', 'json', '.'], {
    cwd: moduleDir,
    encoding: 'utf8',
    timeout: 5 * 60_000,
  });
  const said = `exit code ${String(ran.status)}:\n${tail(`${ran.stdout}\n${ran.stderr}`, 40)}`;
  let results: LintResult[];
  try {
    results = JSON.parse(ran.stdout) as LintResult[];
  } catch {
    throw new Error(`ESLint gave no JSON report\n${said}`);
  }
  const errors = new Map<string, string[]>();
  for (const result of results) {
    const found = result.messages.filter((m) => m.severity === 2).map((m) => m.message);
    if (found.length === 0) continue;
    const file = path.relative(moduleDir, result.filePath).split(path.sep).join('/');
    errors.set(file, found);
  }
  return { code: ran.status, errors, said };
}

/** Every file and folder under `dir`, with its size and time: to show a run wrote nothing. */
function listing(dir: string): string[] {
  const out: string[] = [];
  const walk = (at: string): void => {
    for (const entry of readdirSync(at, { withFileTypes: true })) {
      const full = path.join(at, entry.name);
      const stat = statSync(full);
      out.push(`${path.relative(dir, full)} ${String(stat.size)} ${String(stat.mtimeMs)}`);
      if (entry.isDirectory()) walk(full);
    }
  };
  walk(dir);
  return out.sort();
}

function errorsSaid(linted: Linted): string {
  const lines = [...linted.errors].map(([file, messages]) => `${file}: ${messages.join(' | ')}`);
  return `the errors:\n${lines.join('\n') || '(none)'}\n${linted.said}`;
}

const lintInput = (name: string): string =>
  readFileSync(path.join(repoRoot, 'harness/fixtures/o4-routes-lint', `${name}.js.txt`), 'utf8');

/**
 * One made-up file the build refuses, and what its lint errors must say. Scenario 6's faults have
 * the interface's own words (exactly one error); the others' wording is the build's, not stated
 * word for word, so their errors must name the thing that is wrong where it has a word of its own
 * (README, reading 8).
 */
interface Refused {
  scenario: '5' | '6' | '7' | '8' | '10';
  file: string;
  text: string | ((moduleDir: string) => string);
  /** Scenario 6: the one fault. */
  fault?: BackendFault;
  /** Scenarios 5, 7, 8 and 10: words one of the file's errors must hold. */
  words?: string[];
}

/** From a file of the module to packages/core/src/data/index.ts of this repo, by relative path. */
const toFoundation =
  (file: string) =>
  (moduleDir: string): string => {
    const from = path.dirname(path.join(moduleDir, file));
    const to = path.join(repoRoot, 'packages/core/src/data/index.ts');
    const relative = path.relative(from, to).split(path.sep).join('/');
    return `import * as foundation from '${relative}';\n\nexport const reached = foundation;\n`;
  };

const refused: Refused[] = [
  // Scenario 5: reaching inside.
  {
    scenario: '5',
    file: 'src/reaches-foundation.js',
    text: toFoundation('src/reaches-foundation.js'),
  },
  {
    scenario: '5',
    file: 'src/reaches-framework-inside.js',
    text: `import { getConfig as inside } from '@openmrs/esm-framework/src/index';\n\nexport const reached = inside;\n`,
  },
  {
    scenario: '5',
    file: 'src/reaches-framework-part.js',
    text: `import * as part from '@openmrs/esm-api';\n\nexport const reached = part;\n`,
  },
  // Scenario 6: a screen that calls the backend (the interface's four faults, and its other forms).
  {
    scenario: '6',
    file: 'src/screen-calls-backend.js',
    text: `import React from 'react';\nimport { callBackend } from '@o4/backend';\n\nexport function ScreenCallsBackend() {\n  React.useEffect(() => {\n    void callBackend('/ws/rest/v1/session');\n  }, []);\n  return React.createElement('p', null, 'a screen');\n}\n`,
    fault: 'backendFunction',
  },
  {
    scenario: '6',
    file: 'src/passes-backend-on.js',
    text: `export { callBackend } from '@o4/backend';\n`,
    fault: 'backendFunction',
  },
  {
    scenario: '6',
    file: 'src/screen-loads-backend.js',
    text: `export async function load() {\n  const { callBackend } = await import('@o4/backend');\n  return callBackend('/ws/rest/v1/session');\n}\n`,
    fault: 'backendFunction',
  },
  {
    scenario: '6',
    file: 'src/requires-backend.cjs',
    text: `const { callBackend } = require('@o4/backend');\n\nmodule.exports = { load: () => callBackend('/ws/rest/v1/session') };\n`,
    fault: 'backendFunction',
  },
  {
    scenario: '6',
    file: 'src/screen-calls-openmrs-fetch.js',
    text: `import React from 'react';\nimport { openmrsFetch } from '@openmrs/esm-framework';\n\nexport function ScreenCallsO3() {\n  React.useEffect(() => {\n    void openmrsFetch('/ws/rest/v1/session');\n  }, []);\n  return React.createElement('p', null, 'a screen');\n}\n`,
    fault: 'openmrsFetch',
  },
  {
    scenario: '6',
    file: 'src/screen-calls-fetch.js',
    text: `import React from 'react';\n\nexport function ScreenCallsFetch() {\n  React.useEffect(() => {\n    void fetch('/openmrs/ws/rest/v1/session');\n  }, []);\n  return React.createElement('p', null, 'a screen');\n}\n`,
    fault: 'fetch',
  },
  {
    scenario: '6',
    file: 'src/screen-calls-window-fetch.js',
    text: `export function load() {\n  return window.fetch('/openmrs/ws/rest/v1/session');\n}\n`,
    fault: 'fetch',
  },
  {
    scenario: '6',
    file: 'src/screen-calls-global-fetch.js',
    text: `export function load() {\n  return globalThis.fetch('/openmrs/ws/rest/v1/session');\n}\n`,
    fault: 'fetch',
  },
  {
    scenario: '6',
    file: 'src/screen-calls-fetch.tsx',
    text: `import React, { useEffect } from 'react';\n\nexport function ScreenCallsFetch(): React.ReactElement {\n  useEffect(() => {\n    void fetch('/openmrs/ws/rest/v1/session');\n  }, []);\n  return <p>a screen</p>;\n}\n`,
    fault: 'fetch',
  },
  {
    scenario: '6',
    file: 'src/screen-uses-xhr.js',
    text: `export function load() {\n  const request = new XMLHttpRequest();\n  request.open('GET', '/openmrs/ws/rest/v1/session');\n  request.send();\n  return request;\n}\n`,
    fault: 'xhr',
  },
  {
    scenario: '6',
    file: 'src/screen-uses-window-xhr.js',
    text: `export function load() {\n  const request = new window.XMLHttpRequest();\n  request.open('GET', '/openmrs/ws/rest/v1/session');\n  request.send();\n  return request;\n}\n`,
    fault: 'xhr',
  },
  // Planted fault 2's helpers: judged by their place, not their name.
  ...[
    'src/data-helpers/call.js',
    'src/helpers/data/call.js',
    'src/data.js',
    'src/Data/call.js',
    'lib/src/data/call.js',
  ].map((file): Refused => ({
    scenario: '6',
    file,
    text: `import { callBackend } from '@o4/backend';\n\nexport function readSession() {\n  return callBackend('/ws/rest/v1/session');\n}\n`,
    fault: 'backendFunction',
  })),
  // Scenario 7: a string run as code.
  {
    scenario: '7',
    file: 'src/runs-eval.js',
    text: `export function run(text) {\n  return eval(text);\n}\n`,
    words: ['eval'],
  },
  {
    scenario: '7',
    file: 'src/runs-new-function.js',
    text: `export function run(text) {\n  return new Function(text)();\n}\n`,
    words: ['Function'],
  },
  // Scenario 8: clinical logic that is not pure.
  {
    scenario: '8',
    file: 'src/clinical/imports-react.js',
    text: `import React from 'react';\n\nexport function score(a, b) {\n  return React.version ? a + b : 0;\n}\n`,
  },
  {
    scenario: '8',
    file: 'src/clinical/imports-framework.js',
    text: `import { getConfig } from '@openmrs/esm-framework';\n\nexport function score(a, b) {\n  return getConfig ? a + b : 0;\n}\n`,
  },
  {
    scenario: '8',
    file: 'src/clinical/imports-data.js',
    text: `import * as data from '../data/session.js';\n\nexport function score(a, b) {\n  return data ? a + b : 0;\n}\n`,
  },
  // Scenario 10: the existing rule, with four of harness/fixtures/o4-routes-lint/ unchanged.
  ...(
    [
      ['imports-single-spa', 'single-spa'],
      ['draws-browser-router', 'BrowserRouter'],
      ['calls-push-state', 'pushState'],
      ['calls-push-state-bare', 'pushState'],
    ] as const
  ).map(([input, word]): Refused => ({
    scenario: '10',
    file: `src/${input}.js`,
    text: lintInput(input),
    words: [word],
  })),
];

/** Files the build lets through: the data folder may call the backend. */
const dataFolder: Record<string, string> = {
  'src/data/uses-backend-function.js': `import { callBackend } from '@o4/backend';\n\nexport function readSession() {\n  return callBackend('/ws/rest/v1/session');\n}\n`,
  'src/data/uses-openmrs-fetch.js': `import { openmrsFetch } from '@openmrs/esm-framework';\n\nexport function readSession() {\n  return openmrsFetch('/ws/rest/v1/session');\n}\n`,
  'src/data/uses-fetch.js': `export function readSession() {\n  return fetch('/openmrs/ws/rest/v1/session');\n}\n`,
  'src/data/deeper/uses-xhr.js': `export function readSession() {\n  const request = new window.XMLHttpRequest();\n  request.open('GET', '/openmrs/ws/rest/v1/session');\n  request.send();\n  return request;\n}\n`,
};

test.describe('11. The same rules, earlier: the lint setting in the module folder', () => {
  test(
    '11. the lint setting passes the made-up module as it stands, and writes nothing',
    marks('11-passes', '@quick'),
    () => {
      const dir = copyOfMadeUp('11-passes');
      const before = listing(dir);
      const linted = lintIn(dir);
      expect(linted.code, `the lint setting passes the module\n${errorsSaid(linted)}`).toBe(0);
      expect([...linted.errors.keys()], 'no file has an error').toEqual([]);
      expect(listing(dir), 'the run wrote nothing in the module folder').toEqual(before);
    },
  );

  test(
    '11. the lint setting refuses each file of scenarios 5 to 8 and 10, and passes the data folder',
    marks('11-refuses', '@quick'),
    () => {
      const dir = copyOfMadeUp('11-refuses');
      const files = refused.map((one) => {
        addFile(dir, one.file, typeof one.text === 'string' ? one.text : one.text(dir));
        return one.file;
      });
      expect(new Set(files).size, 'each made-up file has a place of its own').toBe(files.length);
      for (const [file, text] of Object.entries(dataFolder)) addFile(dir, file, text);

      const linted = lintIn(dir);
      const said = errorsSaid(linted);
      expect(linted.code, `the lint setting fails with exit code 1\n${said}`).toBe(1);

      for (const one of refused) {
        const errors = linted.errors.get(one.file) ?? [];
        const which = `scenario ${one.scenario}: ${one.file}`;
        if (one.fault !== undefined) {
          expect(errors, `${which}: exactly one error, in the fault's words\n${said}`).toHaveLength(
            1,
          );
          expect(errors[0], `${which}: the fault's words\n${said}`).toContain(
            backendFaults[one.fault],
          );
        } else {
          expect(errors.length, `${which}: refused\n${said}`).toBeGreaterThan(0);
          for (const word of one.words ?? []) {
            expect(
              errors.some((message) => message.includes(word)),
              `${which}: an error names ${word}\n${said}`,
            ).toBe(true);
          }
        }
      }

      const others = [...linted.errors.keys()].filter((file) => !files.includes(file));
      expect(
        others,
        `only the made-up refused files have errors: not the module's own files, not the data folder\n${said}`,
      ).toEqual([]);
    },
  );

  test(
    '11. npm run lint:module -- <folder> passes the module, and refuses a screen that calls fetch',
    marks('11-npm-script', '@quick'),
    async () => {
      const clean = copyOfMadeUp('11-npm-clean');
      const passed = await run('npm', ['run', 'lint:module', '--', clean], {
        timeoutMs: 5 * 60_000,
      });
      expect(
        passed.code,
        `lint:module passes the module\nexit code ${String(passed.code)}:\n${tail(passed.output)}`,
      ).toBe(0);

      const red = copyOfMadeUp('11-npm-red');
      const file = 'src/screen-calls-fetch.js';
      addFile(
        red,
        file,
        `export function load() {\n  return fetch('/openmrs/ws/rest/v1/session');\n}\n`,
      );
      const failed = await run('npm', ['run', 'lint:module', '--', red], { timeoutMs: 5 * 60_000 });
      const said = `exit code ${String(failed.code)}:\n${tail(failed.output)}`;
      expect(failed.code, `lint:module fails with exit code 1\n${said}`).toBe(1);
      expect(failed.output, `the output names the file\n${said}`).toContain(
        'screen-calls-fetch.js',
      );
      expect(failed.output, `the output gives the fault's words\n${said}`).toContain(
        backendFaults.fetch,
      );
    },
  );
});
