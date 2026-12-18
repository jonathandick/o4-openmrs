// Copies of the made-up module, with made-up files added, for the build's refusals
// (specs/o4-modules.md, scenarios 5 to 10). The made-up module's folder is copied whole and never
// read or changed: the checks know of it only what "The slice's interface" states.
//
// A copy is put OUTSIDE the repo by default (in the system's temporary folder), because a module
// can live anywhere and planted fault 1 is "the build skips the rules for a module whose folder
// is outside this repo". A copy can also be put inside the repo, under test-results/.
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { madeUp, repoRoot, workDir } from './env.js';

export type Where = 'outside the repo' | 'inside the repo';

const made: string[] = [];

/** A fresh copy of the made-up module. Returns its folder (absolute). */
export function copyOfMadeUp(label: string, where: Where = 'outside the repo'): string {
  let parent: string;
  if (where === 'outside the repo') {
    parent = mkdtempSync(path.join(tmpdir(), `o4-modules-check-${label}-`));
    made.push(parent);
  } else {
    parent = path.join(workDir, 'inside', label);
    rmSync(parent, { recursive: true, force: true });
    mkdirSync(parent, { recursive: true });
  }
  const dir = path.join(parent, 'made-up-module');
  cpSync(madeUp.dir, dir, { recursive: true });
  const relative = path.relative(repoRoot, dir);
  const inside = !relative.startsWith('..') && !path.isAbsolute(relative);
  if (inside !== (where === 'inside the repo')) {
    throw new Error(`the copy for "${label}" is not ${where}: ${dir}`);
  }
  return dir;
}

/** Writes a made-up file into a module copy. `file` is from the module's folder. */
export function addFile(moduleDir: string, file: string, text: string): void {
  const full = path.join(moduleDir, ...file.split('/'));
  mkdirSync(path.dirname(full), { recursive: true });
  writeFileSync(full, text);
}

/** Sets the copy's `o4Contract` (rule 5), or removes it with `undefined`. */
export function setContract(moduleDir: string, value: unknown): void {
  const file = path.join(moduleDir, 'package.json');
  const raw = JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>;
  if (value === undefined) {
    delete raw['o4Contract'];
  } else {
    raw['o4Contract'] = value;
  }
  writeFileSync(file, `${JSON.stringify(raw, null, 2)}\n`);
}

/** The copy's `o4Contract`, as its package.json holds it. */
export function contractOf(moduleDir: string): unknown {
  const raw = JSON.parse(readFileSync(path.join(moduleDir, 'package.json'), 'utf8')) as Record<
    string,
    unknown
  >;
  return raw['o4Contract'];
}

/** Removes every copy made outside the repo by this process. */
export function removeCopies(): void {
  for (const dir of made.splice(0)) rmSync(dir, { recursive: true, force: true });
}
