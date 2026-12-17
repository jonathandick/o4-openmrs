import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { nameLoaders, ownFiles, shellEnvironment } from './config.ts';
import { configMessage, describeConfigProblems, namespaceOf } from './check-config.ts';

describe('shellEnvironment', () => {
  it('writes the routes registry so no string can close the script element', () => {
    const env = shellEnvironment({ a: { x: '</script><script>' } }, ['/c1.json', '/c2.json']);
    expect(env['OMRS_ROUTES']).not.toContain('<');
    expect(JSON.parse(env['OMRS_ROUTES'] ?? '')).toEqual({
      routes: { a: { x: '</script><script>' } },
    });
    expect(env['OMRS_ESM_IMPORTMAP']).toBe('{"imports":{}}');
    expect(env['OMRS_CONFIG_URLS']).toBe('/c1.json;/c2.json');
  });
});

describe('ownFiles', () => {
  const dir = ['', 's', 'node_modules', '@openmrs', 'esm-login-app'].join(path.sep);
  const rule = ownFiles(dir);
  it("matches a module's own files only", () => {
    expect(rule.test(path.join(dir, 'src', 'index.ts'))).toBe(true);
    expect(rule.test(path.join(dir, 'node_modules', 'x', 'index.js'))).toBe(false);
    expect(rule.test(`${dir}-extra${path.sep}src${path.sep}index.ts`)).toBe(false);
  });
});

describe('nameLoaders', () => {
  it('gives every loader a name from its package and place, not from the rule list position', () => {
    const rules = nameLoaders(
      [
        { test: /\.ts$/, loader: 'swc', options: { a: 1 } },
        { test: /\.scss$/, use: ['style', { loader: 'css', options: {} }] },
        { oneOf: [{ use: 'sass' }] },
      ],
      'pkg',
    );
    expect(rules[0]?.['use']).toEqual([{ loader: 'swc', options: { a: 1 }, ident: 'o4:pkg:0' }]);
    expect(rules[0]?.['loader']).toBeUndefined();
    expect(rules[1]?.['use']).toEqual([
      { loader: 'style', ident: 'o4:pkg:1.0' },
      { loader: 'css', options: {}, ident: 'o4:pkg:1.1' },
    ]);
    expect(rules[2]?.oneOf?.[0]?.['use']).toEqual([{ loader: 'sass', ident: 'o4:pkg:2:0.0' }]);
  });
});

describe('check-config messages', () => {
  it('reads the key path out of the config system messages', () => {
    expect(
      configMessage(
        "Unknown config key '@openmrs/esm-login-app.chooseLocation.x' provided. Ignoring.",
      ),
    ).toEqual({
      keyPath: '@openmrs/esm-login-app.chooseLocation.x',
      message: "Unknown config key '@openmrs/esm-login-app.chooseLocation.x' provided. Ignoring.",
    });
    expect(
      configMessage(
        'Invalid configuration value sometimes for @openmrs/esm-login-app.showPasswordOnSeparateScreen: must be a boolean',
      )?.keyPath,
    ).toBe('@openmrs/esm-login-app.showPasswordOnSeparateScreen');
    expect(configMessage('Invalid configuration for @a/b.c: must be an array')?.keyPath).toBe(
      '@a/b.c',
    );
    expect(configMessage('Failed to load resource: 503')).toBeUndefined();
  });

  it('names the module of each bad key, the longest namespace first', () => {
    expect(namespaceOf('@a/b.c.d', ['@a/b', '@a/b.c'])).toBe('@a/b.c');
    expect(namespaceOf('@a/bc.d', ['@a/b'])).toBeUndefined();
  });

  it('reports keys for modules the site does not have', () => {
    const lines = describeConfigProblems(
      [{ keyPath: '@a/b.x', message: "Unknown config key '@a/b.x' provided. Ignoring." }],
      ['@a/b'],
      ['@a/b', '@c/d'],
    );
    expect(lines).toEqual([
      `@a/b: "x": Unknown config key '@a/b.x' provided. Ignoring.`,
      '@c/d: "@c/d" is not a module or settings namespace of this site. O3 ignores it without a message.',
    ]);
  });
});
