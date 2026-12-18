// Where things are, and reading files from the repo, for the checks of
// specs/prefilled-test-backend.md.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { parseManifest, type BackendManifest } from './manifest.js';
import { isDockerfilePath, isUnderNodeModules, isYamlPath, type RepoFile } from './pins.js';

export const repoRoot = path.resolve(import.meta.dirname, '..', '..', '..');

/** The compose file that starts the pair, and the manifest, as committed in the repo. */
export const defaultComposeFile = 'openmrs/docker-compose.yml';
export const defaultManifest = 'harness/backend-images/manifest.json';

/** An environment variable's value, or the fallback when it is unset or empty (as in bash). */
export function envOr(name: string, fallback: string): string {
  const value = process.env[name];
  return value === undefined || value === '' ? fallback : value;
}

/**
 * Every file git tracks that could be a compose file or a Dockerfile (YAML files and files
 * named like a Dockerfile), outside node_modules, with its contents. Needs git, nothing else.
 */
export function trackedImageFiles(): RepoFile[] {
  const listed = execFileSync('git', ['ls-files', '-z'], {
    cwd: repoRoot,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  return listed
    .split('\0')
    .filter((file) => file !== '' && !isUnderNodeModules(file))
    .filter((file) => isYamlPath(file) || isDockerfilePath(file))
    .filter((file) => existsSync(path.join(repoRoot, file))) // deleted but not yet committed
    .map((file) => ({ path: file, text: readFileSync(path.join(repoRoot, file), 'utf8') }));
}

/** Read and check a manifest. `file` is taken from the repo root unless it is absolute. */
export function loadManifest(file: string): BackendManifest {
  const absolute = path.resolve(repoRoot, file);
  if (!existsSync(absolute)) {
    throw new Error(
      `The manifest ${file} does not exist. The build writes it ` +
        '(specs/prefilled-test-backend.md, "The manifest"). Without it there is nothing to compare with.',
    );
  }
  const result = parseManifest(readFileSync(absolute, 'utf8'));
  if (!result.ok) {
    throw new Error(
      `The manifest ${file} does not have the shape the spec gives:\n` +
        result.problems.map((problem) => `  - ${problem}`).join('\n'),
    );
  }
  return result.manifest;
}
