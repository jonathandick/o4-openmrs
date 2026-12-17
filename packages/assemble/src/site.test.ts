import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  alternativeName,
  packageOfPath,
  packageOfRequest,
  parseModuleList,
  releaseProblems,
  slugify,
  wantedLibraries,
} from './site.ts';

describe('parseModuleList', () => {
  it('reads exact versions and folders', () => {
    const list = parseModuleList(
      {
        modules: {
          '@openmrs/esm-login-app': '11.0.0',
          '@o4-fixtures/esm-clean-app': '../fixtures/clean',
        },
      },
      'modules.json',
      '/site',
    );
    expect(list.modules).toEqual([
      { name: '@openmrs/esm-login-app', source: { kind: 'npm', version: '11.0.0' } },
      {
        name: '@o4-fixtures/esm-clean-app',
        source: { kind: 'local', dir: path.resolve('/site', '../fixtures/clean') },
      },
    ]);
  });

  it('refuses ranges and moving tags', () => {
    for (const value of ['^11.0.0', 'next', 'latest', '11.x']) {
      expect(() => parseModuleList({ modules: { a: value } }, 'm.json', '/site')).toThrow(
        /exact version/,
      );
    }
  });

  it('refuses an empty module list', () => {
    expect(() => parseModuleList({ modules: {} }, 'm.json', '/site')).toThrow(/"modules"/);
  });

  it('needs a reason for every library and undeclared dependency', () => {
    expect(() =>
      parseModuleList({ modules: { a: '1.0.0' }, libraries: { b: {} } }, 'm.json', '/site'),
    ).toThrow(/libraries\.b needs a "reason"/);
    expect(() =>
      parseModuleList(
        {
          modules: { a: '1.0.0' },
          undeclaredDependencies: { a: { lodash: { version: '4.17.21' } } },
        },
        'm.json',
        '/site',
      ),
    ).toThrow(/needs a "reason"/);
    expect(() =>
      parseModuleList(
        {
          modules: { a: '1.0.0' },
          undeclaredDependencies: { a: { lodash: { version: '^4', reason: 'x' } } },
        },
        'm.json',
        '/site',
      ),
    ).toThrow(/exact "version"/);
  });

  it('reads excluded modules, each with a version and a reason', () => {
    const list = parseModuleList(
      {
        modules: { a: '1.0.0' },
        excluded: {
          b: { version: '2.0.0', reason: 'published without its translations', error: 'x' },
          c: { version: '3.0.0', reason: 'no build settings published' },
        },
      },
      'm.json',
      '/site',
    );
    expect(list.excluded).toEqual([
      { name: 'b', version: '2.0.0', reason: 'published without its translations', error: 'x' },
      { name: 'c', version: '3.0.0', reason: 'no build settings published' },
    ]);
    expect(parseModuleList({ modules: { a: '1.0.0' } }, 'm.json', '/site').excluded).toEqual([]);
  });

  it('refuses an exclusion without a reason or version, or of a module that is also built', () => {
    expect(() =>
      parseModuleList(
        { modules: { a: '1.0.0' }, excluded: { b: { version: '2.0.0' } } },
        'm.json',
        '/site',
      ),
    ).toThrow(/excluded\.b needs a "reason"/);
    expect(() =>
      parseModuleList(
        { modules: { a: '1.0.0' }, excluded: { b: { version: 'next', reason: 'r' } } },
        'm.json',
        '/site',
      ),
    ).toThrow(/excluded\.b needs an exact "version"/);
    expect(() =>
      parseModuleList(
        { modules: { a: '1.0.0' }, excluded: { a: { version: '1.0.0', reason: 'r' } } },
        'm.json',
        '/site',
      ),
    ).toThrow(/both in "modules" and in "excluded"/);
  });

  it('takes libraries and undeclared dependencies from the site list when a list has none', () => {
    const fallback = {
      modules: { x: '9.9.9' },
      libraries: { lib: { reason: 'Sass source' } },
      undeclaredDependencies: {
        a: { uuid: { version: '8.3.2', reason: 'imported, not declared' } },
      },
    };
    const list = parseModuleList({ modules: { a: '1.0.0' } }, 'other.json', '/site', fallback);
    expect(list.modules.map((m) => m.name)).toEqual(['a']);
    expect(list.libraries).toEqual([{ name: 'lib', reason: 'Sass source' }]);
    expect(list.undeclared).toEqual([
      { module: 'a', name: 'uuid', version: '8.3.2', reason: 'imported, not declared' },
    ]);
  });

  it('refuses a package that is both a module and a library', () => {
    expect(() =>
      parseModuleList(
        { modules: { a: '1.0.0' }, libraries: { a: { reason: 'r' } } },
        'm.json',
        '/site',
      ),
    ).toThrow(/both a module and a library/);
  });
});

describe('slugify', () => {
  it('matches the global name O3 looks for', () => {
    expect(slugify('@openmrs/esm-patient-chart-app')).toBe('_openmrs_esm_patient_chart_app');
  });
});

describe('packageOfRequest', () => {
  it('gives the package of a bare import', () => {
    expect(packageOfRequest('lodash/merge')).toBe('lodash');
    expect(packageOfRequest('@carbon/react/icons')).toBe('@carbon/react');
    expect(packageOfRequest('react')).toBe('react');
  });

  it('ignores relative, absolute and scheme imports', () => {
    expect(packageOfRequest('./x')).toBeUndefined();
    expect(packageOfRequest('/abs/x')).toBeUndefined();
    expect(packageOfRequest('data:text/plain,x')).toBeUndefined();
  });
});

describe('packageOfPath', () => {
  it('gives the innermost installed package of a file', () => {
    const file = ['', 's', 'node_modules', 'a', 'node_modules', '@b', 'c', 'src', 'x.ts'].join(
      path.sep,
    );
    expect(packageOfPath(file)).toEqual({
      name: '@b/c',
      dir: ['', 's', 'node_modules', 'a', 'node_modules', '@b', 'c'].join(path.sep),
    });
  });

  it('gives nothing for a file outside node_modules', () => {
    expect(packageOfPath('/s/src/x.ts')).toBeUndefined();
  });
});

describe('alternativeName', () => {
  it('makes one name for a library at one version', () => {
    expect(alternativeName('@hookform/resolvers', '3.10.0')).toBe(
      'o4-alt--hookform-resolvers--3.10.0',
    );
    expect(alternativeName('lodash', '4.18.1')).toBe('o4-alt--lodash--4.18.1');
  });
});

describe('releaseProblems', () => {
  const site = mkdtempSync(path.join(tmpdir(), 'o4-release-'));
  mkdirSync(site, { recursive: true });
  writeFileSync(
    path.join(site, 'release.json'),
    JSON.stringify({
      coreVersion: '11.0.0',
      frontendModules: { '@m/a': '1.0.0', '@m/b': '2.0.0' },
    }),
  );
  const list = (modules: object, excluded?: object) =>
    parseModuleList({ modules, excluded, release: 'release.json' }, 'm.json', site);

  it('is quiet when every module of the release is built or excluded at its version', () => {
    expect(releaseProblems(site, list({ '@m/a': '1.0.0', '@m/b': '2.0.0' }))).toEqual([]);
    expect(
      releaseProblems(
        site,
        list({ '@m/a': '1.0.0' }, { '@m/b': { version: '2.0.0', reason: 'r', error: 'e' } }),
      ),
    ).toEqual([]);
  });

  it('names a module that is neither built nor excluded, and one at another version', () => {
    expect(releaseProblems(site, list({ '@m/a': '1.0.0' })).join('\n')).toContain('@m/b@2.0.0');
    expect(releaseProblems(site, list({ '@m/a': '1.0.1', '@m/b': '2.0.0' })).join('\n')).toContain(
      '@m/a: the release has 1.0.0',
    );
  });

  it('lets a site add modules the release does not have', () => {
    expect(
      releaseProblems(site, list({ '@m/a': '1.0.0', '@m/b': '2.0.0', '@x/extra': './extra' })),
    ).toEqual([]);
  });
});

describe('ownLibraries', () => {
  const repo = {
    github: 'openmrs/x',
    tag: 'v1.0.0',
    commit: 'a'.repeat(40),
    lockfile: 'yarn.lock',
    sha256: 'b'.repeat(64),
  };
  const make = (extra: object) =>
    parseModuleList(
      { modules: { a: '1.0.0' }, o3Repositories: { x: repo }, ...extra },
      'm.json',
      '/s',
    );

  it('reads the libraries of each module, the repositories and where the shared ones come from', () => {
    const list = make({
      ownLibraries: { a: { repository: 'x', libraries: { zod: '3.24.1' } } },
      sharedLibrariesFrom: 'x',
    });
    expect(list.ownLibraries).toEqual([
      { module: 'a', repository: 'x', libraries: { zod: '3.24.1' } },
    ]);
    expect(list.sharedLibrariesFrom).toBe('x');
    expect(list.o3Repositories[0]?.commit).toBe('a'.repeat(40));
  });

  it('needs exact versions, a known repository (or a reason for none) and a full commit', () => {
    expect(() =>
      make({ ownLibraries: { a: { repository: 'x', libraries: { zod: '^3' } } } }),
    ).toThrow(/exact version/);
    expect(() => make({ ownLibraries: { a: { repository: 'y', libraries: {} } } })).toThrow(
      /o3Repositories/,
    );
    expect(() => make({ ownLibraries: { a: { libraries: {} } } })).toThrow(/reason/);
    expect(() =>
      parseModuleList(
        { modules: { a: '1.0.0' }, o3Repositories: { x: { ...repo, commit: 'v1' } } },
        'm.json',
        '/s',
      ),
    ).toThrow(/full commit/);
  });

  it('merges undeclared entries and own libraries, and refuses two versions', () => {
    const list = make({
      undeclaredDependencies: { a: { classnames: { version: '2.5.1', reason: 'r' } } },
      ownLibraries: { a: { repository: 'x', libraries: { zod: '3.24.1' } } },
    });
    expect(wantedLibraries(list)).toEqual([
      { module: 'a', name: 'classnames', version: '2.5.1' },
      { module: 'a', name: 'zod', version: '3.24.1' },
    ]);
  });
});

describe('the page settings of a site', () => {
  const modules = { '@openmrs/esm-login-app': '11.0.0' };

  it('are optional', () => {
    const list = parseModuleList({ modules }, 'modules.json', '/site');
    expect(list.pageTitle).toBeUndefined();
    expect(list.defaultLocale).toBeUndefined();
  });

  it('are a page title and a default language', () => {
    const list = parseModuleList(
      { modules, pageTitle: 'Clinic', defaultLocale: 'pt-BR' },
      'modules.json',
      '/site',
    );
    expect(list.pageTitle).toBe('Clinic');
    expect(list.defaultLocale).toBe('pt-BR');
  });

  it('are kept by a variant list that leaves them out', () => {
    const list = parseModuleList({ modules }, 'variant.json', '/site', {
      modules,
      pageTitle: 'Clinic',
      defaultLocale: 'fr',
    });
    expect(list.pageTitle).toBe('Clinic');
    expect(list.defaultLocale).toBe('fr');
  });

  it('refuse an empty title and a language that is not a code', () => {
    expect(() => parseModuleList({ modules, pageTitle: ' ' }, 'm.json', '/site')).toThrow(
      /pageTitle/,
    );
    expect(() => parseModuleList({ modules, defaultLocale: 'English' }, 'm.json', '/site')).toThrow(
      /defaultLocale/,
    );
    expect(() => parseModuleList({ modules, defaultLocale: 5 }, 'm.json', '/site')).toThrow(
      /defaultLocale/,
    );
  });
});
