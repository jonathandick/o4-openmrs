// The made-up module with its test-backend/ folder (specs/o4-modules.md, amendment 1: "The
// made-up module gains a test-backend/ folder: a set-up script that adds one made-up thing to the
// Docker backend, and a site settings file with one setting, which its screen shows").
//
// The made-up module's own folder (harness/fixtures/o4-module-made-up) stays WITHOUT the folder
// and without `o4Check`: it is scenario 22's module, and every check written before the amendment
// copies it. What the amendment adds is kept beside it, in
// harness/fixtures/o4-module-made-up-test-backend/, and put into a copy here. Put into the made-up
// module itself, the set-up script (which calls fetch) would turn every earlier check red until
// the builder's work is in.
import { spawnSync } from 'node:child_process';
import { cpSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { tail } from '../../site/support/commands.js';
import { madeUp, repoRoot } from './env.js';
import { copyOfMadeUp, type Where } from './module.js';

/** What the amendment adds to the made-up module (the fixture's folder). */
export const testBackendDir = path.join(
  repoRoot,
  'harness/fixtures/o4-module-made-up-test-backend',
);

/** The fixture's set-up script and settings file, from the module's folder. */
export const setUpFile = 'test-backend/set-up.mjs';
export const settingsFile = 'test-backend/site-settings.json';

/** The fixture's `o4Check` (rule 12), as harness/fixtures/o4-module-made-up-test-backend/o4Check.json holds it. */
export const o4Check = JSON.parse(
  readFileSync(path.join(testBackendDir, 'o4Check.json'), 'utf8'),
) as {
  setUp: string;
  siteSettings: string;
};

/** The made-up thing the set-up adds: an encounter type, looked up by this name. */
export const thingName = 'O4 made-up module: made-up encounter type';

/** The setting the site settings file gives, and the module's own value when it gives none. */
export const settingName = 'madeUpSetting';
export const settingAsShipped = 'the made-up setting as shipped';
export const settingAsSiteSetsIt = (
  JSON.parse(readFileSync(path.join(testBackendDir, settingsFile), 'utf8')) as Record<
    string,
    Record<string, string>
  >
)[madeUp.name]?.[settingName];

/** Words found only in the set-up script: they may not reach a built site (rule 11). */
export const setUpMarker = 'made-up module test-backend set-up script';

/** The titles of the module's browser scenarios that need the set-up and the settings. */
export const thingScenario = 'the module screen finds the made-up thing its set-up script adds';
export const settingScenario = 'the module screen shows the setting its site settings file gives';

/** The text of the fixture's set-up script. */
export const setUpText = (): string => readFileSync(path.join(testBackendDir, setUpFile), 'utf8');

/** Sets the copy's `o4Check`, or removes it with `undefined`. */
export function setO4Check(moduleDir: string, value: unknown): void {
  const file = path.join(moduleDir, 'package.json');
  const raw = JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>;
  if (value === undefined) {
    delete raw['o4Check'];
  } else {
    raw['o4Check'] = value;
  }
  writeFileSync(file, `${JSON.stringify(raw, null, 2)}\n`);
}

/**
 * A fresh copy of the made-up module with what the amendment adds: its test-backend/ folder, the
 * browser scenarios that need it, and `o4Check` naming both files.
 */
export function copyWithTestBackend(label: string, where: Where = 'outside the repo'): string {
  const dir = copyOfMadeUp(label, where);
  for (const folder of ['test-backend', 'scenarios']) {
    cpSync(path.join(testBackendDir, folder), path.join(dir, folder), { recursive: true });
  }
  setO4Check(dir, o4Check);
  return dir;
}

/** The lint setting of scenario 11 (packages/assemble/o4-module-lint.config.mjs), in a folder. */
const lintConfig = path.join(repoRoot, 'packages/assemble/o4-module-lint.config.mjs');
const eslintBin = path.join(repoRoot, 'node_modules/.bin/eslint');

export interface Linted {
  code: number | null;
  /** Errors by file, from the module's folder, with forward slashes. Files with none are left out. */
  errors: Map<string, string[]>;
  said: string;
}

/** The interface's direct command, run in the module's folder, with ESLint's JSON report. */
export function lintIn(moduleDir: string): Linted {
  const ran = spawnSync(eslintBin, ['--config', lintConfig, '--format', 'json', '.'], {
    cwd: moduleDir,
    encoding: 'utf8',
    timeout: 5 * 60_000,
  });
  // ESLint's JSON report holds each file's text; only its errors (below) and stderr are shown.
  const said = `exit code ${String(ran.status)}:\n${tail(ran.stderr, 40)}`;
  let results: { filePath: string; messages: { severity: number; message: string }[] }[];
  try {
    results = JSON.parse(ran.stdout) as typeof results;
  } catch {
    throw new Error(`ESLint gave no JSON report\n${said}`);
  }
  const errors = new Map<string, string[]>();
  for (const result of results) {
    const found = result.messages.filter((m) => m.severity === 2).map((m) => m.message);
    if (found.length === 0) continue;
    errors.set(path.relative(moduleDir, result.filePath).split(path.sep).join('/'), found);
  }
  const lines = [...errors].map(([file, messages]) => `${file}: ${messages.join(' | ')}`);
  return {
    code: ran.status,
    errors,
    said: `the errors:\n${lines.join('\n') || '(none)'}\n${said}`,
  };
}

/** The five parts of `check:module`, in the builder's interface's words and order. */
export const fiveParts = [
  'the rules',
  'the build',
  'the smoke test',
  "the module's tests",
  "the module's browser scenarios",
] as const;

export interface PartLine {
  part: string;
  said: 'running' | 'passed' | 'RED';
  /** The line's place in the output, counted in lines. */
  at: number;
}

/** Every `check:module: <part>: running|passed|RED` line, in order (the builder's interface). */
export function partLines(output: string): PartLine[] {
  const found: PartLine[] = [];
  output.split('\n').forEach((line, at) => {
    const match = /check:module: (.+?): (running|passed|RED)\b/.exec(line);
    if (match?.[1] !== undefined && match[2] !== undefined) {
      found.push({ part: match[1], said: match[2] as PartLine['said'], at });
    }
  });
  return found;
}

/** The parts named in the output that are not one of the five. */
export function otherParts(lines: PartLine[]): string[] {
  return [
    ...new Set(
      lines.map((l) => l.part).filter((part) => !(fiveParts as readonly string[]).includes(part)),
    ),
  ];
}

/** The first line at which `part` said `said`; -1 when it never did. */
export function firstAt(lines: PartLine[], part: string, said: PartLine['said']): number {
  return lines.find((l) => l.part === part && l.said === said)?.at ?? -1;
}

/**
 * Amendment 3's part (rule 30: `check:module` gains a part, "in O3"). The checks
 * 18 (both), 20, 22 and 28 leave this one name, and no other, out where they say which parts may
 * be named: the project owner's yes of 24 Dec 2026 (the decisions record).
 */
export const inO3Part = 'in O3';

/** The amendment's own word for the part: "the set-up". */
export const setUpWord = /set[- ]?up/i;
