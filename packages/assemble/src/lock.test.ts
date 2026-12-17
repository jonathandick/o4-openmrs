import { describe, expect, it } from 'vitest';
import { readAsOf, readPins, siteDependencies } from './lock.ts';
import { parseModuleList } from './site.ts';

const pins = {
  dayjs: { version: '1.11.13', reason: 'shared' },
  '@lib/a': { version: '2.0.0', reason: 'library' },
};

function list(extra: object) {
  return parseModuleList(
    {
      modules: { '@m/one': '1.0.0', '@m/two': '1.0.0', '@m/three': '1.0.0' },
      libraries: { '@lib/a': { reason: 'compiled from source' } },
      ...extra,
    },
    'm.json',
    '/site',
  );
}

describe('siteDependencies', () => {
  it('lists modules, pins, libraries and the core packages at exact versions', () => {
    expect(siteDependencies(list({}), pins, '11.0.0')).toEqual({
      '@lib/a': '2.0.0',
      '@m/one': '1.0.0',
      '@m/three': '1.0.0',
      '@m/two': '1.0.0',
      '@openmrs/esm-app-shell': '11.0.0',
      dayjs: '1.11.13',
      openmrs: '11.0.0',
    });
  });

  it('gives the site the version most modules need and the others a copy of their own', () => {
    const found = siteDependencies(
      list({
        undeclaredDependencies: {
          '@m/one': { zod: { version: '3.24.1', reason: 'r' } },
          '@m/two': { zod: { version: '3.24.1', reason: 'r' } },
          '@m/three': { zod: { version: '3.10.0', reason: 'r' } },
        },
      }),
      pins,
      '11.0.0',
    );
    expect(found['zod']).toBe('3.24.1');
    expect(found['o4-alt--zod--3.10.0']).toBe('npm:zod@3.10.0');
    expect(found['o4-alt--zod--3.24.1']).toBeUndefined();
  });

  it('leaves out entries of modules that are not built, and refuses a library with no pin', () => {
    const found = siteDependencies(
      list({
        undeclaredDependencies: { '@m/excluded': { zod: { version: '3.0.0', reason: 'r' } } },
      }),
      pins,
      '11.0.0',
    );
    expect(found['zod']).toBeUndefined();
    expect(() => siteDependencies(list({}), {}, '11.0.0')).toThrow(/must be in "pinned"/);
  });
});

describe("siteDependencies, a module's own libraries", () => {
  const repo = {
    github: 'openmrs/x',
    tag: 'v1.0.0',
    commit: 'a'.repeat(40),
    lockfile: 'yarn.lock',
    sha256: 'b'.repeat(64),
  };
  it('gives each module the version its repository locked, one copy at the top', () => {
    const found = siteDependencies(
      list({
        o3Repositories: { x: repo },
        ownLibraries: {
          '@m/one': { repository: 'x', libraries: { 'react-hook-form': '7.60.0' } },
          '@m/two': { repository: 'x', libraries: { 'react-hook-form': '7.60.0' } },
          '@m/three': { repository: 'x', libraries: { 'react-hook-form': '7.34.2' } },
        },
      }),
      pins,
      '11.0.0',
    );
    expect(found['react-hook-form']).toBe('7.60.0');
    expect(found['o4-alt--react-hook-form--7.34.2']).toBe('npm:react-hook-form@7.34.2');
    expect(found['o4-alt--react-hook-form--7.60.0']).toBeUndefined();
  });

  it('refuses a module whose two lists give two versions of one library', () => {
    expect(() =>
      siteDependencies(
        list({
          o3Repositories: { x: repo },
          undeclaredDependencies: { '@m/one': { zod: { version: '3.1.0', reason: 'r' } } },
          ownLibraries: { '@m/one': { repository: 'x', libraries: { zod: '3.2.0' } } },
        }),
        pins,
        '11.0.0',
      ),
    ).toThrow(/zod at 3.1.0 and at 3.2.0/);
  });
});

describe('readPins and readAsOf', () => {
  it('needs an exact version and a reason', () => {
    expect(() => readPins({ a: { version: '^1.0.0', reason: 'r' } }, 'm.json')).toThrow(/exact/);
    expect(() => readPins({ a: { version: '1.0.0', reason: ' ' } }, 'm.json')).toThrow(/reason/);
    expect(readPins({ a: { version: '1.0.0', reason: 'r' } }, 'm.json')).toEqual({
      a: { version: '1.0.0', reason: 'r' },
    });
  });

  it('needs a date and time with a time zone', () => {
    expect(readAsOf('2026-10-20T18:38:44Z', 'm.json').toISOString()).toBe(
      '2026-10-20T18:38:44.000Z',
    );
    expect(() => readAsOf('2026-10-20', 'm.json')).toThrow(/date and time/);
    expect(() => readAsOf(undefined, 'm.json')).toThrow(/date and time/);
  });
});
