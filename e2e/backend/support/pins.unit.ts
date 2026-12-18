// Unit tests for pins.ts (the logic of scenarios 6 and 7). Run with the fast checks.
// Every digest and image name below is made up, apart from the spec's two pins.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, test } from 'vitest';
import type { BackendManifest } from './manifest.js';
import {
  builtFromMessages,
  isComposeFile,
  isDockerfilePath,
  isUnderNodeModules,
  namedImages,
  pairMessages,
  specPins,
  unpinnedImageMessages,
  type RepoFile,
} from './pins.js';
import { repoRoot } from './repo-files.js';

const digest = (letter: string): string => `sha256:${letter.repeat(64)}`;

const pairBackend = `ghcr.io/example/o4-test-backend@${digest('1')}`;
const pairDatabase = `ghcr.io/example/o4-test-db@${digest('2')}`;

const pairCompose = (backend: string, database: string): RepoFile => ({
  path: 'openmrs/docker-compose.yml',
  text: `services:\n  backend:\n    image: ${backend}\n    depends_on: [db]\n  db:\n    image: ${database}\n`,
});

const manifest = (changes: Partial<BackendManifest> = {}): BackendManifest => ({
  builtOn: '2026-12-03',
  builtFrom: {
    backend: `${specPins.backend.name}@${specPins.backend.digest}`,
    database: `${specPins.database.name}@${specPins.database.digest}`,
  },
  pair: { backend: pairBackend, database: pairDatabase },
  counts: { patients: 50, users: 12, concepts: 4000, locations: 9, visits: 300 },
  samplePatient: { name: 'Given Family', identifier: '100008E' },
  ...changes,
});

describe('which files count', { tags: ['quick'] }, () => {
  test.each([
    'Dockerfile',
    'harness/backend-images/Dockerfile',
    'harness/backend-images/Dockerfile.db',
    'harness/backend-images/db.Dockerfile',
    'tools/dockerfile',
    'Containerfile',
  ])('%s is a Dockerfile', (path) => {
    expect(isDockerfilePath(path)).toBe(true);
  });

  test.each(['.dockerignore', 'docs/Dockerfile-notes.md', 'docker-compose.yml', 'Dockerfiles/x'])(
    '%s is not a Dockerfile',
    (path) => {
      expect(isDockerfilePath(path)).toBe(false);
    },
  );

  test('a compose file is known by its name, or by its top-level services', () => {
    expect(isComposeFile({ path: 'docker-compose.yml', text: '' })).toBe(true);
    expect(isComposeFile({ path: 'x/compose.yaml', text: '' })).toBe(true);
    expect(isComposeFile({ path: 'x/docker-compose.ci.yml', text: '' })).toBe(true);
    expect(
      isComposeFile({ path: 'harness/pair.yml', text: 'services:\n  a:\n    image: b\n' }),
    ).toBe(true);
    expect(isComposeFile({ path: 'harness/pair.yml', text: 'jobs:\n  a:\n    steps: []\n' })).toBe(
      false,
    );
    expect(isComposeFile({ path: 'notes/compose.md', text: 'services:\n' })).toBe(false);
  });

  test('anything under node_modules is left out', () => {
    expect(isUnderNodeModules('node_modules/x/docker-compose.yml')).toBe(true);
    expect(isUnderNodeModules('sites/reference/node_modules/x/Dockerfile')).toBe(true);
    expect(isUnderNodeModules('docs/node_modules.md')).toBe(false);
  });
});

describe('scenario 6: everything is pinned', { tags: ['quick'] }, () => {
  const unpinnedRepo: RepoFile[] = [
    {
      path: 'openmrs/docker-compose.yml',
      text: 'services:\n  backend:\n    image: example/backend:nightly\n  db:\n    image: mariadb:10.11\n',
    },
    { path: 'Dockerfile', text: 'FROM node:22 AS build\nFROM nginx:1.30\nCOPY --from=build / /\n' },
    { path: 'node_modules/pkg/Dockerfile', text: 'FROM ignored:latest\n' },
    { path: '.github/workflows/checks.yml', text: 'jobs:\n  a:\n    container:\n      image: x\n' },
  ];

  test('an image named by a tag alone fails, and the message names the file and the image', () => {
    const messages = unpinnedImageMessages(unpinnedRepo);
    expect(messages).toHaveLength(4);
    expect(messages[0]).toContain('openmrs/docker-compose.yml, line 3');
    expect(messages[0]).toContain('"example/backend:nightly"');
    expect(messages[0]).toContain('service "backend"');
    expect(messages[1]).toContain('openmrs/docker-compose.yml, line 5');
    expect(messages[1]).toContain('"mariadb:10.11"');
    expect(messages[2]).toContain('Dockerfile, line 1');
    expect(messages[2]).toContain('"node:22"');
    expect(messages[3]).toContain('Dockerfile, line 2');
    expect(messages[3]).toContain('"nginx:1.30"');
  });

  test('passes when every image carries a digest', () => {
    const pinnedRepo: RepoFile[] = [
      pairCompose(pairBackend, `mariadb:10.11.20@${digest('3')}`),
      {
        path: 'Dockerfile',
        text: `FROM node:22@${digest('4')} AS build\nFROM nginx@${digest('5')}\nCOPY --from=build / /\n`,
      },
    ];
    expect(namedImages(pinnedRepo)).toHaveLength(4);
    expect(unpinnedImageMessages(pinnedRepo)).toEqual([]);
  });

  test('one unpinned image among pinned ones is found', () => {
    const repo: RepoFile[] = [
      pairCompose(pairBackend, pairDatabase),
      {
        path: 'docker-compose.yml',
        text: 'services:\n  gateway:\n    image: example/gateway:3.8.0\n',
      },
    ];
    const messages = unpinnedImageMessages(repo);
    expect(messages).toHaveLength(1);
    expect(messages[0]).toContain('docker-compose.yml, line 3');
    expect(messages[0]).toContain('"example/gateway:3.8.0"');
  });

  test('a compose image that is a variable, or has no value, fails', () => {
    const repo: RepoFile[] = [
      {
        path: 'compose.yml',
        text: 'services:\n  a:\n    image: ${BACKEND_IMAGE}\n  b:\n    image:\n',
      },
    ];
    expect(unpinnedImageMessages(repo)).toHaveLength(2);
  });
});

describe('scenario 7: the pair matches the pins', { tags: ['quick'] }, () => {
  test('passes when the compose file names the pair as the manifest does', () => {
    expect(
      pairMessages(manifest(), 'openmrs/docker-compose.yml', [
        pairCompose(pairBackend, pairDatabase),
        { path: 'docker-compose.yml', text: `services:\n  gw:\n    image: gw@${digest('9')}\n` },
      ]),
    ).toEqual([]);
  });

  test('fails when the compose file has another digest for the backend, and says which', () => {
    const other = `ghcr.io/example/o4-test-backend@${digest('7')}`;
    const messages = pairMessages(manifest(), 'openmrs/docker-compose.yml', [
      pairCompose(other, pairDatabase),
    ]);
    expect(messages).toHaveLength(1);
    expect(messages[0]).toContain('backend half');
    expect(messages[0]).toContain(other);
    expect(messages[0]).toContain(pairBackend);
  });

  test('fails when the compose file has another digest for the database, and says which', () => {
    const other = `ghcr.io/example/o4-test-db@${digest('8')}`;
    const messages = pairMessages(manifest(), 'openmrs/docker-compose.yml', [
      pairCompose(pairBackend, other),
    ]);
    expect(messages).toHaveLength(1);
    expect(messages[0]).toContain('database half');
    expect(messages[0]).toContain(other);
  });

  test('fails when the compose file still starts the plain images', () => {
    const messages = pairMessages(manifest(), 'openmrs/docker-compose.yml', [
      pairCompose(
        `${specPins.backend.name}:3.8.0@${specPins.backend.digest}`,
        `mariadb:10.11.20@${specPins.database.digest}`,
      ),
    ]);
    expect(messages).toHaveLength(2);
  });

  test('"written exactly as the compose file names it": an added tag is a mismatch', () => {
    const withTag = `ghcr.io/example/o4-test-backend:3.8.0@${digest('1')}`;
    expect(
      pairMessages(manifest(), 'openmrs/docker-compose.yml', [pairCompose(withTag, pairDatabase)]),
    ).toHaveLength(1);
  });

  test('fails when the pair is named without a digest, even if both sides agree', () => {
    const untagged = 'o4-test-backend:local';
    const messages = pairMessages(
      manifest({ pair: { backend: untagged, database: pairDatabase } }),
      'openmrs/docker-compose.yml',
      [pairCompose(untagged, pairDatabase)],
    );
    expect(messages).toHaveLength(1);
    expect(messages[0]).toContain('pair.backend does not carry a digest');
  });

  test('fails when the compose file or a service in it is missing', () => {
    expect(pairMessages(manifest(), 'openmrs/docker-compose.yml', [])).toHaveLength(2);
    const messages = pairMessages(manifest(), 'openmrs/docker-compose.yml', [
      {
        path: 'openmrs/docker-compose.yml',
        text: `services:\n  backend:\n    image: ${pairBackend}\n`,
      },
    ]);
    expect(messages).toHaveLength(1);
    expect(messages[0]).toContain('service "db"');
  });

  test('fails when another compose file names a pair image with an old digest', () => {
    const stale = `ghcr.io/example/o4-test-db@${digest('6')}`;
    const messages = pairMessages(manifest(), 'openmrs/docker-compose.yml', [
      pairCompose(pairBackend, pairDatabase),
      { path: 'deploy/compose.yml', text: `services:\n  database:\n    image: ${stale}\n` },
    ]);
    expect(messages).toHaveLength(1);
    expect(messages[0]).toContain('deploy/compose.yml, line 3');
    expect(messages[0]).toContain(stale);
  });

  test('both halves may live under one image name with two digests', () => {
    const backend = `ghcr.io/example/o4-pair@${digest('1')}`;
    const database = `ghcr.io/example/o4-pair@${digest('2')}`;
    expect(
      pairMessages(manifest({ pair: { backend, database } }), 'openmrs/docker-compose.yml', [
        pairCompose(backend, database),
        { path: 'docker-compose.yml', text: `services:\n  db2:\n    image: ${database}\n` },
      ]),
    ).toEqual([]);
  });

  test('passes when the manifest says the pair was built from the spec pins', () => {
    expect(builtFromMessages(manifest())).toEqual([]);
  });

  test('fails when the backend was built from another digest, and says which', () => {
    const builtFrom = {
      backend: `${specPins.backend.name}@${digest('c')}`,
      database: `${specPins.database.name}@${specPins.database.digest}`,
    };
    const messages = builtFromMessages(manifest({ builtFrom }));
    expect(messages).toHaveLength(1);
    expect(messages[0]).toContain('builtFrom.backend');
    expect(messages[0]).toContain(specPins.backend.digest);
    expect(messages[0]).toContain(digest('c'));
  });

  test('fails when the database was built from another digest, and says which', () => {
    const builtFrom = {
      backend: `${specPins.backend.name}@${specPins.backend.digest}`,
      database: `mariadb@${digest('d')}`,
    };
    const messages = builtFromMessages(manifest({ builtFrom }));
    expect(messages).toHaveLength(1);
    expect(messages[0]).toContain('builtFrom.database');
  });

  test('fails when the right digest is given for the wrong image, or with no digest at all', () => {
    const swapped = {
      backend: `mariadb@${specPins.backend.digest}`,
      database: `${specPins.database.name}:10.11.20`,
    };
    expect(builtFromMessages(manifest({ builtFrom: swapped }))).toHaveLength(2);
  });

  test("the pins in the check are the ones in the spec's table", () => {
    // If the table in the spec changes (a backend upgrade), this fails until specPins is
    // changed with it, and scenario 7 then fails until the pair has been rebuilt.
    const spec = readFileSync(path.join(repoRoot, 'specs', 'prefilled-test-backend.md'), 'utf8');
    const row = (name: string): string[] | undefined =>
      spec
        .split('\n')
        .map((line) => line.split('|').map((cell) => cell.trim().replaceAll('`', '')))
        .find((cells) => cells[1] === name);
    for (const pin of [specPins.backend, specPins.database]) {
      const cells = row(pin.name);
      expect(cells, `The spec's pins table has no row for ${pin.name}`).toBeDefined();
      expect(cells?.[2]).toBe(pin.version);
      expect(cells?.[3]).toBe(pin.digest);
    }
  });
});
