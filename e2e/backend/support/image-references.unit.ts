// Unit tests for image-references.ts. Run with the fast checks (`npm test`).
import { describe, expect, test } from 'vitest';
import {
  carriesDigest,
  composeImages,
  dockerfileImages,
  hasTopLevelServices,
  imageName,
  parsePinnedReference,
  serviceImage,
} from './image-references.js';

const digestA = `sha256:${'a'.repeat(64)}`;
const digestB = `sha256:${'b'.repeat(64)}`;

describe('carriesDigest', { tags: ['quick'] }, () => {
  test.each([
    `mariadb@${digestA}`,
    `mariadb:10.11.20@${digestA}`,
    `openmrs/openmrs-reference-application-3-backend@${digestA}`,
    `openmrs/openmrs-reference-application-3-backend:3.8.0@${digestA}`,
    `ghcr.io/someone/o4-backend:pair-2026-12-03@${digestA}`,
    `localhost:5000/some_image@${digestA}`,
  ])('accepts %s', (image) => {
    expect(carriesDigest(image)).toBe(true);
  });

  test.each([
    ['a tag alone', 'mariadb:10.11'],
    ['a moving tag', 'openmrs/openmrs-reference-application-3-backend:nightly'],
    ['a bare name', 'mariadb'],
    ['nothing', ''],
    ['a digest that is too short', `mariadb@sha256:${'a'.repeat(63)}`],
    ['a digest that is too long', `mariadb@sha256:${'a'.repeat(65)}`],
    ['a digest with capital letters', `mariadb@sha256:${'A'.repeat(64)}`],
    ['a digest of another kind', `mariadb@sha512:${'a'.repeat(128)}`],
    ['the word sha256 with no digest', 'mariadb@sha256:'],
    ['a digest with no name', `@${digestA}`],
    ['a variable', '${BACKEND_IMAGE}'],
    ['a variable for the digest', 'mariadb@${MARIADB_DIGEST}'],
    ['a variable with a pinned default', `\${BACKEND_IMAGE:-mariadb@${digestA}}`],
    ['text after the digest', `mariadb@${digestA} extra`],
    ['a YAML block marker', '>-'],
  ])('rejects %s', (_what, image) => {
    expect(carriesDigest(image)).toBe(false);
  });

  test('gives the parts of a pinned image', () => {
    expect(parsePinnedReference(`ghcr.io/someone/pair:3.8.0@${digestA}`)).toEqual({
      name: 'ghcr.io/someone/pair',
      tag: '3.8.0',
      digest: digestA,
    });
    expect(parsePinnedReference(`mariadb@${digestB}`)).toEqual({
      name: 'mariadb',
      tag: null,
      digest: digestB,
    });
    expect(parsePinnedReference('mariadb:10.11')).toBeNull();
  });
});

describe('imageName', { tags: ['quick'] }, () => {
  test.each([
    ['mariadb', 'mariadb'],
    ['mariadb:10.11', 'mariadb'],
    [`mariadb:10.11.20@${digestA}`, 'mariadb'],
    [`ghcr.io/someone/pair@${digestA}`, 'ghcr.io/someone/pair'],
    ['localhost:5000/pair', 'localhost:5000/pair'],
    ['localhost:5000/pair:tag', 'localhost:5000/pair'],
  ])('%s -> %s', (image, name) => {
    expect(imageName(image)).toBe(name);
  });
});

// The backend-only compose file as it was before this work: nothing is pinned.
const unpinnedCompose = `services:
  backend:
    image: openmrs/openmrs-reference-application-3-backend:nightly
    depends_on: [db]
    environment:
      OMRS_CONFIG_CONNECTION_SERVER: db
    ports: ['8080:8080']
    volumes: [openmrs-data:/openmrs/data]
  db:
    image: mariadb:10.11
    command: 'mysqld --character-set-server=utf8mb4'
    volumes: [db-data:/var/lib/mysql]
volumes:
  openmrs-data:
  db-data:
`;

describe('composeImages', { tags: ['quick'] }, () => {
  test('finds each image with its line and its service', () => {
    expect(composeImages(unpinnedCompose)).toEqual([
      {
        line: 3,
        image: 'openmrs/openmrs-reference-application-3-backend:nightly',
        service: 'backend',
      },
      { line: 10, image: 'mariadb:10.11', service: 'db' },
    ]);
  });

  test('reads quoted values and drops comments', () => {
    const text = [
      '# image: commented-out:latest',
      'name: demo',
      'services:',
      '  # image: also-commented:latest',
      `  one:`,
      `    image: "mariadb@${digestA}"   # the database`,
      `  two:`,
      `    image: 'nginx:1.30'`,
      `  "three":`,
      `    "image": redis:8 # a cache`,
    ].join('\n');
    expect(composeImages(text)).toEqual([
      { line: 6, image: `mariadb@${digestA}`, service: 'one' },
      { line: 8, image: 'nginx:1.30', service: 'two' },
      { line: 10, image: 'redis:8', service: 'three' },
    ]);
  });

  test('reads a service written on one line', () => {
    const text = 'services:\n  web: { image: nginx:1.30, ports: ["80:80"] }\n';
    expect(composeImages(text)).toEqual([{ line: 2, image: 'nginx:1.30', service: 'web' }]);
  });

  test('reports an image line outside services, with no service', () => {
    const text = 'x-base: &base\n  image: busybox:1\nservices:\n  a:\n    <<: *base\n';
    expect(composeImages(text)).toEqual([{ line: 2, image: 'busybox:1', service: null }]);
  });

  test('an image line with no value is reported as an empty image', () => {
    expect(composeImages('services:\n  a:\n    image:\n      nginx\n')).toEqual([
      { line: 3, image: '', service: 'a' },
    ]);
  });

  test('keys that only end in "image" are not image lines', () => {
    const text = 'services:\n  a:\n    build: .\n    environment:\n      BASE_IMAGE: nginx:1\n';
    expect(composeImages(text)).toEqual([]);
  });

  test('the word "image:" inside another value is not an image line', () => {
    const text = 'services:\n  a:\n    build: .\n    labels:\n      note: see image: nginx:1\n';
    expect(composeImages(text)).toEqual([]);
  });

  test('an image in a list item is found', () => {
    const text = 'x-images:\n  - image: busybox:1\n  - image: alpine:3\n';
    expect(composeImages(text).map((found) => found.image)).toEqual(['busybox:1', 'alpine:3']);
  });

  test('a build-only service has no image', () => {
    expect(composeImages('services:\n  o4:\n    build: .\n    ports: ["80:80"]\n')).toEqual([]);
  });
});

describe('serviceImage', { tags: ['quick'] }, () => {
  test('gives the image of the named service', () => {
    expect(serviceImage(unpinnedCompose, 'db')).toBe('mariadb:10.11');
    expect(serviceImage(unpinnedCompose, 'backend')).toBe(
      'openmrs/openmrs-reference-application-3-backend:nightly',
    );
  });

  test('gives null for a service that is not there or has no image', () => {
    expect(serviceImage(unpinnedCompose, 'frontend')).toBeNull();
    expect(serviceImage('services:\n  db:\n    build: .\n', 'db')).toBeNull();
  });

  test('a volume with the same name as a service is not that service', () => {
    const text =
      'services:\n  web:\n    image: nginx:1\nvolumes:\n  db:\n    image: not-a-service\n';
    expect(serviceImage(text, 'db')).toBeNull();
  });
});

describe('hasTopLevelServices', { tags: ['quick'] }, () => {
  test('true for a compose file', () => {
    expect(hasTopLevelServices(unpinnedCompose)).toBe(true);
  });

  test('false when services is nested, as in a GitHub workflow', () => {
    const workflow =
      'name: checks\njobs:\n  full:\n    services:\n      db:\n        image: mariadb\n';
    expect(hasTopLevelServices(workflow)).toBe(false);
  });
});

describe('dockerfileImages', { tags: ['quick'] }, () => {
  // The root Dockerfile's shape: two stages, the second copies from the first.
  const twoStages = [
    '# O4, built once and served by nginx.',
    'FROM node:22.23.5-alpine3.24 AS build',
    'WORKDIR /src',
    'RUN npm ci',
    '',
    'FROM nginx:1.30.8-alpine3.24',
    'COPY --from=build /src/dist /usr/share/nginx/html',
  ].join('\n');

  test('finds the image of every FROM line, and not the stage a COPY refers to', () => {
    expect(dockerfileImages(twoStages)).toEqual([
      { line: 2, image: 'node:22.23.5-alpine3.24', where: 'FROM' },
      { line: 6, image: 'nginx:1.30.8-alpine3.24', where: 'FROM' },
    ]);
  });

  test('FROM an earlier stage is not an image', () => {
    const text = [
      `FROM node@${digestA} AS Base`,
      'FROM base AS build',
      'FROM BUILD',
      'FROM builder',
    ].join('\n');
    expect(dockerfileImages(text)).toEqual([
      { line: 1, image: `node@${digestA}`, where: 'FROM' },
      // "builder" was never defined as a stage, so Docker would fetch an image of that name.
      { line: 4, image: 'builder', where: 'FROM' },
    ]);
  });

  test('a stage name only counts after the line that defines it', () => {
    const text = ['FROM later', `FROM node@${digestA} AS later`].join('\n');
    expect(dockerfileImages(text)).toEqual([
      { line: 1, image: 'later', where: 'FROM' },
      { line: 2, image: `node@${digestA}`, where: 'FROM' },
    ]);
  });

  test('reads lower case, --platform, continuation lines and scratch', () => {
    const text = [
      'from --platform=$BUILDPLATFORM golang:1.25 as build',
      'FROM \\',
      '  # a comment inside the instruction',
      `  alpine:3.24@${digestA} \\`,
      '  AS run',
      'FROM scratch',
      'COPY --from=run /bin/app /app',
    ].join('\n');
    expect(dockerfileImages(text)).toEqual([
      { line: 1, image: 'golang:1.25', where: 'FROM' },
      { line: 2, image: `alpine:3.24@${digestA}`, where: 'FROM' },
    ]);
  });

  test('a variable in FROM is reported as written', () => {
    const text = ['ARG BASE=node:22', 'FROM ${BASE}', 'FROM node:${VERSION}'].join('\n');
    expect(dockerfileImages(text).map((found) => found.image)).toEqual([
      '${BASE}',
      'node:${VERSION}',
    ]);
  });

  test('finds images named by COPY --from, RUN --mount and # syntax', () => {
    const text = [
      '# syntax=docker/dockerfile:1',
      `FROM node@${digestA} AS build`,
      'COPY --from=0 /a /a',
      'COPY --from=build /a /b',
      'COPY --from=busybox:1.37 /bin/busybox /bin/busybox',
      'RUN --mount=type=bind,from=build,target=/x true',
      'RUN --mount=type=bind,from=alpine:3.24,target=/y true',
    ].join('\n');
    expect(dockerfileImages(text)).toEqual([
      { line: 1, image: 'docker/dockerfile:1', where: '# syntax' },
      { line: 2, image: `node@${digestA}`, where: 'FROM' },
      { line: 5, image: 'busybox:1.37', where: 'COPY --from' },
      { line: 7, image: 'alpine:3.24', where: 'RUN --mount from' },
    ]);
  });

  test('a # syntax line after the first instruction is only a comment', () => {
    const text = [`FROM node@${digestA}`, '# syntax=docker/dockerfile:1'].join('\n');
    expect(dockerfileImages(text)).toEqual([{ line: 1, image: `node@${digestA}`, where: 'FROM' }]);
  });
});
