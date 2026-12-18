// Unit tests for platforms.ts (scenario 11). Run with the fast checks. Digests are made up.
import { describe, expect, test } from 'vitest';
import { missingPlatforms, platformsInIndex } from './platforms.js';

const digest = (letter: string): string => `sha256:${letter.repeat(64)}`;

const entry = (os: string, architecture: string, letter: string, variant?: string): unknown => ({
  mediaType: 'application/vnd.oci.image.manifest.v1+json',
  digest: digest(letter),
  size: 1234,
  platform: variant === undefined ? { os, architecture } : { os, architecture, variant },
});

const index = (...manifests: unknown[]): string =>
  JSON.stringify({
    schemaVersion: 2,
    mediaType: 'application/vnd.oci.image.index.v1+json',
    manifests,
  });

describe('platformsInIndex', { tags: ['quick'] }, () => {
  test('lists both kinds of processor of an image published for both', () => {
    const raw = index(entry('linux', 'amd64', 'a'), entry('linux', 'arm64', 'b', 'v8'));
    expect(platformsInIndex(raw)).toEqual({ ok: true, platforms: ['linux/amd64', 'linux/arm64'] });
  });

  test("leaves out Docker's build records (platform unknown/unknown)", () => {
    const raw = index(
      entry('linux', 'amd64', 'a'),
      entry('unknown', 'unknown', 'c'),
      entry('linux', 'arm64', 'b'),
      entry('unknown', 'unknown', 'd'),
    );
    expect(platformsInIndex(raw)).toEqual({ ok: true, platforms: ['linux/amd64', 'linux/arm64'] });
  });

  test('an image for one kind of processor only is not a list, and that is a problem', () => {
    const single = JSON.stringify({
      schemaVersion: 2,
      mediaType: 'application/vnd.oci.image.manifest.v1+json',
      config: { digest: digest('e') },
      layers: [],
    });
    const result = platformsInIndex(single);
    expect(result.ok).toBe(false);
  });

  test('an answer that is not JSON is a problem', () => {
    expect(platformsInIndex('ERROR: unauthorized').ok).toBe(false);
    expect(platformsInIndex('').ok).toBe(false);
  });

  test('entries without a usable platform are ignored', () => {
    const raw = index({ digest: digest('f') }, 'text', { platform: { os: 'linux' } });
    expect(platformsInIndex(raw)).toEqual({ ok: true, platforms: [] });
  });
});

describe('missingPlatforms', { tags: ['quick'] }, () => {
  test('nothing is missing when both are there', () => {
    expect(missingPlatforms(['linux/amd64', 'linux/arm64'])).toEqual([]);
    expect(missingPlatforms(['linux/arm/v7', 'linux/arm64', 'linux/amd64'])).toEqual([]);
  });

  test('says which kind of processor is missing', () => {
    expect(missingPlatforms(['linux/amd64'])).toEqual(['linux/arm64']);
    expect(missingPlatforms(['linux/arm64'])).toEqual(['linux/amd64']);
    expect(missingPlatforms([])).toEqual(['linux/amd64', 'linux/arm64']);
  });

  test('the same processor under another operating system does not count', () => {
    expect(missingPlatforms(['windows/amd64', 'linux/arm64'])).toEqual(['linux/amd64']);
  });
});
