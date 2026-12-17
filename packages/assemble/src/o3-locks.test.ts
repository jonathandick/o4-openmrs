import { describe, expect, it } from 'vitest';
import {
  fetchLocked,
  notLockedByO3,
  packagesUnder,
  parseYarnLocked,
  resolveFrom,
  sha256Of,
  type NpmPackages,
} from './o3-locks.ts';

const yarn = `# yarn
__metadata:
  version: 8

"a@npm:^1.0.0":
  version: 1.2.0
  resolution: "a@npm:1.2.0"

"@s/b@npm:^2.0.0, @s/b@npm:^2.1.0":
  version: 2.1.0
  resolution: "@s/b@npm:2.1.0"
  dependencies:
    a: ^1.0.0

"app@workspace:.":
  version: 0.0.0-use.local
  resolution: "app@workspace:."
`;

describe('parseYarnLocked', () => {
  it('reads the packages and versions locked, and leaves workspaces out', () => {
    const locked = parseYarnLocked(yarn, 'yarn.lock');
    expect([...(locked.get('a') ?? [])]).toEqual(['1.2.0']);
    expect([...(locked.get('@s/b') ?? [])]).toEqual(['2.1.0']);
    expect(locked.has('app')).toBe(false);
  });

  it('refuses a file that is not a Yarn 2 or later lockfile', () => {
    expect(() => parseYarnLocked('# yarn lockfile v1\n\na@^1:\n  version "1"\n', 'x')).toThrow(
      /not a Yarn 2\+ lockfile/,
    );
  });
});

describe("the site's lockfile", () => {
  const packages: NpmPackages = {
    'node_modules/lib': { version: '1.0.0', dependencies: { x: '^1', y: '^1' } },
    'node_modules/x': { version: '1.1.0', dependencies: { z: '^1' } },
    'node_modules/y': { version: '1.0.0' },
    'node_modules/lib/node_modules/y': { version: '1.5.0' },
    'node_modules/z': { version: '1.0.0' },
    'node_modules/o4-alt--lib--0.9.0': { name: 'lib', version: '0.9.0', dependencies: { y: '^1' } },
  };

  it('finds a dependency where Node would, nested first', () => {
    expect(resolveFrom(packages, 'node_modules/lib', 'y')).toBe('node_modules/lib/node_modules/y');
    expect(resolveFrom(packages, 'node_modules/lib', 'z')).toBe('node_modules/z');
    expect(resolveFrom(packages, 'node_modules/lib', 'nope')).toBeUndefined();
  });

  it('lists everything underneath a package', () => {
    expect(packagesUnder(packages, 'node_modules/lib')).toEqual([
      { name: 'x', version: '1.1.0' },
      { name: 'y', version: '1.5.0' },
      { name: 'z', version: '1.0.0' },
    ]);
  });

  it('reports what the repository did not lock, per library copy and per module', () => {
    const locked = new Map([
      [
        'repo',
        new Map([
          ['x', new Set(['1.1.0'])],
          ['y', new Set(['1.0.0'])],
        ]),
      ],
      ['core', new Map([['z', new Set(['1.0.0'])]])],
    ]);
    const found = notLockedByO3({
      packages,
      wanted: [
        { module: '@m/one', name: 'lib', version: '1.0.0' },
        { module: '@m/two', name: 'lib', version: '0.9.0' },
      ],
      repositoryOf: new Map([
        ['@m/one', 'repo'],
        ['@m/two', 'repo'],
      ]),
      lockedBy: locked,
      shared: [],
      sharedRepository: undefined,
    });
    expect(found).toEqual([
      { name: 'y', version: '1.5.0', under: 'lib@1.0.0 (@m/one)' },
      { name: 'z', version: '1.0.0', under: 'lib@1.0.0 (@m/one)' },
    ]);
  });
});

describe('fetchLocked', () => {
  const repository = {
    name: 'r',
    github: 'o/r',
    tag: 'v1',
    commit: 'a'.repeat(40),
    lockfile: 'yarn.lock',
    sha256: sha256Of(yarn),
  };
  it('accepts the recorded file and refuses any other, and a file that cannot be fetched', async () => {
    expect((await fetchLocked([repository], () => Promise.resolve(yarn))).has('r')).toBe(true);
    await expect(fetchLocked([repository], () => Promise.resolve(`${yarn}\n`))).rejects.toThrow(
      /not the file recorded/,
    );
    await expect(
      fetchLocked([repository], () => Promise.reject(new Error('offline'))),
    ).rejects.toThrow(/could not be fetched/);
  });
});
