import { describe, expect, it } from 'vitest';
import { hasOwnAddress, pageList, pagesOn, routeIsOn, type PageEntry } from './pages-on.ts';

const page = (over: Partial<PageEntry>): PageEntry => ({
  module: 'm',
  component: 'root',
  place: 'omrs-apps-container',
  ...over,
});
const on = (entry: PageEntry, address: string, flags: string[] = []): boolean =>
  pagesOn({ pages: [entry] }, address, flags).pages.length === 1;

describe('pagesOn', () => {
  it('"begins with": the address, below it, a closing slash, capitals, "?" and "#"; no near miss', () => {
    const home = page({ route: 'home' });
    for (const address of ['home', 'home/below', 'home/', 'HOME', 'home?x=1', 'home#x', '/home']) {
      expect(on(home, address), address).toBe(true);
    }
    for (const address of ['homex', 'x/home', '']) expect(on(home, address), address).toBe(false);
  });

  it('a part that begins with ":" stands for any one part', () => {
    const one = page({ route: 'patient/:uuid/edit' });
    expect(on(one, 'patient/abc/edit')).toBe(true);
    expect(on(one, 'patient/edit')).toBe(false);
  });

  it('a pattern is matched against the path alone', () => {
    const chart = page({ routeRegex: '^patient/.+/chart' });
    expect(on(chart, 'patient/abc/chart/visits?x=1#y')).toBe(true);
    expect(on(chart, '/patient/abc/chart')).toBe(true);
    expect(on(chart, 'x/patient/abc/chart')).toBe(false);
    expect(on(page({ routeRegex: '^$' }), '?x=1')).toBe(true);
  });

  it('always, never, and no rule at all', () => {
    expect(on(page({ route: true }), 'anything/at/all')).toBe(true);
    expect(on(page({ route: false }), 'home')).toBe(false);
    expect(on(page({}), 'home')).toBe(false);
  });

  it('behind a flag: on only when the flag is named as on', () => {
    const flagged = page({ route: 'beds', flag: 'bedmanagement-module' });
    expect(on(flagged, 'beds')).toBe(false);
    expect(on(flagged, 'beds', ['other'])).toBe(false);
    expect(on(flagged, 'beds', ['bedmanagement-module'])).toBe(true);
  });

  it('two pages claiming one address are both on, in the order of the list', () => {
    const a = page({ module: 'a', route: 'home' });
    const b = page({ module: 'b', routeRegex: '^home' });
    expect(pagesOn({ pages: [a, b] }, 'home').pages).toEqual([a, b]);
  });

  it('"no page": no O4 route and no page with an address of its own', () => {
    const topBar = page({ routeRegex: '^(?!login)', place: 'omrs-top-nav-app-container' });
    const always = page({ route: true });
    const home = page({ route: 'home' });
    const site = { pages: [topBar, always, home], o4Routes: [{ path: 'o4/hello' }] };
    expect(pagesOn(site, 'home/x').noPage).toBe(false);
    expect(pagesOn(site, 'o4/hello').noPage).toBe(false);
    const nowhere = pagesOn(site, 'nowhere');
    expect(nowhere.noPage).toBe(true);
    expect(nowhere.pages).toEqual([topBar, always]);
    expect(hasOwnAddress(topBar)).toBe(false);
  });
});

describe('routeIsOn', () => {
  it('matches part by part; "*" last means anything below', () => {
    expect(routeIsOn({ path: 'o4/hello' }, 'O4/hello/?x=1')).toBe(true);
    expect(routeIsOn({ path: 'o4/hello' }, 'o4/hello/more')).toBe(false);
    expect(routeIsOn({ path: 'o4/:id/*' }, 'o4/7/a/b')).toBe(true);
    expect(routeIsOn({ path: 'o4/:id/*' }, 'o4')).toBe(false);
  });
});

describe('pageList', () => {
  it('lists every page by module name, with its rule as written, its place and its flag', () => {
    const list = pageList({
      'b-app': { pages: [{ component: 'root', route: 'b', featureFlag: 'f' }], version: '1' },
      'a-app': {
        pages: [
          { component: 'bar', routeRegex: '^x', containerDomId: 'top' },
          { component: 'tools', route: true },
          { route: 'no-component' },
        ],
      },
      'c-app': { extensions: [] },
    });
    expect(list).toEqual([
      { module: 'a-app', component: 'bar', routeRegex: '^x', place: 'top' },
      { module: 'a-app', component: 'tools', route: true, place: 'omrs-apps-container' },
      { module: 'b-app', component: 'root', route: 'b', place: 'omrs-apps-container', flag: 'f' },
    ]);
  });
});
