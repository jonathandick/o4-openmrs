// Finding and fingerprinting the installed copies of O3's packages in the site's own
// node_modules, for scenario 2 of specs/site-build-first-experiment.md ("O3 untouched").
import { existsSync, readdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fingerprintTree, type FileFingerprint } from './commands.js';
import { readModuleList, siteDir, workDir } from './env.js';

/** Where the fingerprints taken before the first build are kept until the last scenario. */
export const o3PackagesBeforeFile = path.join(workDir, 'o3-packages-before-build.json');

/**
 * Every installed copy of the packages whose name passes `wanted`, at any depth under
 * `<projectDir>/node_modules`. Returns the real folders (links are followed).
 */
export function installedPackageDirs(
  projectDir: string,
  wanted: (name: string) => boolean,
): string[] {
  const found = new Set<string>();
  const visit = (nodeModules: string): void => {
    if (!existsSync(nodeModules)) return;
    for (const entry of readdirSync(nodeModules)) {
      if (entry.startsWith('.')) continue;
      const names = entry.startsWith('@')
        ? readdirSync(path.join(nodeModules, entry)).map((child) => `${entry}/${child}`)
        : [entry];
      for (const name of names) {
        const dir = path.join(nodeModules, name);
        if (wanted(name)) found.add(realpathSync(dir));
        visit(path.join(dir, 'node_modules'));
      }
    }
  };
  visit(path.join(projectDir, 'node_modules'));
  return [...found].sort();
}

/**
 * Every file of every installed copy of the modules in the site's list and of every
 * `@openmrs/*` package: "<package folder>/<file>" -> hash and size.
 */
export function fingerprintO3Packages(): Map<string, FileFingerprint> {
  const list = readModuleList();
  const dirs = installedPackageDirs(
    siteDir,
    (name) => name.startsWith('@openmrs/') || name in list,
  );
  if (dirs.length === 0) throw new Error(`No O3 packages are installed under ${siteDir}`);
  const all = new Map<string, FileFingerprint>();
  for (const dir of dirs) {
    for (const [file, fingerprint] of fingerprintTree(dir)) {
      all.set(`${path.relative(siteDir, dir)}/${file}`, fingerprint);
    }
  }
  return all;
}

export function saveFingerprints(file: string, fingerprints: Map<string, FileFingerprint>): void {
  writeFileSync(file, JSON.stringify([...fingerprints]));
}

export function loadFingerprints(file: string): Map<string, FileFingerprint> {
  return new Map(JSON.parse(readFileSync(file, 'utf8')) as [string, FileFingerprint][]);
}
