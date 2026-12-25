import { describe, expect, it } from 'vitest';
import {
  mockedForO3Problems,
  o3Needs,
  o3Pages,
  o3Routes,
  o3StartFile,
  o3VersionNumber,
  o4OnlyProblems,
} from './for-o3.ts';

const name = '@made-up/module';
const routes = {
  o4Routes: [
    { path: 'made-up', component: 'screen' },
    { path: 'made-up/places/:place', component: 'placeScreen' },
  ],
  extensions: [{ name: 'entry', slot: 'help-menu-slot', component: 'entry' }],
};

describe("a module's O3 version", () => {
  it('has one O3 page for each O4 route, at the same address', () => {
    expect(o3Pages(routes, name).map((page) => page.route)).toEqual([
      'made-up',
      'made-up/places/:place',
    ]);
  });

  it('keeps the pieces and drops the key O3 does not know', () => {
    const made = o3Routes(routes, name);
    expect(made['o4Routes']).toBeUndefined();
    expect(made['extensions']).toEqual(routes.extensions);
    expect(made['pages']).toHaveLength(2);
  });

  it('exports each page from the start file, inside a router, with all the module exports', () => {
    const start = o3StartFile(name, '/somewhere/src/index.js', routes);
    for (const page of o3Pages(routes, name)) {
      expect(start).toContain(`export const ${page.component} = getSyncLifecycle(`);
    }
    expect(start).toContain('export * from "/somewhere/src/index.js";');
    expect(start).toContain('BrowserRouter');
    expect(start).toContain('"placeScreen"');
  });

  it('asks the O3 site for no package of the foundation, and names the framework version', () => {
    const needs = o3Needs({ '@o4/backend': '*', '@openmrs/esm-framework': '*', swr: '2.x' }, 11);
    expect(Object.keys(needs)).toEqual([
      '@openmrs/esm-framework',
      'react',
      'react-router-dom',
      'swr',
    ]);
    expect(needs['@openmrs/esm-framework']).toBe('11.x');
  });

  it('marks the version number of a mocked module, and no other', () => {
    expect(o3VersionNumber('1.0.0', false)).toBe('1.0.0');
    expect(o3VersionNumber('1.0.0', true)).toBe('1.0.0-mocked');
    expect(o3VersionNumber('1.0.0-rc.1+build', true)).toBe('1.0.0-rc.1-mocked+build');
  });

  it('refuses a mocked module unless it was asked for', () => {
    expect(mockedForO3Problems(name, undefined, false)).toEqual([]);
    expect(mockedForO3Problems(name, 'the names are made up', true)).toEqual([]);
    const [problem] = mockedForO3Problems(name, 'the names are made up', false);
    expect(problem).toContain('--allow-mocked');
    expect(problem).toContain('the names are made up');
  });

  it('gives no O3 version to a module that declares o4Only, and wants a sentence', () => {
    expect(o4OnlyProblems(name, undefined)).toEqual([]);
    expect(o4OnlyProblems(name, 'It draws on a part only O4 has.')[0]).toContain(
      'It draws on a part only O4 has.',
    );
    expect(o4OnlyProblems(name, '  ')[0]).toContain('one sentence');
    expect(o4OnlyProblems(name, true)[0]).toContain('one sentence');
  });
});
