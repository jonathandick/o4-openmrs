import { describe, expect, it } from 'vitest';
import { chunkOwners, fileOwners, moduleKey, reportFiles, resourceOf, timings } from './report.ts';

describe('resourceOf', () => {
  it('takes the file out of a loader identifier', () => {
    expect(resourceOf('javascript/auto|builtin:swc-loader??ruleSet[0]!/s/a/b.ts')).toBe(
      '/s/a/b.ts',
    );
    expect(resourceOf('css|/s/a/b.scss|0||||}')).toBe('/s/a/b.scss');
    expect(resourceOf('/s/a/b.ts?raw')).toBe('/s/a/b.ts');
  });

  it('gives nothing for modules with no file', () => {
    expect(resourceOf('webpack/runtime/load_script')).toBeUndefined();
  });
});

describe('moduleKey', () => {
  it('names a module the same way in every part of the statistics', () => {
    const plain = '/s/node_modules/x/index.js';
    expect(moduleKey(`javascript/esm|${plain}`)).toBe(plain);
    expect(moduleKey(`${plain}|0123456789abcdef0123456789abcdef`)).toBe(plain);
    expect(moduleKey(plain)).toBe(plain);
  });
});

describe('chunkOwners', () => {
  const entryFile = '/s/gen/entry.js';
  const loginStart = '/s/node_modules/@openmrs/esm-login-app/src/index.ts';
  const chartStart = '/s/node_modules/@openmrs/esm-patient-chart-app/src/index.ts';
  const moduleOfFile = (file: string): string | undefined =>
    file.startsWith('/s/node_modules/@openmrs/esm-login-app/')
      ? '@openmrs/esm-login-app'
      : file.startsWith('/s/node_modules/@openmrs/esm-patient-chart-app/')
        ? '@openmrs/esm-patient-chart-app'
        : undefined;
  const lib = '/s/node_modules/lodash/merge.js';

  const owners = chunkOwners({
    entryFile,
    moduleOfFile,
    entryImports: new Map([
      [loginStart, '@openmrs/esm-login-app'],
      [chartStart, '@openmrs/esm-patient-chart-app'],
    ]),
    modules: [{ identifier: `javascript/auto|${lib}`, chunks: ['login-lib'] }],
    chunks: [
      { id: 'main', origins: [{}] },
      { id: 'login', origins: [{ moduleIdentifier: entryFile, request: loginStart }] },
      { id: 'chart', origins: [{ moduleIdentifier: entryFile, request: chartStart }] },
      // Loaded from the login module's own code.
      {
        id: 'login-lib',
        origins: [{ moduleIdentifier: loginStart, request: 'lodash/merge' }],
      },
      // Loaded from library code that only the login module loads.
      { id: 'login-lib-2', origins: [{ moduleIdentifier: lib, request: './x' }] },
      // Loadable from two modules.
      {
        id: 'both',
        origins: [
          { moduleIdentifier: entryFile, request: loginStart },
          { moduleIdentifier: entryFile, request: chartStart },
        ],
      },
      // Loaded by the shell.
      {
        id: 'shell',
        origins: [{ moduleIdentifier: '/s/node_modules/@openmrs/esm-app-shell/src/run.ts' }],
      },
    ],
  });

  it('gives a chunk to the module whose entry import loads it', () => {
    expect(owners.get('login')).toBe('@openmrs/esm-login-app');
    expect(owners.get('chart')).toBe('@openmrs/esm-patient-chart-app');
  });

  it('follows code in a module folder and library code to the module', () => {
    expect(owners.get('login-lib')).toBe('@openmrs/esm-login-app');
    expect(owners.get('login-lib-2')).toBe('@openmrs/esm-login-app');
  });

  it('shares what the page, the shell or two modules load', () => {
    expect(owners.get('main')).toBeNull();
    expect(owners.get('both')).toBeNull();
    expect(owners.get('shell')).toBeNull();
  });
});

describe('fileOwners and reportFiles', () => {
  const chunks = new Map<string, string | null>([
    ['a', 'm1'],
    ['b', 'm2'],
    ['s', null],
  ]);
  const owners = fileOwners(
    {
      assets: [
        { name: 'a.js', size: 1, chunks: ['a'] },
        { name: 'a.css', size: 1, chunks: [], auxiliaryChunks: ['a'] },
        { name: 'ab.js', size: 1, chunks: ['a', 'b'] },
        { name: 'shared.js', size: 1, chunks: ['s'] },
        { name: 'index.html', size: 1, chunks: [] },
      ],
    },
    chunks,
  );

  it('gives a file to the module all its chunks belong to', () => {
    expect(owners.get('a.js')).toBe('m1');
    expect(owners.get('a.css')).toBe('m1');
    expect(owners.get('ab.js')).toBeNull();
    expect(owners.get('shared.js')).toBeNull();
    expect(owners.has('index.html')).toBe(false);
  });

  it('lists every file on disk, sorted, maps with their file, the rest shared', () => {
    const files = reportFiles(
      [
        { path: 'index.html', size: 3 },
        { path: 'a.js.map', size: 2 },
        { path: 'a.js', size: 1 },
        { path: 'o4-build-report.json', size: 9 },
      ],
      owners,
    );
    expect(files).toEqual([
      { path: 'a.js', size: 1, module: 'm1' },
      { path: 'a.js.map', size: 2, module: 'm1' },
      { path: 'index.html', size: 3, module: null },
    ]);
  });
});

describe('timings', () => {
  it('gives seconds per stage and a total', () => {
    expect(
      timings(
        [
          ['prepare', 1234.4],
          ['compile', 5000],
        ],
        6300.6,
      ),
    ).toEqual({ prepare: 1.234, compile: 5, total: 6.301 });
  });
});
