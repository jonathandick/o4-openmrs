// The seam (specs/o4-seam.md): how every site is built.
//
// Three names are pointed at O4's package `packages/seam`:
//   @openmrs/esm-framework   (exactly that name, which is what every module imports) -> the door
//   single-spa               -> "go to", and nothing else
//   single-spa-react         -> the plain React wrapper
//   single-spa-react/parcel  -> the helper O3's workspaces start from
// And each REPLACED FILE of an O3 package is taken from O4 instead. No O3 file is edited.
//
// Two pins (rule 6), both read from the one list in the repo, `packages/seam/seam.json`:
//   - each replaced file is pinned by its contents: the O3 file as installed must have exactly
//     the fingerprint on the list, or the build stops and names the file;
//   - the door is pinned to the framework's version: a site with another version stops the
//     build, naming the version found and the one the seam was made for.
// The checks here read the disk and nothing else; they run before anything is compiled.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type { OwnedPackage } from './checks.ts';
import { readPackageJson } from './site.ts';
import { copyPackage, entryOf } from './standins.ts';

export const seamDir = path.resolve(import.meta.dirname, '..', '..', 'seam');
export const seamListName = 'seam.json';

/** One line of the list: a file of an O3 package that O4's version stands in for. */
export interface ReplacedFile {
  package: string;
  version: string;
  /** The file, from the package's own folder, with forward slashes. */
  file: string;
  /** The SHA-256 of the O3 file's contents, in hex. */
  sha256: string;
  /** Which file of `packages/seam` is taken instead: a key of its package.json "exports". */
  with: string;
}

export interface SeamList {
  madeFor: { package: string; version: string };
  /** The framework names O4 answers itself; every other name is passed through to O3. */
  doorAnswers: string[];
  replacedFiles: ReplacedFile[];
}

/** The build report's `seam` entry. */
export interface SeamReport {
  /** The version of O3's framework the seam was made for. */
  frameworkVersion: string;
  doorAnswers: string[];
  replacedFiles: { package: string; version: string; file: string; sha256: string }[];
}

export function readSeamList(dir: string = seamDir): SeamList {
  return JSON.parse(readFileSync(path.join(dir, seamListName), 'utf8')) as SeamList;
}

export const fingerprint = (contents: Buffer | string): string =>
  createHash('sha256').update(contents).digest('hex');

/**
 * The two pins. `folderOf` gives the folder a package is installed in for the site, or
 * undefined when it is not installed. Returns one sentence for each thing that is wrong.
 */
export function seamRefusals(
  list: SeamList,
  folderOf: (name: string) => string | undefined,
): string[] {
  const problems: string[] = [];
  const versionOf = (dir: string): string => readPackageJson(dir).version;
  const framework = folderOf(list.madeFor.package);
  if (framework === undefined) {
    problems.push(
      `the seam was made for ${list.madeFor.package} ${list.madeFor.version}, and the site has no ${list.madeFor.package} installed`,
    );
  } else if (versionOf(framework) !== list.madeFor.version) {
    problems.push(
      `the site has ${list.madeFor.package} ${versionOf(framework)}, and the seam was made for ${list.madeFor.version}. ` +
        `Go through the door and every replaced file (packages/seam/${seamListName}) for the new version first`,
    );
  }
  for (const entry of list.replacedFiles) {
    const named = `${entry.package}/${entry.file}`;
    const dir = folderOf(entry.package);
    if (dir === undefined) {
      problems.push(`replaced file ${named}: the site has no ${entry.package} installed`);
      continue;
    }
    const found = versionOf(dir);
    if (found !== entry.version) {
      problems.push(
        `replaced file ${named}: the site has ${entry.package} ${found}, and O4's version of the file was made for ${entry.version}`,
      );
      continue;
    }
    const file = path.join(dir, ...entry.file.split('/'));
    if (!existsSync(file)) {
      problems.push(
        `replaced file ${named}: ${entry.package} ${found} has no such file, so there is nothing for O4's version to stand in for`,
      );
      continue;
    }
    const is = fingerprint(readFileSync(file));
    if (is !== entry.sha256) {
      problems.push(
        `replaced file ${named}: the file O3 published in ${entry.package} ${found} is not the one O4's version was made for ` +
          `(fingerprint ${is}, expected ${entry.sha256}). Compare the two and bring packages/seam up to date first`,
      );
    }
  }
  return problems;
}

export interface SeamPlan {
  door: string;
  aliases: Record<string, string>;
  /** O3 files taken from O4 instead: a test of the file's full path, and O4's file. */
  replacements: { file: RegExp; with: string }[];
  owned: OwnedPackage[];
  folders: { dir: string; name: string; version: string }[];
  report: SeamReport;
  log: string[];
}

const escaped = (text: string): string => text.replace(/[|\\{}()[\]^$+*?.]/g, '\\$&');

/** Matches the file in any installed copy of the package, on any system's path separators. */
export function pathTest(entry: Pick<ReplacedFile, 'package' | 'file'>): RegExp {
  const parts = [...entry.package.split('/'), ...entry.file.split('/')].map(escaped);
  return new RegExp(`[\\\\/]${parts.join('[\\\\/]')}$`);
}

export function planSeam(workDir: string, list: SeamList = readSeamList()): SeamPlan {
  const dir = path.join(workDir, 'seam');
  copyPackage(seamDir, dir);
  const pkg = readPackageJson(dir);
  return {
    door: entryOf(dir, '.'),
    aliases: {
      'single-spa$': entryOf(dir, './single-spa'),
      'single-spa-react$': entryOf(dir, './single-spa-react'),
      'single-spa-react/parcel$': entryOf(dir, './parcel'),
    },
    replacements: list.replacedFiles.map((entry) => ({
      file: pathTest(entry),
      with: entryOf(dir, entry.with),
    })),
    owned: [
      {
        name: pkg.name,
        dir,
        kind: 'library',
        declared: new Set(Object.keys(pkg.peerDependencies)),
        listed: new Set(),
      },
    ],
    folders: [{ dir, name: pkg.name, version: pkg.version }],
    report: {
      frameworkVersion: list.madeFor.version,
      doorAnswers: [...list.doorAnswers].sort((a, b) => a.localeCompare(b, 'en')),
      replacedFiles: list.replacedFiles.map((entry) => ({
        package: entry.package,
        version: entry.version,
        file: entry.file,
        sha256: entry.sha256,
      })),
    },
    log: [
      `o4-assemble: the seam (made for ${list.madeFor.package} ${list.madeFor.version}): the modules' framework import is answered by O4's door;`,
      "  single-spa and single-spa-react by O4's slim answers;",
      ...list.replacedFiles.map(
        (entry) =>
          `  ${entry.package}/${entry.file} is left out, and O4's version is taken instead`,
      ),
    ],
  };
}
