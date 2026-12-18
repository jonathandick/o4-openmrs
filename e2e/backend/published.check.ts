// Scenario 11 of specs/prefilled-test-backend.md: "The pair is published for Intel-type
// (amd64) and Apple-type (arm64) processors under one digest each for the database and the
// backend." Run after publishing, with `npm run check:published`.
//
//   BACKEND_MANIFEST  the manifest that names the published pair
//                     (default harness/backend-images/manifest.json)
//
// Needs the docker CLI with buildx, and a login to the registry if the pair is private. It
// asks the registry what is published under each of the manifest's two `pair` names. It
// downloads no image and starts nothing.
//
// What it does not check: that both kinds of processor hold the same data. The spec gives
// that to the publishing workflow, which runs scenarios 1 to 5 (`npm run check:backend`) on
// each kind of processor against the one manifest.
import { execFile } from 'node:child_process';
import { describe, expect, test } from 'vitest';
import { carriesDigest } from './support/image-references.js';
import { missingPlatforms, platformsInIndex, requiredPlatforms } from './support/platforms.js';
import { defaultManifest, envOr, loadManifest, repoRoot } from './support/repo-files.js';

const manifestFile = envOr('BACKEND_MANIFEST', defaultManifest);

/** The registry's raw answer for one image name, or a failure with docker's own words. */
function askRegistry(image: string): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(
      'docker',
      ['buildx', 'imagetools', 'inspect', '--raw', image],
      { cwd: repoRoot, timeout: 120_000, maxBuffer: 16 * 1024 * 1024 },
      (error, stdout, stderr) => {
        if (error === null) {
          resolve(stdout);
        } else {
          reject(
            new Error(
              `Could not ask the registry about ${image}: ${error.message}\n${stderr}`.trimEnd(),
            ),
          );
        }
      },
    );
  });
}

describe('specs/prefilled-test-backend.md, scenario 11', { tags: ['release'] }, () => {
  test.each(['backend', 'database'] as const)(
    `scenario 11: the %s image of the pair is published for ${requiredPlatforms.join(' and ')} under one digest`,
    async (half) => {
      const image = loadManifest(manifestFile).pair[half];
      // "Under one digest": the manifest names the image by a digest, and that one digest
      // must serve both kinds of processor.
      expect(
        carriesDigest(image),
        `${manifestFile}, pair.${half}, does not name the image by a digest: "${image}"`,
      ).toBe(true);

      const result = platformsInIndex(await askRegistry(image));
      if (!result.ok) expect.fail(`${image}: ${result.problem}`);
      console.log(`Scenario 11: ${image} is published for ${result.platforms.join(', ')}`);
      expect(
        missingPlatforms(result.platforms),
        `${image} is not published for every kind of processor the spec asks for`,
      ).toEqual([]);
    },
  );
});
