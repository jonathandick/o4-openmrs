// Scenario 1's "fresh clone": a new `git clone` of this repo at the commit that is checked
// out, in the scratch folder. The script is run there, and the files the scenarios change
// (4 and 5) are changed there, so the working copy is never touched and nothing that git
// ignores (installed packages, earlier builds) can help the build along.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { cloneDir, fixture, repoRoot, siteModulesFile } from './env.js';

export function git(args: string[], cwd: string): string {
  return execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
}

export function makeFreshClone(): { head: string; branch: string | null; uncommitted: string } {
  rmSync(cloneDir, { recursive: true, force: true });
  mkdirSync(path.dirname(cloneDir), { recursive: true });
  // A plain local clone: the commit and branch that are checked out, committed files only.
  git(['clone', '--quiet', '--no-hardlinks', repoRoot, cloneDir], repoRoot);
  const head = git(['rev-parse', 'HEAD'], cloneDir);
  const branchName = git(['rev-parse', '--abbrev-ref', 'HEAD'], cloneDir);
  const uncommitted = git(['status', '--porcelain'], repoRoot);
  return { head, branch: branchName === 'HEAD' ? null : branchName, uncommitted };
}

function cloneFile(relative: string): string {
  return path.join(cloneDir, relative);
}

/**
 * Scenario 4's "uncommitted change to a file of the site": the fixture module is added to
 * the site's module list, as a local folder. It also puts a text on screen that scenario 5
 * can change without touching O3's packages.
 */
export function addFixtureToSite(): void {
  const file = cloneFile(siteModulesFile);
  const list = JSON.parse(readFileSync(file, 'utf8')) as { modules: Record<string, string> };
  list.modules = { ...list.modules, [fixture.name]: fixture.pathFromSite };
  writeFileSync(file, `${JSON.stringify(list, null, 2)}\n`);
}

/** Scenario 5: change the text the fixture module shows. Exactly one place holds it. */
export function changeFixtureText(): void {
  const file = cloneFile(fixture.textFile);
  const source = readFileSync(file, 'utf8');
  const quoted = `'${fixture.text}'`;
  if (source.split(quoted).length !== 2) {
    throw new Error(
      `${fixture.textFile} should hold ${quoted} exactly once. The fixture has changed; this check must be brought in line.`,
    );
  }
  writeFileSync(file, source.replace(quoted, `'${fixture.changedText}'`));
}

/** Put both files back as committed. */
export function undoChanges(): void {
  git(['checkout', '--quiet', '--', siteModulesFile, fixture.textFile], cloneDir);
}

/** What git says is uncommitted in the clone ("" when nothing). */
export function cloneStatus(): string {
  return git(['status', '--porcelain'], cloneDir);
}
