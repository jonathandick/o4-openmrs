// Scenario 11 of specs/prefilled-test-backend.md: "The pair is published for Intel-type
// (amd64) and Apple-type (arm64) processors under one digest each for the database and the
// backend." Reads what a registry says about one published image. Text in, values out; the
// registry is asked in published.check.ts. Unit tests are in platforms.unit.ts.

export const requiredPlatforms = ['linux/amd64', 'linux/arm64'] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export type PlatformsResult = { ok: true; platforms: string[] } | { ok: false; problem: string };

/**
 * The processor kinds listed in a registry's answer for one image reference (the raw JSON
 * printed by `docker buildx imagetools inspect --raw`).
 *
 * An image published for several kinds of processor is a list ("index") with one entry per
 * kind, each with a `platform`. An image published for one kind only is not a list, and that
 * is a failure here. Entries with platform "unknown/unknown" are build records that Docker
 * stores next to the images; they are not images and are left out.
 */
export function platformsInIndex(rawJson: string): PlatformsResult {
  let value: unknown;
  try {
    value = JSON.parse(rawJson) as unknown;
  } catch (error) {
    return { ok: false, problem: `the registry's answer is not JSON (${String(error)})` };
  }
  if (!isRecord(value) || !Array.isArray(value['manifests'])) {
    return {
      ok: false,
      problem:
        'it is a single image for one kind of processor, not a list covering several ' +
        '(the registry\'s answer has no "manifests" list)',
    };
  }
  const platforms = new Set<string>();
  for (const entry of value['manifests'] as unknown[]) {
    if (!isRecord(entry) || !isRecord(entry['platform'])) continue;
    const { os, architecture } = entry['platform'];
    if (typeof os !== 'string' || typeof architecture !== 'string') continue;
    if (os === 'unknown' || architecture === 'unknown') continue;
    platforms.add(`${os}/${architecture}`);
  }
  return { ok: true, platforms: [...platforms].sort() };
}

/** The required processor kinds that `platforms` does not include. */
export function missingPlatforms(
  platforms: readonly string[],
  required: readonly string[] = requiredPlatforms,
): string[] {
  return required.filter((platform) => !platforms.includes(platform));
}
