// specs/o4-modules.md, scenarios 5 to 10: what the build refuses. "Each 'refused' below means the
// build fails and its message names the module, the file and the fault." Moment 1 (the check
// plan: "The build's own refusals and its report, on made-up module files. No backend").
//
// Each case is one copy of the made-up module with one made-up file added (or, for scenario 9,
// its package.json changed), built into the full site. Copies are made OUTSIDE the repo unless a
// case says otherwise (planted fault 1). A refused build must end with exit code 1, print the
// "FAILED" line, give exactly the problems the case expects, and write nothing.
//
// Scenario 6 is the one the slice built: its wording is the interface's, matched whole. The other
// scenarios are pending (e2e/o4-modules/pending.json): their wording is not stated yet, so their
// problems are matched by the module's name, the file and the thing that is wrong.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import {
  backendFaults,
  backendRefusal,
  failedLine,
  isBuilt,
  outDir,
  problemsOf,
  readReport,
  runBuild,
  said,
  type BackendFault,
} from '../support/build.js';
import { madeUp, repoRoot } from '../support/env.js';
import { marks } from '../support/marks.js';
import {
  addFile,
  contractOf,
  copyOfMadeUp,
  removeCopies,
  setContract,
  type Where,
} from '../support/module.js';

test.afterAll(() => {
  removeCopies();
});

interface Refused {
  /** The id on pending.json, and the build's folder name. */
  id: string;
  title: string;
  where?: Where;
  /** Changes the copy; returns the file (from the module's folder) the problem must name. */
  plant: (moduleDir: string) => string;
  /** What the problems must be, given the file. */
  judge: (problems: string[], file: string) => void;
}

const lintInput = (name: string): string =>
  readFileSync(path.join(repoRoot, 'harness/fixtures/o4-routes-lint', `${name}.js.txt`), 'utf8');

/** The build refuses: exit code 1, the FAILED line, the problems judged, nothing written. */
async function expectRefused(one: Refused): Promise<void> {
  const dir = copyOfMadeUp(one.id, one.where ?? 'outside the repo');
  const file = one.plant(dir);
  const build = { name: one.id, modules: { [madeUp.name]: dir } };
  const ran = await runBuild(build);
  expect(ran.code, `the build is refused with exit code 1\n${said(ran)}`).toBe(1);
  expect(ran.output, `the build says ${failedLine}\n${said(ran)}`).toContain(failedLine);
  one.judge(problemsOf(ran.output), file);
  expect(existsSync(outDir(build)), 'a refused build writes nothing').toBe(false);
}

/** Exactly one problem: the interface's line for this file and fault. */
const exactly =
  (fault: BackendFault) =>
  (problems: string[], file: string): void => {
    expect(problems, "the one problem, in the interface's words").toEqual([
      backendRefusal(madeUp.name, file, fault),
    ]);
  };

/** Exactly one problem, naming the module and the file, with one of the interface's four faults. */
const oneOfTheFour = (problems: string[], file: string): void => {
  const allowed = Object.keys(backendFaults).map((fault) =>
    backendRefusal(madeUp.name, file, fault as BackendFault),
  );
  expect(problems, 'one problem').toHaveLength(1);
  expect(allowed, `the problem is one of the interface's four for ${file}`).toContain(problems[0]);
};

/** A pending scenario's problem: one line names the module and the file, and each of `words`. */
const names =
  (...words: (string | RegExp)[]) =>
  (problems: string[], file: string): void => {
    const line = problems.find((p) => p.includes(madeUp.name) && p.includes(file));
    expect(
      line,
      `a problem names ${madeUp.name} and ${file}; the problems:\n${problems.join('\n')}`,
    ).toBeDefined();
    for (const word of words) {
      if (typeof word === 'string') expect(line, `the problem names ${word}`).toContain(word);
      else expect(line, `the problem says ${String(word)}`).toMatch(word);
    }
  };

const writes =
  (file: string, text: string) =>
  (dir: string): string => {
    addFile(dir, file, text);
    return file;
  };

// ---------------------------------------------------------------------------------------------
// Scenario 6: a screen that calls the backend. Built by the slice.
// ---------------------------------------------------------------------------------------------

const scenario6: Refused[] = [
  {
    id: '6-backend-function',
    title: "a screen file that imports the foundation's backend function",
    plant: writes(
      'src/screen-calls-backend.js',
      `import React from 'react';\nimport { callBackend } from '@o4/backend';\n\nexport function ScreenCallsBackend() {\n  React.useEffect(() => {\n    void callBackend('/ws/rest/v1/session');\n  }, []);\n  return React.createElement('p', null, 'a screen');\n}\n`,
    ),
    judge: exactly('backendFunction'),
  },
  {
    id: '6-backend-function-export-from',
    title: "a file that passes the foundation's backend function on (export ... from)",
    plant: writes('src/passes-backend-on.js', `export { callBackend } from '@o4/backend';\n`),
    judge: exactly('backendFunction'),
  },
  {
    id: '6-backend-function-import-call',
    title: "a screen file that loads the foundation's backend function with import()",
    plant: writes(
      'src/screen-loads-backend.js',
      `export async function load() {\n  const { callBackend } = await import('@o4/backend');\n  return callBackend('/ws/rest/v1/session');\n}\n`,
    ),
    judge: exactly('backendFunction'),
  },
  {
    id: '6-backend-function-require',
    title: "a file that loads the foundation's backend function with require()",
    plant: writes(
      'src/requires-backend.cjs',
      `const { callBackend } = require('@o4/backend');\n\nmodule.exports = { load: () => callBackend('/ws/rest/v1/session') };\n`,
    ),
    judge: exactly('backendFunction'),
  },
  {
    id: '6-openmrs-fetch',
    title: 'a screen file that uses openmrsFetch',
    plant: writes(
      'src/screen-calls-openmrs-fetch.js',
      `import React from 'react';\nimport { openmrsFetch } from '@openmrs/esm-framework';\n\nexport function ScreenCallsO3() {\n  React.useEffect(() => {\n    void openmrsFetch('/ws/rest/v1/session');\n  }, []);\n  return React.createElement('p', null, 'a screen');\n}\n`,
    ),
    judge: exactly('openmrsFetch'),
  },
  {
    id: '6-openmrs-observable-fetch',
    title: 'a screen file that uses openmrsObservableFetch',
    plant: writes(
      'src/screen-calls-observable-fetch.js',
      `import { openmrsObservableFetch } from '@openmrs/esm-framework';\n\nexport function watch() {\n  return openmrsObservableFetch('/ws/rest/v1/session');\n}\n`,
    ),
    judge: oneOfTheFour,
  },
  {
    id: '6-fetch',
    title: 'a screen file that calls fetch',
    plant: writes(
      'src/screen-calls-fetch.js',
      `import React from 'react';\n\nexport function ScreenCallsFetch() {\n  React.useEffect(() => {\n    void fetch('/openmrs/ws/rest/v1/session');\n  }, []);\n  return React.createElement('p', null, 'a screen');\n}\n`,
    ),
    judge: exactly('fetch'),
  },
  {
    id: '6-fetch-window',
    title: 'a screen file that calls window.fetch',
    plant: writes(
      'src/screen-calls-window-fetch.js',
      `export function load() {\n  return window.fetch('/openmrs/ws/rest/v1/session');\n}\n`,
    ),
    judge: exactly('fetch'),
  },
  {
    id: '6-fetch-global-this',
    title: 'a screen file that calls globalThis.fetch',
    plant: writes(
      'src/screen-calls-global-fetch.js',
      `export function load() {\n  return globalThis.fetch('/openmrs/ws/rest/v1/session');\n}\n`,
    ),
    judge: exactly('fetch'),
  },
  {
    id: '6-fetch-self',
    title: 'a screen file that calls self.fetch',
    plant: writes(
      'src/screen-calls-self-fetch.js',
      `export function load() {\n  return self.fetch('/openmrs/ws/rest/v1/session');\n}\n`,
    ),
    judge: exactly('fetch'),
  },
  {
    id: '6-fetch-tsx',
    title: 'a screen file in TypeScript (.tsx) that calls fetch',
    plant: writes(
      'src/screen-calls-fetch.tsx',
      `import React, { useEffect } from 'react';\n\nexport function ScreenCallsFetch(): React.ReactElement {\n  useEffect(() => {\n    void fetch('/openmrs/ws/rest/v1/session');\n  }, []);\n  return <p>a screen</p>;\n}\n`,
    ),
    judge: exactly('fetch'),
  },
  {
    id: '6-xhr',
    title: 'a screen file that uses XMLHttpRequest',
    plant: writes(
      'src/screen-uses-xhr.js',
      `export function load() {\n  const request = new XMLHttpRequest();\n  request.open('GET', '/openmrs/ws/rest/v1/session');\n  request.send();\n  return request;\n}\n`,
    ),
    judge: exactly('xhr'),
  },
  {
    id: '6-xhr-window',
    title: 'a screen file that uses window.XMLHttpRequest',
    plant: writes(
      'src/screen-uses-window-xhr.js',
      `export function load() {\n  const request = new window.XMLHttpRequest();\n  request.open('GET', '/openmrs/ws/rest/v1/session');\n  request.send();\n  return request;\n}\n`,
    ),
    judge: exactly('xhr'),
  },
];

// Planted fault 2: "the rule on backend calls looks at file names only, so a screen that calls the
// backend through a helper file outside src/data/ passes". A screen imports a helper whose place
// looks like data but does not start with src/data/; the helper calls the backend. The helper is
// refused, by name; the screen, which calls nothing itself, is not.
const helpers = [
  'src/data-helpers/call.js',
  'src/helpers/data/call.js',
  'src/screens/data/session.js',
  'src/data.js',
  'src/Data/call.js',
  'lib/src/data/call.js',
];
const fault2: Refused[] = helpers.map((helper, i) => ({
  id: `6-fault-2-helper-${String(i + 1)}`,
  title: `planted fault 2: a screen that calls the backend through a helper at ${helper}`,
  plant: (dir: string) => {
    const fromScreen = path.posix.relative('src', helper);
    addFile(
      dir,
      'src/screen-through-helper.js',
      `import React from 'react';\nimport { readSession } from '${fromScreen.startsWith('.') ? fromScreen : `./${fromScreen}`}';\n\nexport function ScreenThroughHelper() {\n  React.useEffect(() => {\n    void readSession();\n  }, []);\n  return React.createElement('p', null, 'a screen');\n}\n`,
    );
    addFile(
      dir,
      helper,
      `import { callBackend } from '@o4/backend';\n\nexport function readSession() {\n  return callBackend('/ws/rest/v1/session');\n}\n`,
    );
    return helper;
  },
  judge: exactly('backendFunction'),
}));

// Planted fault 1: "the build skips the rules for a module whose folder is outside this repo".
// Every case above uses a copy outside the repo; this one is the same refusal for a copy inside.
const inside: Refused = {
  id: '6-inside-the-repo',
  title: 'a screen file that calls fetch, in a copy of the module inside the repo',
  where: 'inside the repo',
  plant: writes(
    'src/screen-calls-fetch.js',
    `export function load() {\n  return fetch('/openmrs/ws/rest/v1/session');\n}\n`,
  ),
  judge: exactly('fetch'),
};

test.describe('6. A screen that calls the backend is refused', () => {
  for (const one of [...scenario6, ...fault2, inside]) {
    test(`6. refused: ${one.title}`, marks(one.id, '@quick'), async () => {
      await expectRefused(one);
    });
  }

  test(
    '6. the same four in files of the data folder build',
    marks('6-data-folder-builds', '@quick'),
    async () => {
      const dir = copyOfMadeUp('6-data-folder-builds');
      const files: Record<string, string> = {
        'src/data/uses-backend-function.js': `import { callBackend } from '@o4/backend';\n\nexport function readSession() {\n  return callBackend('/ws/rest/v1/session');\n}\n`,
        'src/data/uses-openmrs-fetch.js': `import { openmrsFetch } from '@openmrs/esm-framework';\n\nexport function readSession() {\n  return openmrsFetch('/ws/rest/v1/session');\n}\n`,
        'src/data/uses-fetch.js': `export function readSession() {\n  return fetch('/openmrs/ws/rest/v1/session');\n}\n`,
        'src/data/uses-xhr.js': `export function readSession() {\n  const request = new XMLHttpRequest();\n  request.open('GET', '/openmrs/ws/rest/v1/session');\n  request.send();\n  return request;\n}\n`,
        'src/data/deeper/uses-fetch.js': `export function readSession() {\n  return window.fetch('/openmrs/ws/rest/v1/session');\n}\n`,
      };
      for (const [file, text] of Object.entries(files)) addFile(dir, file, text);
      const build = { name: '6-data-folder-builds', modules: { [madeUp.name]: dir } };
      const ran = await runBuild(build);
      expect(ran.code, `the build passes\n${said(ran)}`).toBe(0);
      expect(isBuilt(outDir(build)), 'the site is written').toBe(true);
      const listed = (readReport(outDir(build)).o4Modules ?? []).map((m) => m.name);
      expect(listed, 'the build report lists the module').toContain(madeUp.name);
    },
  );
});

// ---------------------------------------------------------------------------------------------
// Scenarios 5, 7, 8, 9 and 10: not built by the slice (pending).
// ---------------------------------------------------------------------------------------------

const foundationImport = (dir: string, file: string): string => {
  const from = path.dirname(path.join(dir, file));
  const to = path.join(repoRoot, 'packages/core/src/data/index.ts');
  return path.relative(from, to).split(path.sep).join('/');
};

const scenario5: Refused[] = [
  {
    id: '5-foundation-by-path',
    title: 'a module file that imports from a foundation folder by path',
    plant: (dir) => {
      const file = 'src/reaches-foundation.js';
      addFile(
        dir,
        file,
        `import * as foundation from '${foundationImport(dir, file)}';\n\nexport const reached = foundation;\n`,
      );
      return file;
    },
    judge: names(),
  },
  {
    id: '5-framework-inside',
    title: "a module file that imports from the inside of O3's framework",
    plant: writes(
      'src/reaches-framework-inside.js',
      `import { getConfig as inside } from '@openmrs/esm-framework/src/index';\n\nexport const reached = inside;\n`,
    ),
    judge: names(),
  },
  {
    id: '5-framework-part',
    title: "a module file that imports one of the framework's own parts (@openmrs/esm-api)",
    plant: writes(
      'src/reaches-framework-part.js',
      `import * as part from '@openmrs/esm-api';\n\nexport const reached = part;\n`,
    ),
    judge: names(),
  },
];

const scenario7: Refused[] = [
  {
    id: '7-eval',
    title: 'a module file with eval',
    plant: writes('src/runs-eval.js', `export function run(text) {\n  return eval(text);\n}\n`),
    judge: names('eval'),
  },
  {
    id: '7-new-function',
    title: 'a module file with new Function',
    plant: writes(
      'src/runs-new-function.js',
      `export function run(text) {\n  return new Function(text)();\n}\n`,
    ),
    judge: names('Function'),
  },
];

const scenario8: Refused[] = [
  {
    id: '8-clinical-imports-react',
    title: 'a file in src/clinical/ that imports React',
    plant: writes(
      'src/clinical/imports-react.js',
      `import React from 'react';\n\nexport function score(a, b) {\n  return React.version ? a + b : 0;\n}\n`,
    ),
    judge: names(),
  },
  {
    id: '8-clinical-imports-framework',
    title: 'a file in src/clinical/ that imports the framework',
    plant: writes(
      'src/clinical/imports-framework.js',
      `import { getConfig } from '@openmrs/esm-framework';\n\nexport function score(a, b) {\n  return getConfig ? a + b : 0;\n}\n`,
    ),
    judge: names(),
  },
  {
    id: '8-clinical-imports-data',
    title: 'a file in src/clinical/ that imports the data folder',
    plant: writes(
      'src/clinical/imports-data.js',
      `import * as data from '../data/session.js';\n\nexport function score(a, b) {\n  return data ? a + b : 0;\n}\n`,
    ),
    judge: names(),
  },
];

const scenario9: Refused[] = [
  {
    id: '9-no-contract',
    title: 'a module with no o4Contract',
    plant: (dir) => {
      expect(contractOf(dir), 'the made-up module names contract 1, as the interface says').toBe(1);
      setContract(dir, undefined);
      return 'package.json';
    },
    judge: names('o4Contract', /\b1\b/),
  },
  {
    id: '9-unsupported-contract',
    title: 'a module with a contract number the foundation does not support (2)',
    plant: (dir) => {
      setContract(dir, 2);
      return 'package.json';
    },
    judge: names('o4Contract', /\b1\b/),
  },
];

const scenario10: Refused[] = [
  ['imports-single-spa', 'single-spa'],
  ['draws-browser-router', 'BrowserRouter'],
  ['calls-push-state', 'pushState'],
  ['calls-push-state-bare', 'pushState'],
].map(([input, word]) => ({
  id: `10-${String(input)}`,
  title: `${String(input)} (the existing rule, for a module from outside)`,
  plant: writes(`src/${String(input)}.js`, lintInput(String(input))),
  judge: names(String(word)),
}));

for (const [scenario, title, cases] of [
  ['5', 'Reaching inside', scenario5],
  ['7', 'A string run as code', scenario7],
  ['8', 'Clinical logic that is not pure', scenario8],
  ['9', 'The contract number', scenario9],
  ['10', 'The existing rule still holds', scenario10],
] as const) {
  test.describe(`${scenario}. ${title}`, () => {
    for (const one of cases) {
      test(`${scenario}. refused: ${one.title}`, marks(one.id, '@quick'), async () => {
        await expectRefused(one);
      });
    }
  });
}
