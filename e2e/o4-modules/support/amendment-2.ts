// What amendment 2 of specs/o4-modules.md adds to the made-up module's copies, and how the checks
// read what the build and `check:module` say about it. Every fact here comes from the amendment's
// text and the interfaces the spec already states; the build's code, the lint setting's insides
// and scripts/check-module.sh were not read.
//
// The made-up module's own folder is never changed (scenarios 22, 28, 30 and 41 are about it as it
// stands). What a copy gains is kept in harness/fixtures/o4-module-made-up-amendment-2/, one folder
// for each kind of copy the amendment names ("a second test file written for Node's own runner; a
// TypeScript copy whose screen uses O3's framework; a mocked copy"), and one for the copy of
// scenarios 26 and 27, which brings its own browser settings.
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';
import { assemble, type Ran } from '../../site/support/commands.js';
import { buildsDir, type ModuleBuild } from './build.js';
import { fullSiteArg, o4PackageOption, repoRoot, workDir } from './env.js';
import { copyOfMadeUp, type Where } from './module.js';
import type { PartLine } from './test-backend.js';

/** What amendment 2 adds to the made-up module's copies (the fixture's folder). */
export const amendment2Dir = path.join(repoRoot, 'harness/fixtures/o4-module-made-up-amendment-2');

export type Kit = 'node-tests' | 'browser-settings' | 'typed' | 'mocked';

/**
 * The kits whose files are TypeScript are kept here, not in the fixture folder, so that the repo's
 * own lint and type check (which read every .ts file of the repo) do not take them for its own.
 */
const inlineKits: Partial<Record<Kit, Record<string, string>>> = {
  'node-tests': {
    'checks/age.test.mts':
      "// A test file of the made-up module written for Node's own test runner (amendment 2 of\n// specs/o4-modules.md, scenario 23). It holds exactly two tests. Put into a copy of the made-up\n// module by e2e/o4-modules/support/amendment-2.ts. Synthetic dates only.\nimport assert from 'node:assert/strict';\nimport { describe, test } from 'node:test';\nimport { ageInYears } from '../src/clinical/age.js';\n\ndescribe('ageInYears, run by Node own test runner', () => {\n  test('counts a made-up birthday of 1990-02-10 as 36 on 2026-02-10', () => {\n    assert.equal(ageInYears('1990-02-10', new Date(2026, 1, 10)), 36);\n  });\n\n  test('counts a made-up birthday of 1990-02-10 as 35 on 2026-02-09', () => {\n    assert.equal(ageInYears('1990-02-10', new Date(2026, 1, 9)), 35);\n  });\n});\n",
  },
  typed: {
    'src/typed/label.ts':
      "// A TypeScript file of the made-up module (amendment 2 of specs/o4-modules.md, scenarios 29 and\n// 31): a function of the module's that takes text. Synthetic content only.\nexport function labelFor(name: string): string {\n  return `Made-up module: ${name}`;\n}\n",
    'src/typed/typed-screen.ts':
      "// A TypeScript screen of the made-up module that uses O3's framework (amendment 2 of\n// specs/o4-modules.md, scenario 29), so that O3's own files are read by the type check on the way.\n// Written without JSX, so that it does not lean on how the type check is told to read JSX.\nimport { createElement, type ReactElement } from 'react';\nimport { useConfig } from '@openmrs/esm-framework';\nimport { labelFor } from './label.js';\n\ninterface MadeUpSettings {\n  madeUpSetting?: string;\n}\n\nexport function TypedScreen(): ReactElement {\n  const settings = useConfig<MadeUpSettings>();\n  return createElement(\n    'p',\n    { 'data-made-up-module-typed': '' },\n    labelFor(settings.madeUpSetting ?? 'no setting'),\n  );\n}\n",
  },
};

/** Files of a kit's folder that describe the copy and are not put into it. */
const notCopied = new Set(['o4Check.json', 'o4Mocked.json']);

/** Reads and changes a copy's package.json. */
export function editPackage(
  moduleDir: string,
  change: (raw: Record<string, unknown>) => void,
): void {
  const file = path.join(moduleDir, 'package.json');
  const raw = JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>;
  change(raw);
  writeFileSync(file, `${JSON.stringify(raw, null, 2)}\n`);
}

export function packageOf(moduleDir: string): Record<string, unknown> {
  return JSON.parse(readFileSync(path.join(moduleDir, 'package.json'), 'utf8')) as Record<
    string,
    unknown
  >;
}

/**
 * Puts a kit's files into a module copy: an inline kit's texts, or a fixture folder's files
 * (o4Check.json and o4Mocked.json go into package.json).
 */
export function putKit(moduleDir: string, kit: Kit): void {
  const inline = inlineKits[kit];
  if (inline !== undefined) {
    for (const [file, text] of Object.entries(inline)) {
      const full = path.join(moduleDir, ...file.split('/'));
      mkdirSync(path.dirname(full), { recursive: true });
      writeFileSync(full, text);
    }
    return;
  }
  const from = path.join(amendment2Dir, kit);
  for (const entry of readdirSync(from)) {
    if (notCopied.has(entry)) continue;
    cpSync(path.join(from, entry), path.join(moduleDir, entry), { recursive: true });
  }
  const check = path.join(from, 'o4Check.json');
  if (existsSync(check)) {
    const o4Check = JSON.parse(readFileSync(check, 'utf8')) as unknown;
    editPackage(moduleDir, (raw) => {
      raw['o4Check'] = o4Check;
    });
  }
  const mocked = path.join(from, 'o4Mocked.json');
  if (existsSync(mocked)) {
    const { o4Mocked } = JSON.parse(readFileSync(mocked, 'utf8')) as { o4Mocked: string };
    editPackage(moduleDir, (raw) => {
      raw['o4Mocked'] = o4Mocked;
    });
  }
}

/** A fresh copy of the made-up module with a kit put in. */
export function copyWithKit(label: string, kit: Kit, where: Where = 'outside the repo'): string {
  const dir = copyOfMadeUp(label, where);
  putKit(dir, kit);
  return dir;
}

// ---------------------------------------------------------------------------------------------
// The kits' facts, as their files hold them.
// ---------------------------------------------------------------------------------------------

/** Scenario 23: the Node test file, and how many tests each runner has in the copy. */
export const nodeTestFile = 'checks/age.test.mts';
export const nodeTestCount = 2;
/** The made-up module's own Vitest file (src/clinical/age.test.js) holds three tests. */
export const vitestTestCount = 3;
/** The names of the Node test file's two tests. */
export const nodeTestNames = [
  'counts a made-up birthday of 1990-02-10 as 36 on 2026-02-10',
  'counts a made-up birthday of 1990-02-10 as 35 on 2026-02-09',
] as const;

/** Scenarios 26 and 27. */
export const browserSettingsFile = 'browser-settings.mjs';
export const browserKitSetUp = 'test-backend/session.mjs';
export const timeZoneScenario =
  'the module scenario runs in the time zone its own browser settings give';
export const namesScenario = 'the module scenario reaches the backend by O4_BACKEND_URL as given';
/** The made-up module's own browser scenario, which needs the foundation's login. */
export const madeUpScenarioFile = 'scenarios/screen.scenario.js';

/** Scenarios 29 and 31. */
export const typedFiles = ['src/typed/label.ts', 'src/typed/typed-screen.ts'] as const;

/** Scenarios 38 to 42: the sentence the mocked copy declares. */
export const mockedSentence = (
  JSON.parse(readFileSync(path.join(amendment2Dir, 'mocked', 'o4Mocked.json'), 'utf8')) as {
    o4Mocked: string;
  }
).o4Mocked;
export const mockFolder = 'src/data/mock';

// ---------------------------------------------------------------------------------------------
// A site that allows mocked modules (rule 23: `"allowMocked": true` in a site's module list).
// ---------------------------------------------------------------------------------------------

/** The full site's module list (sites/reference-48/modules.json). */
const siteModuleList = path.join(repoRoot, fullSiteArg, 'modules.json');

/**
 * The full site's module list with `"allowMocked": true` added and nothing else changed, written
 * inside the repo (test-results/). The build is given it by its own option for a site's module
 * list, `--modules <file>` (`o4-assemble build --site <dir> [--modules <file>]`), with the full
 * site, so that the site is the full site in everything but this one line.
 */
export function moduleListAllowingMocked(): string {
  const file = path.join(workDir, 'module-lists', 'allows-mocked.json');
  const list = JSON.parse(readFileSync(siteModuleList, 'utf8')) as Record<string, unknown>;
  list['allowMocked'] = true;
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(list, null, 2)}\n`);
  return file;
}

/** What the full site's own module list says of mocked modules (it must not allow them). */
export function fullSiteAllowsMocked(): unknown {
  const list = JSON.parse(readFileSync(siteModuleList, 'utf8')) as Record<string, unknown>;
  return list['allowMocked'];
}

/** `o4-assemble build --site sites/reference-48 --modules <file> --out <dir> --o4-package ...` */
export function runBuildWithList(
  build: ModuleBuild,
  moduleList: string,
  timeoutMs = 15 * 60_000,
): Promise<Ran> {
  const out = path.join(buildsDir, build.name);
  rmSync(out, { recursive: true, force: true });
  const args = ['build', '--site', fullSiteArg, '--modules', moduleList, '--out', out];
  for (const [name, dir] of Object.entries(build.modules)) {
    args.push(o4PackageOption, `${name}=${dir}`);
  }
  return assemble(args, { timeoutMs });
}

// ---------------------------------------------------------------------------------------------
// Reading check:module's output.
// ---------------------------------------------------------------------------------------------

/** The amendment's name for the type check's part (rule 20: `A part, "the type check"`). */
export const typeCheckPart = 'the type check';

/**
 * The account (rule 19: "At the end, an account"): every line after the result (`passed` or `RED`)
 * of the part that started last. So the end table, if its lines carry no part line of their own,
 * is read as part of it; the account is looked in for words, never matched whole.
 */
export function accountOf(output: string, lines: PartLine[]): string[] {
  const all = output.split('\n');
  const started = lines.filter((l) => l.said === 'running');
  const last = started.at(-1);
  if (last === undefined) return all;
  const ended = lines.find((l) => l.part === last.part && l.said !== 'running' && l.at > last.at);
  return all.slice((ended?.at ?? last.at) + 1);
}

/** The lines that hold every one of the patterns. */
export function linesWith(lines: string[], ...patterns: RegExp[]): string[] {
  return lines.filter((line) => patterns.every((p) => p.test(line)));
}

/** "N tests" (or "1 test") right after a runner's name, before the next `;` or the line's end. */
export function testsAfter(line: string, runner: RegExp): number[] {
  const found: number[] = [];
  const source = new RegExp(`${runner.source}[^;\\n]*?\\b(\\d+) tests?\\b`, 'gi');
  for (const match of line.matchAll(source)) {
    const n = match.at(-1);
    if (n !== undefined) found.push(Number(n));
  }
  return found;
}

export const vitestWord = /vitest/;
export const nodeWord = /\bnode\b/;
