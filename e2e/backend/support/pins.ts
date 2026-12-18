// The logic of scenarios 6 and 7 of specs/prefilled-test-backend.md, as functions over file
// names and file contents. No Docker, no network, no file reading (repo-files.ts does that).
// Unit tests are in pins.unit.ts.
import {
  carriesDigest,
  composeImages,
  dockerfileImages,
  hasTopLevelServices,
  imageName,
  serviceImage,
} from './image-references.js';
import type { BackendManifest } from './manifest.js';

export interface RepoFile {
  /** Path from the repo root, with forward slashes. */
  path: string;
  text: string;
}

// ---------------------------------------------------------------------------------------
// Which files count

export function isUnderNodeModules(path: string): boolean {
  return path.split('/').includes('node_modules');
}

function baseName(path: string): string {
  return path.split('/').at(-1) ?? path;
}

export function isYamlPath(path: string): boolean {
  return /\.ya?ml$/i.test(path);
}

/** `Dockerfile`, `Dockerfile.anything`, `anything.Dockerfile`, and the same for Containerfile. */
export function isDockerfilePath(path: string): boolean {
  return /^(?:dockerfile|containerfile)(?:\..+)?$|\.(?:dockerfile|containerfile)$/i.test(
    baseName(path),
  );
}

/**
 * A compose file is a YAML file that is named like one (`docker-compose.yml`, `compose.yaml`,
 * `docker-compose.ci.yml` ...) or that has a top-level `services:` key, whatever its name.
 */
export function isComposeFile(file: RepoFile): boolean {
  if (!isYamlPath(file.path)) return false;
  return (
    /^(?:docker-)?compose(?:[._-].*)?\.ya?ml$/i.test(baseName(file.path)) ||
    hasTopLevelServices(file.text)
  );
}

// ---------------------------------------------------------------------------------------
// Scenario 6: everything is pinned

export interface NamedImage {
  file: string;
  line: number;
  image: string;
  /** Where the image is named, in words for a message. */
  where: string;
}

/** Every image named in the compose files and Dockerfiles among `files`. */
export function namedImages(files: RepoFile[]): NamedImage[] {
  const found: NamedImage[] = [];
  for (const file of files) {
    if (isUnderNodeModules(file.path)) continue;
    if (isDockerfilePath(file.path)) {
      for (const { line, image, where } of dockerfileImages(file.text)) {
        found.push({ file: file.path, line, image, where: `${where} in a Dockerfile` });
      }
    } else if (isComposeFile(file)) {
      for (const { line, image, service } of composeImages(file.text)) {
        const where = service === null ? 'image: in a compose file' : `service "${service}"`;
        found.push({ file: file.path, line, image, where });
      }
    }
  }
  return found;
}

/** One message per image that does not carry a digest. Each names the file and the image. */
export function unpinnedImageMessages(files: RepoFile[]): string[] {
  return namedImages(files)
    .filter((named) => !carriesDigest(named.image))
    .map(
      (named) =>
        `${named.file}, line ${String(named.line)}: the image "${named.image}" (${named.where}) does not carry a digest. ` +
        'It must be written as name@sha256:... or name:tag@sha256:...',
    );
}

// ---------------------------------------------------------------------------------------
// Scenario 7: the pair matches the pins

/**
 * The pins table of specs/prefilled-test-backend.md (section "Pins", checked on Docker Hub
 * on 3 Dec 2026). The pair is built from these two images and nothing else. When a backend
 * upgrade changes the table in the spec, these two digests change with it, in the same pull
 * request, and scenario 7 then fails until the pair has been rebuilt from the new images.
 */
export const specPins = {
  backend: {
    name: 'openmrs/openmrs-reference-application-3-backend',
    version: '3.8.0',
    digest: 'sha256:a065687b9086c0249ca1eaca10c3a8c82b124acca7eebd61364b16b26a30dc76',
  },
  database: {
    name: 'mariadb',
    version: '10.11.20',
    digest: 'sha256:aed943ea1f5904cc600bc1459fb25fe09b1a4cf76b6c1ef9a65af57a8b9f1738',
  },
} as const;

type Half = 'backend' | 'database';
const halves: readonly Half[] = ['backend', 'database'];

/** The compose service that runs each half of the pair ("Names", Clarifications of 3 Dec). */
export const pairServices: Record<Half, string> = { backend: 'backend', database: 'db' };

/**
 * "The backend and MariaDB digests the manifest says the pair was built from equal the pins
 * in this spec." The manifest's shape writes each as `name@sha256:...`, so the whole text is
 * compared: the wrong image name fails as well as the wrong digest.
 */
export function builtFromMessages(manifest: BackendManifest): string[] {
  return halves.flatMap((half) => {
    const expected = `${specPins[half].name}@${specPins[half].digest}`;
    const found = manifest.builtFrom[half];
    if (found === expected) return [];
    return [
      `The manifest's builtFrom.${half} does not equal the spec's pin ` +
        `(${specPins[half].name} ${specPins[half].version}).\n` +
        `    the spec's pins table: ${expected}\n` +
        `    the manifest:          ${found}`,
    ];
  });
}

/**
 * "The digests in the compose files equal the manifest's."
 *
 *   1. In the compose file that starts the pair, the `backend` and `db` services name exactly
 *      the manifest's `pair.backend` and `pair.database`.
 *   2. Each of those carries a digest.
 *   3. No other compose file names one of the pair's images with a different tag or digest.
 */
export function pairMessages(
  manifest: BackendManifest,
  pairComposePath: string,
  composeFiles: RepoFile[],
): string[] {
  const messages: string[] = [];
  const pairCompose = composeFiles.find((file) => file.path === pairComposePath);

  for (const half of halves) {
    const inManifest = manifest.pair[half];
    const service = pairServices[half];

    if (!carriesDigest(inManifest)) {
      messages.push(
        `The manifest's pair.${half} does not carry a digest: "${inManifest}". ` +
          'It must be written as name@sha256:... or name:tag@sha256:...',
      );
    }

    if (pairCompose === undefined) {
      messages.push(`${pairComposePath} is missing, so the "${service}" image cannot be compared.`);
      continue;
    }
    const inCompose = serviceImage(pairCompose.text, service);
    if (inCompose === null) {
      messages.push(
        `${pairComposePath}: cannot find one "image:" line for the service "${service}".`,
      );
    } else if (inCompose !== inManifest) {
      messages.push(
        `${pairComposePath} and the manifest name different images for the ${half} half of the pair.\n` +
          `    compose file, service "${service}": ${inCompose}\n` +
          `    manifest, pair.${half}: ${inManifest}`,
      );
    }
  }

  const pairNames = new Set(halves.map((half) => imageName(manifest.pair[half])));
  const pairImages = new Set(halves.map((half) => manifest.pair[half]));
  for (const file of composeFiles) {
    if (file.path === pairComposePath) continue; // reported above, service by service
    for (const found of composeImages(file.text)) {
      if (pairNames.has(imageName(found.image)) && !pairImages.has(found.image)) {
        messages.push(
          `${file.path}, line ${String(found.line)}: names one of the pair's images, but not as the manifest does.\n` +
            `    compose file: ${found.image}\n` +
            `    manifest:     ${[...pairImages].join(' and ')}`,
        );
      }
    }
  }
  return messages;
}
