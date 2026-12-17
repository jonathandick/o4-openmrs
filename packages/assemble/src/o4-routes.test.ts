import { describe, expect, it } from 'vitest';
import {
  declaredRoutes,
  describeMissingScreen,
  generatedSource,
  overlapProblems,
  packageProblems,
  pagesWithAnAddress,
  refusalsBeforeCompiling,
  routeTable,
  withoutO4Routes,
  type ActiveWhen,
  type O3Page,
} from './o4-routes.ts';
import { parseO4Packages } from './o4-packages.ts';

const spa = '/openmrs/spa/';
/** single-spa's rule in short: a path claims its own address and everything below it. */
const activeWhen: ActiveWhen = (route) => {
  const want = route.split('/').filter(Boolean);
  return ({ pathname }) => {
    const have = pathname.split('/').filter(Boolean);
    return want.every((part, i) => part.startsWith(':') || part === have[i]);
  };
};
const everyAddress: O3Page = { module: '@o3/top-bar', route: '' };
const o3: O3Page[] = [
  everyAddress,
  { module: '@o3/home', route: 'home' },
  { module: '@o3/chart', routeRegex: '^patient/.+/chart' },
];
const pkg = (name: string, ...paths: string[]) => ({
  name,
  routes: { o4Routes: paths.map((path) => ({ path, component: 'screen' })) },
});
const problems = (...packages: ReturnType<typeof pkg>[]) =>
  overlapProblems(packages, o3, spa, activeWhen);

describe('the route table', () => {
  it('is in module order, then routes.json order', () => {
    expect(routeTable([pkg('a', 'x', 'y'), pkg('b', 'z')])).toEqual([
      { path: 'x', package: 'a', component: 'screen' },
      { path: 'y', package: 'a', component: 'screen' },
      { path: 'z', package: 'b', component: 'screen' },
    ]);
  });
  it('leaves the key the framework does not know out of what the page carries', () => {
    expect(withoutO4Routes({ o4Routes: [], extensions: [1] })).toEqual({ extensions: [1] });
  });
  it('reads a package with no o4Routes as having none', () => {
    expect(declaredRoutes({ name: 'a', routes: {} })).toEqual([]);
  });
});

describe('the package refusals', () => {
  it("refuses O3's pages key, naming the package and the key", () => {
    const [said] = packageProblems({ name: '@x/p', routes: { pages: [] } });
    expect(said).toContain('@x/p');
    expect(said).toContain('"pages"');
  });
  it('refuses a component that is not a plain JavaScript name, naming both', () => {
    const [said] = packageProblems({
      name: '@x/p',
      routes: { o4Routes: [{ path: 'a', component: 'bad name; x' }] },
    });
    expect(said).toContain('@x/p');
    expect(said).toContain('bad name; x');
  });
  it('accepts plain names', () => {
    expect(packageProblems(pkg('@x/p', 'a'))).toEqual([]);
  });
});

describe('one owner for each address', () => {
  it('finds the pages that are on every address by an address nobody could claim', () => {
    expect(pagesWithAnAddress(o3, spa, activeWhen).map((p) => p.module)).toEqual([
      '@o3/home',
      '@o3/chart',
    ]);
  });
  it('lets a route at an address only the every-address pages cover build', () => {
    expect(problems(pkg('@x/p', 'probe', 'probe/next', 'probe/:id'))).toEqual([]);
  });
  it('refuses a route at an O3 page address, naming both and the path', () => {
    const [said] = problems(pkg('@x/p', 'home'));
    expect(said).toContain('@x/p');
    expect(said).toContain('@o3/home');
    expect(said).toContain('"home"');
  });
  it('refuses a route below an address an O3 page claims from its beginning', () => {
    expect(problems(pkg('@x/p', 'home/below'))).toHaveLength(1);
  });
  it('refuses a route with a changing part where an O3 page claims the place', () => {
    const pages = [...o3, { module: '@o3/probe', route: 'probe/next' }];
    expect(overlapProblems([pkg('@x/p', 'probe/:id')], pages, spa, activeWhen)).toHaveLength(1);
  });
  it('tries a route against an O3 pattern', () => {
    const [said] = problems(pkg('@x/p', 'patient/o4/chart'));
    expect(said).toContain('@o3/chart');
  });
  it('refuses two O4 routes with the same path, naming both packages', () => {
    const [said] = problems(pkg('@x/a', 'probe/next'), pkg('@x/b', 'probe/next'));
    expect(said).toContain('@x/a');
    expect(said).toContain('@x/b');
    expect(said).toContain('probe/next');
  });
  it('allows a changing part beside a plain path in one package', () => {
    expect(problems(pkg('@x/a', 'probe/next', 'probe/:id'))).toEqual([]);
  });
});

describe('refusalsBeforeCompiling', () => {
  it('refuses nothing for a site with no O4 package', () => {
    expect(refusalsBeforeCompiling([], o3, spa, activeWhen, true)).toEqual([]);
  });
  it('refuses a comparison build of a site that has O4 packages, in plain words', () => {
    const [said] = refusalsBeforeCompiling([pkg('@x/p', 'a')], o3, spa, activeWhen, true);
    expect(said).toContain('@x/p');
    expect(said).toContain('--real-single-spa');
    expect(said).toContain("O3's own shell cannot draw them");
  });
});

describe('the generated file', () => {
  it('passes the start file on and re-exports each screen once', () => {
    expect(generatedSource('/a/index.js', ['one', 'two', 'one'])).toBe(
      '// Generated by o4-assemble. Do not edit. See packages/assemble/src/o4-routes.ts.\n' +
        'export * from "/a/index.js";\n' +
        'export { one, two } from "/a/index.js";\n',
    );
  });
  it("words the bundler's refusal with the package's name and the component", () => {
    const said = describeMissingScreen(
      "export 'notExported' (reexported as 'notExported') was not found in '/a/index.js'",
      '@x/p',
    );
    expect(said).toBe(
      '@x/p: its routes.json names the component notExported, which its start file does not export',
    );
    expect(describeMissingScreen('something else', '@x/p')).toBeUndefined();
  });
});

describe('--o4-package', () => {
  it('reads name=folder, more than once', () => {
    expect(Object.keys(parseO4Packages(['@a/b=./x', '@c/d=./y']))).toEqual(['@a/b', '@c/d']);
  });
  it('refuses a value without a folder and a name given twice', () => {
    expect(() => parseO4Packages(['@a/b'])).toThrow('--o4-package needs');
    expect(() => parseO4Packages(['@a/b=./x', '@a/b=./y'])).toThrow('twice');
  });
});
