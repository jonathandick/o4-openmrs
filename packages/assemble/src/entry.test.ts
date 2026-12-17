import { describe, expect, it } from 'vitest';
import { configProbeGlobal, entrySource, routesRegistry } from './entry.ts';

const modules = [
  {
    name: '@openmrs/esm-login-app',
    version: '11.0.0',
    start: '/site/node_modules/@openmrs/esm-login-app/src/index.ts',
    routes: { pages: [{ component: 'root', route: 'login' }] },
  },
  {
    name: '@madiro/esm-nutrition-app',
    version: '1.2.0',
    start: '/site/node_modules/@madiro/esm-nutrition-app/src/index.ts',
    routes: {},
  },
];

describe('entrySource', () => {
  const source = entrySource(modules, '/site/node_modules/@openmrs/esm-app-shell/src/index.ts');

  it('puts each module where O3 looks for it, as a lazy import of its start file', () => {
    expect(source).toContain(
      'window["_openmrs_esm_login_app"] = container(() => import(/* webpackChunkName: "_openmrs_esm_login_app" */ "/site/node_modules/@openmrs/esm-login-app/src/index.ts"));',
    );
    expect(source).toContain('window["_madiro_esm_nutrition_app"]');
  });

  it('loads no module before the page load event has been handled', () => {
    expect(source).toContain("window.addEventListener('load', () => setTimeout(resolve, 0)");
    expect(source).toContain("if (document.readyState === 'complete') resolve();");
    expect(source).toContain('loading ??= pageLoaded.then(load);');
    // The only way a module is loaded is through pageLoaded.
    expect(source).not.toContain('loading ??= load()');
  });

  it('loads the unmodified shell entry', () => {
    expect(source).toContain('import "/site/node_modules/@openmrs/esm-app-shell/src/index.ts";');
  });

  it('has no config probe unless asked', () => {
    expect(source).not.toContain(configProbeGlobal);
    const probed = entrySource(modules, '/shell/index.ts', { configProbe: true });
    expect(probed).toContain(`window["${configProbeGlobal}"]`);
    expect(probed).toContain('import("@openmrs/esm-framework/src/internal")');
  });

  it('never executes strings', () => {
    expect(source).not.toMatch(/\beval\b|new Function/);
  });
});

describe('routesRegistry', () => {
  it('adds each module version to its routes', () => {
    expect(routesRegistry(modules)).toEqual({
      '@openmrs/esm-login-app': {
        pages: [{ component: 'root', route: 'login' }],
        version: '11.0.0',
      },
      '@madiro/esm-nutrition-app': { version: '1.2.0' },
    });
  });
});

describe('entrySource with O4 shell', () => {
  const source = entrySource(modules, '', {
    o4Shell: {
      importName: '@o4/shell',
      settings: {
        apiUrl: '/openmrs',
        spaPath: '/openmrs/spa',
        env: 'production',
        configUrls: ['/a.json'],
      },
    },
  });

  it("hands the shell the site's settings and its own list of steps, in that order", () => {
    const configure = source.indexOf('configure(');
    const run = source.indexOf('start(steps);');
    expect(source).toContain('import(/* webpackChunkName: "run" */ "@o4/shell")');
    expect(source).toContain('({ configure, start, steps }) =>');
    expect(configure).toBeGreaterThan(-1);
    expect(run).toBeGreaterThan(configure);
    expect(source).toContain('"configUrls":["/a.json"]');
  });

  it('does not load the app shell of O3', () => {
    expect(source).not.toContain('esm-app-shell');
  });

  it('still defines each module before the start-up runs', () => {
    expect(source.indexOf('window["_openmrs_esm_login_app"]')).toBeLessThan(
      source.indexOf('start(steps);'),
    );
  });
});

describe('entrySource with O4 packages', () => {
  const o4Module = {
    name: '@o4/probe',
    version: '1.0.0',
    start: '/site/probe/index.js',
    routes: { o4Routes: [{ path: 'probe', component: 'screen' }], extensions: [] },
    o4: true,
    generated: '/gen/o4-probe.js',
  };
  const options = (routes: { path: string; package: string; component: string }[]) => ({
    o4Shell: { importName: '@o4/shell', settings: {}, routes },
  });
  const table = [{ path: 'probe', package: '@o4/probe', component: 'screen' }];

  it('imports the generated file in place of the start file', () => {
    const source = entrySource([o4Module], '', options(table));
    expect(source).toContain('*/ "/gen/o4-probe.js"');
    expect(source).not.toContain('/site/probe/index.js');
  });
  it("passes the route table as the shell's third argument", () => {
    expect(entrySource([o4Module], '', options(table))).toContain(
      `start(steps, undefined, ${JSON.stringify(table)});`,
    );
  });
  it('passes no route table when the site has none', () => {
    expect(entrySource(modules, '', options([]))).toContain('start(steps);');
  });
  it('registers the package under its name without the key the framework does not know', () => {
    const registry = routesRegistry([o4Module]);
    expect(registry['@o4/probe']).toEqual({ extensions: [], version: '1.0.0' });
  });
});
