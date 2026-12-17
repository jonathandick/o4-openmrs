import { describe, expect, it } from 'vitest';
import {
  compiledLibraries,
  describeErrors,
  duplicatedPeers,
  filesOutside,
  libraryVersionProblems,
  type OwnedPackage,
  staleEntries,
  undeclaredImports,
  unlistedSourcePackages,
} from './checks.ts';

const chart: OwnedPackage = {
  name: '@openmrs/esm-patient-chart-app',
  dir: '/s/node_modules/@openmrs/esm-patient-chart-app',
  kind: 'module',
  declared: new Set(['react']),
  listed: new Set(['classnames']),
};

describe('undeclaredImports', () => {
  it('reports a library a module imports without declaring or listing it', () => {
    const problems = undeclaredImports(
      new Map([
        [
          `${chart.dir}/src/a.tsx`,
          new Set([
            'react',
            'classnames',
            'zod',
            './b',
            'node:path',
            '@openmrs/esm-patient-chart-app/x',
          ]),
        ],
      ]),
      [chart],
    );
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain(
      '@openmrs/esm-patient-chart-app imports zod without declaring it',
    );
    expect(problems[0]).toContain('src/a.tsx');
  });

  it("ignores files in a module's own node_modules and files of no owned package", () => {
    expect(
      undeclaredImports(
        new Map([
          [`${chart.dir}/node_modules/x/index.js`, new Set(['zod'])],
          ['/s/node_modules/other/index.js', new Set(['zod'])],
        ]),
        [chart],
      ),
    ).toEqual([]);
  });

  it('looks past loaders and queries in front of and after the name', () => {
    expect(
      undeclaredImports(new Map([[`${chart.dir}/src/a.tsx`, new Set(['!!raw-loader!zod?x'])]]), [
        chart,
      ]),
    ).toHaveLength(1);
  });
});

describe('staleEntries', () => {
  const owned: OwnedPackage[] = [
    {
      name: '@m/one',
      dir: '/site/node_modules/@m/one',
      kind: 'module',
      declared: new Set(),
      listed: new Set(['zod', 'classnames']),
    },
  ];
  const entries = [
    { module: '@m/one', name: 'zod', version: '3.24.1' },
    { module: '@m/one', name: 'classnames', version: '2.5.1' },
  ];

  it('reports an entry that no file of its module imports', () => {
    const requests = new Map([['/site/node_modules/@m/one/src/a.ts', new Set(['zod/lib', './b'])]]);
    expect(staleEntries(requests, owned, entries)).toEqual([
      expect.stringContaining('@m/one no longer imports classnames@2.5.1'),
    ]);
  });

  it('is quiet when every entry is used', () => {
    const requests = new Map([
      ['/site/node_modules/@m/one/src/a.ts', new Set(['zod', 'classnames'])],
    ]);
    expect(staleEntries(requests, owned, entries)).toEqual([]);
  });
});

describe('filesOutside', () => {
  it('reports compiled files from outside the allowed folders', () => {
    expect(
      filesOutside(
        [
          { identifier: '/s/node_modules/react/index.js' },
          { identifier: 'x', modules: [{ identifier: '/repo/node_modules/react/index.js' }] },
        ],
        ['/s'],
      ),
    ).toEqual(['/repo/node_modules/react/index.js']);
  });
});

describe('unlistedSourcePackages', () => {
  it('reports TypeScript or Sass source of a package that is not a module, library or core', () => {
    const problems = unlistedSourcePackages(
      [
        { identifier: '/s/node_modules/@openmrs/esm-patient-common-lib/src/index.ts' },
        { identifier: '/s/node_modules/@openmrs/esm-framework/src/internal.ts' },
        { identifier: `${chart.dir}/src/a.tsx` },
        { identifier: '/s/node_modules/lodash/merge.js' },
        { identifier: '/s/node_modules/x/types.d.ts' },
      ],
      [chart],
      new Set(['@openmrs/esm-framework']),
    );
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain('@openmrs/esm-patient-common-lib');
  });
});

describe('duplicatedPeers', () => {
  it('reports a peer library compiled from two installed copies', () => {
    const problems = duplicatedPeers(
      [
        { identifier: '/s/node_modules/react/index.js' },
        { identifier: '/s/node_modules/a/node_modules/react/index.js' },
        { identifier: '/s/node_modules/dayjs/index.js' },
      ],
      new Set(['react', 'dayjs']),
    );
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain('react is compiled in from 2 different installed copies');
  });
});

describe('describeErrors', () => {
  it('names the package and the missing name, without the list of names that do exist', () => {
    const [text] = describeErrors(
      [
        {
          message:
            "export 'launchWorkspace' (imported as 'launchWorkspace') was not found in '@openmrs/esm-framework' (possible exports: a, b, c)",
          moduleIdentifier: `javascript/auto|builtin:swc-loader!${chart.dir}/src/a.tsx`,
        },
      ],
      [chart],
    );
    expect(text).toContain(
      '@openmrs/esm-patient-chart-app imports "launchWorkspace" from @openmrs/esm-framework, which does not export it',
    );
    expect(text).not.toContain('possible exports');
  });
});

describe('compiledLibraries and libraryVersionProblems', () => {
  const nm = '/s/node_modules';
  const versions: Record<string, { name: string; version: string }> = {
    [`${nm}/zod`]: { name: 'zod', version: '3.24.1' },
    [`${nm}/o4-alt--zod--3.22.4`]: { name: 'zod', version: '3.22.4' },
    [`${nm}/react`]: { name: 'react', version: '18.3.1' },
  };
  const versionOf = (dir: string) => versions[dir];
  const file = `${chart.dir}/src/a.tsx`;

  it('records the version of the copy each import was resolved to, not the shared ones', () => {
    const found = compiledLibraries(
      new Map([
        [
          file,
          new Map([
            ['zod', `${nm}/o4-alt--zod--3.22.4/lib/index.mjs`],
            ['react', `${nm}/react/index.js`],
            ['./b', `${chart.dir}/src/b.ts`],
            ['node:path', 'node:path'],
          ]),
        ],
      ]),
      [chart],
      new Set(['react']),
      versionOf,
    );
    expect(found.problems).toEqual([]);
    expect(found.record).toEqual({ [chart.name]: { zod: '3.22.4' } });
  });

  it('reports an import resolved to something that is not a copy of the library', () => {
    const found = compiledLibraries(
      new Map([[file, new Map([['zod', `${nm}/react/index.js`]])]]),
      [chart],
      new Set(),
      versionOf,
    );
    expect(found.problems[0]).toMatch(/not a copy of zod/);
  });

  it('names the module, the library and both versions when they differ from the list', () => {
    const problems = libraryVersionProblems({ [chart.name]: { zod: '3.24.1', uuid: '8.3.2' } }, [
      { module: chart.name, name: 'zod', version: '3.22.4' },
    ]);
    expect(problems).toHaveLength(2);
    expect(problems.join('\n')).toMatch(
      /zod is compiled in at 3.24.1, but the module list says 3.22.4/,
    );
    expect(problems.join('\n')).toMatch(/uses uuid .* gives no version/);
    expect(
      libraryVersionProblems({ [chart.name]: { zod: '3.22.4' } }, [
        { module: chart.name, name: 'zod', version: '3.22.4' },
      ]),
    ).toEqual([]);
  });
});
