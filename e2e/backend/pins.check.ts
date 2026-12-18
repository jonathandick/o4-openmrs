// Scenarios 6 and 7 of specs/prefilled-test-backend.md. Run by `npm run check:pins`.
// Needs git and the files in the repo. No Docker, no network.
//
// These always look at the repo as committed: openmrs/docker-compose.yml and
// harness/backend-images/manifest.json. OPENMRS_COMPOSE_FILE and BACKEND_MANIFEST are for
// `npm run check:backend` and are deliberately ignored here.
import { describe, expect, test } from 'vitest';
import {
  builtFromMessages,
  isComposeFile,
  namedImages,
  pairMessages,
  unpinnedImageMessages,
} from './support/pins.js';
import {
  defaultComposeFile,
  defaultManifest,
  loadManifest,
  trackedImageFiles,
} from './support/repo-files.js';

function list(messages: string[]): string {
  return messages.map((message) => `  - ${message}`).join('\n');
}

describe('specs/prefilled-test-backend.md, scenarios 6 and 7', { tags: ['quick'] }, () => {
  test('scenario 6: every image named in a compose file or a Dockerfile carries a digest', () => {
    const files = trackedImageFiles();
    const images = namedImages(files);
    const looked = [...new Set(images.map((image) => image.file))];
    console.log(
      `Scenario 6 looked at ${String(images.length)} image names in ${String(looked.length)} files: ${looked.join(', ')}`,
    );
    // The repo names images today (openmrs/docker-compose.yml and the root Dockerfile). If
    // none is found, the search is broken, and an empty search must not count as a pass.
    expect(images.length, 'No image name was found in any tracked file.').toBeGreaterThan(0);

    const unpinned = unpinnedImageMessages(files);
    if (unpinned.length > 0) {
      expect.fail(
        `${String(unpinned.length)} of ${String(images.length)} images are named without a digest:\n${list(unpinned)}`,
      );
    }
  });

  test('scenario 7: the compose files name the pair as the manifest does, and the pair was built from the pinned images', () => {
    const manifest = loadManifest(defaultManifest); // fails, naming the file, if it is missing
    const composeFiles = trackedImageFiles().filter(isComposeFile);

    const problems = [
      ...pairMessages(manifest, defaultComposeFile, composeFiles),
      ...builtFromMessages(manifest),
    ];
    if (problems.length > 0) {
      expect.fail(`The pair does not match the pins:\n${list(problems)}`);
    }
  });
});
