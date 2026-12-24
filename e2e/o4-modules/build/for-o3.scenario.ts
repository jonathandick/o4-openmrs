// specs/o4-modules.md, amendment 3, scenarios 47 to 51: the command that makes a module's O3
// version, `npm run module:for-o3 -- <folder> --out <folder>`. Moment 1 (the amendment's check
// plan: "The new command and O3's `assemble` on made-up module files. No backend").
//
// Written on 24 Dec 2026 by a checks session from the amendment's text and the interfaces the spec
// already states. Nothing of the amendment was built, so there was no code to read. README,
// "Readings" 32 onwards, says where the text could be read two ways and which way was taken.
//
// Every run is on a copy of the made-up module outside the repo, and --out names a new, empty
// folder outside the repo and outside the module.
import { existsSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import semver from 'semver';
import { differences, fingerprintTree, type Ran } from '../../site/support/commands.js';
import { copyWithKit, mockedSentence, packageOf } from '../support/amendment-2.js';
import {
  allowMockedOption,
  assembleWithO3,
  moduleForO3,
  needsOf,
  newOutFolder,
  onePackageFile,
  packageFiles,
  pinnedFramework,
  readImportMap,
  readRoutesRegistry,
  removeOutFolders,
  saidByRun,
  unpack,
} from '../support/amendment-3.js';
import { backendRefusal } from '../support/build.js';
import { madeUp } from '../support/env.js';
import { marks } from '../support/marks.js';
import { addFile, copyOfMadeUp, removeCopies, setContract } from '../support/module.js';
import { copyWithTestBackend, settingAsSiteSetsIt, setUpMarker } from '../support/test-backend.js';

test.afterAll(() => {
  removeCopies();
  removeOutFolders();
});

/** Runs the command, which must pass, and gives the package file it wrote. */
async function made(folder: string, label: string, more: string[] = []): Promise<string> {
  const out = newOutFolder(label);
  const ran = await moduleForO3(folder, out, more);
  expect(ran.code, `the module's O3 version is made\n${saidByRun(ran)}`).toBe(0);
  return onePackageFile(out, ran);
}

/** Runs the command, which must refuse the module: it ends by itself, red, and writes no package. */
async function refused(folder: string, label: string): Promise<Ran> {
  const out = newOutFolder(label);
  const ran = await moduleForO3(folder, out);
  expect(ran.code, `the command fails\n${saidByRun(ran)}`).not.toBe(0);
  expect(ran.code, `the command ends by itself\n${saidByRun(ran)}`).not.toBeNull();
  expect(packageFiles(out), 'no package is written').toEqual([]);
  return ran;
}

/** A line of the output that holds every one of the words. */
const lineWith = (ran: Ran, ...words: string[]): boolean =>
  ran.output.split('\n').some((line) => words.every((word) => line.includes(word)));

// ---------------------------------------------------------------------------------------------
// 47. O3's own tool takes it.
// ---------------------------------------------------------------------------------------------

test(
  '47. openmrs assemble, given the package file, exits 0 and puts the module in the import map and the routes registry it writes, with its page and its piece',
  marks('47-assemble-takes-it', '@quick'),
  async () => {
    const packageFile = await made(copyOfMadeUp('47-assemble'), '47');
    const { ran, dir } = await assembleWithO3(madeUp.name, packageFile);
    expect(ran.code, `openmrs assemble exits 0\n${saidByRun(ran)}`).toBe(0);
    const address = readImportMap(dir).imports[madeUp.name];
    expect(address, 'the import map names the module').toBeDefined();
    expect(
      existsSync(path.join(dir, address ?? '')),
      `the file the import map names is there: ${String(address)}`,
    ).toBe(true);
    const routes = readRoutesRegistry(dir).routes[madeUp.name];
    expect(routes, 'the routes registry names the module').toBeDefined();
    // Rule 27: "everything the module declares: its pages at the same addresses, its pieces".
    expect(routes?.pages ?? [], 'the routes registry holds its one page').toHaveLength(1);
    expect(
      (routes?.extensions ?? []).map(({ name, slot }) => ({ name, slot })),
      'and its one piece, in its slot',
    ).toEqual([{ name: madeUp.piece.name, slot: madeUp.piece.slot }]);
  },
);

// ---------------------------------------------------------------------------------------------
// 48. The module is untouched.
// ---------------------------------------------------------------------------------------------

test(
  "48. after the command, every file in the module's folder is as it was, and no file has been added",
  marks('48-untouched', '@quick'),
  async () => {
    const dir = copyWithTestBackend('48-untouched');
    const before = fingerprintTree(dir);
    expect(before.size, 'the copy has files').toBeGreaterThan(0);
    await made(dir, '48');
    expect(
      differences(before, fingerprintTree(dir)),
      "what changed in the module's folder",
    ).toEqual([]);
  },
);

// ---------------------------------------------------------------------------------------------
// 49. It stands alone.
// ---------------------------------------------------------------------------------------------

test(
  '49. the package file names no package of the foundation among what it needs, names the framework version, and holds no file from test-backend/ and no check file',
  marks('49-stands-alone', '@quick'),
  async () => {
    const dir = copyWithTestBackend('49-stands-alone');
    addFile(
      dir,
      'checks/made-up.spec.js',
      "// Made up by the check of scenario 49.\nthrow new Error('a check file of the made-up module');\n",
    );
    const { files, manifest, read } = unpack(await made(dir, '49'));

    const needs = needsOf(manifest);
    expect(
      [...needs.keys()].filter((name) => name.startsWith('@o4/')),
      'what the package needs, of the foundation',
    ).toEqual([]);

    const framework = needs.get('@openmrs/esm-framework');
    expect(framework, 'the package names the framework among what it needs').toBeDefined();
    const range = framework ?? '';
    const major = semver.major(pinnedFramework);
    expect(
      semver.satisfies(pinnedFramework, range),
      `the version it names (${range}) takes the pinned framework, ${pinnedFramework}`,
    ).toBe(true);
    for (const other of [`${String(major - 1)}.0.0`, `${String(major + 1)}.0.0`]) {
      expect(
        semver.satisfies(other, range),
        `the version it names (${range}) does not take ${other}, which is not promised`,
      ).toBe(false);
    }

    expect(
      files.filter((file) => file.split('/').includes('test-backend')),
      'files from test-backend/',
    ).toEqual([]);
    expect(
      files.filter((file) => /\.(test|spec|scenario)\.[^/]+$/.test(file)),
      'check files',
    ).toEqual([]);
    // Nor what is in them, under another name (as scenario 14 asks of a built site).
    expect(settingAsSiteSetsIt, 'the settings file gives a value').toBeDefined();
    for (const words of [
      setUpMarker,
      settingAsSiteSetsIt ?? '',
      'a check file of the made-up module',
    ]) {
      expect(
        files.filter((file) => read(file).includes(words)),
        `files that hold "${words}"`,
      ).toEqual([]);
    }
  },
);

// ---------------------------------------------------------------------------------------------
// 50. A broken rule stops it.
// ---------------------------------------------------------------------------------------------

test.describe('50. A broken rule stops it', () => {
  test(
    "50. refused: a copy whose screen calls the backend; the message names the file and the fault, as the build's does, and no package is written",
    marks('50-screen-calls-backend', '@quick'),
    async () => {
      const dir = copyOfMadeUp('50-screen');
      const file = 'src/screen-calls-fetch.js';
      addFile(
        dir,
        file,
        "export function load() {\n  return fetch('/openmrs/ws/rest/v1/session');\n}\n",
      );
      const ran = await refused(dir, '50-screen');
      expect(ran.output, `the build's own words for it\n${saidByRun(ran)}`).toContain(
        backendRefusal(madeUp.name, file, 'fetch'),
      );
    },
  );

  // Rule 26: "It applies the contract's rules first and stops if any is broken." One of each other
  // kind: a rule on what a file does, a rule on where an import goes, the contract number.
  const others = [
    {
      id: '50-eval',
      title: 'a file with eval',
      file: 'src/runs-a-string.js',
      word: 'eval',
      plant: (dir: string, file: string) => {
        addFile(dir, file, "export const two = () => eval('1 + 1');\n");
      },
    },
    {
      id: '50-imports-test-backend',
      title: 'a screen file that imports from test-backend/',
      file: 'src/uses-test-backend.js',
      word: 'test-backend',
      plant: (dir: string, file: string) => {
        addFile(dir, 'test-backend/words.js', "export const words = 'made up';\n");
        addFile(dir, file, "export { words } from '../test-backend/words.js';\n");
      },
    },
    {
      id: '50-contract-number',
      title: 'a contract number the foundation does not support (2)',
      file: 'package.json',
      word: 'o4Contract',
      plant: (dir: string) => {
        setContract(dir, 2);
      },
    },
  ] as const;

  for (const one of others) {
    test(
      `50. refused, by rule 26: ${one.title}; the message names the module, the file and the fault, and no package is written`,
      marks(one.id, '@quick'),
      async () => {
        const dir = copyOfMadeUp(one.id);
        one.plant(dir, one.file);
        const ran = await refused(dir, one.id);
        expect(
          lineWith(ran, `${madeUp.name}: ${one.file}: `, one.word),
          `a line names the module, ${one.file} and ${one.word}\n${saidByRun(ran)}`,
        ).toBe(true);
      },
    );
  }
});

// ---------------------------------------------------------------------------------------------
// 51. A mocked module is refused, then marked.
// ---------------------------------------------------------------------------------------------

test.describe('51. A mocked module is refused, then marked', () => {
  test(
    '51. refused: a copy that declares o4Mocked; the message says it is mocked and what to add, and no package is written',
    marks('51-mocked-refused', '@quick'),
    async () => {
      const dir = copyWithKit('51-refused', 'mocked');
      expect(packageOf(dir)['o4Mocked'], 'the copy declares it is mocked').toBe(mockedSentence);
      const ran = await refused(dir, '51-refused');
      expect(ran.output, `the message says what to add\n${saidByRun(ran)}`).toContain(
        allowMockedOption,
      );
      expect(
        ran.output.replaceAll(allowMockedOption, ''),
        `the message says it is mocked\n${saidByRun(ran)}`,
      ).toMatch(/\bmocked\b/i);
    },
  );

  test(
    `51. with ${allowMockedOption}, one is made, and its version number ends in -mocked`,
    marks('51-mocked-allowed', '@quick'),
    async () => {
      const dir = copyWithKit('51-allowed', 'mocked');
      const { manifest } = unpack(await made(dir, '51-allowed', [allowMockedOption]));
      const version = String(manifest['version']);
      expect(version, 'its version number').toMatch(/-mocked$/);
      // O3's own tool refuses a package whose version is not a valid one.
      expect(semver.valid(version), `${version} is a version number`).toBe(version);
    },
  );

  test(
    '51. the made-up module as it stands, which is not mocked, is not marked as mocked',
    marks('51-not-mocked', '@quick'),
    async () => {
      const { manifest } = unpack(await made(copyOfMadeUp('51-not-mocked'), '51-not-mocked'));
      expect(String(manifest['version']), 'its version number').not.toMatch(/mocked/);
    },
  );
});
