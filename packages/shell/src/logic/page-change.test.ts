import { describe, expect, it } from 'vitest';
import { isBeforeMove, pageChange, type BeforeMove } from './page-change.ts';

const origin = 'http://localhost:8040';
const cancel = () => undefined;
function move(overrides: Partial<BeforeMove>): BeforeMove {
  return {
    appsByNewStatus: { MOUNTED: [] },
    totalAppChanges: 0,
    oldUrl: `${origin}/openmrs/spa/home`,
    newUrl: `${origin}/openmrs/spa/home`,
    cancelNavigation: cancel,
    ...overrides,
  };
}

describe('"the page is about to change"', () => {
  it('names the arriving page, the old and new address and the way to refuse', () => {
    const change = pageChange(
      move({
        totalAppChanges: 2,
        newUrl: `${origin}/openmrs/spa/patient-search`,
        appsByNewStatus: { MOUNTED: ['@openmrs/esm-patient-search-app-page-0'] },
      }),
      origin,
    );
    expect(change).toEqual({
      cancelNavigation: cancel,
      newPage: '@openmrs/esm-patient-search-app-page-0',
      oldUrl: `${origin}/openmrs/spa/home`,
      newUrl: `${origin}/openmrs/spa/patient-search`,
    });
  });

  it('never names the top bar, the developer tools or the help menu as the arriving page', () => {
    const change = pageChange(
      move({
        totalAppChanges: 3,
        newUrl: `${origin}/openmrs/spa/x`,
        appsByNewStatus: {
          MOUNTED: [
            '@openmrs/esm-primary-navigation-app-page-0',
            '@openmrs/esm-devtools-app-page-0',
            '@openmrs/esm-help-menu-app-page-0',
            '@openmrs/esm-home-app-page-0',
          ],
        },
      }),
      origin,
    );
    expect(change?.newPage).toBe('@openmrs/esm-home-app-page-0');
  });

  it('has no arriving page when only the top bar and the like are arriving', () => {
    const change = pageChange(
      move({
        totalAppChanges: 1,
        appsByNewStatus: { MOUNTED: ['@openmrs/esm-help-menu-app-page-0'] },
      }),
      origin,
    );
    expect(change).toBeDefined();
    expect(change?.newPage).toBeUndefined();
  });

  it('says nothing about a move that changes neither the pages nor the path', () => {
    expect(
      pageChange(move({ newUrl: `${origin}/openmrs/spa/home?tab=2#top` }), origin),
    ).toBeUndefined();
  });

  it('says it when the path changes inside one page, with no arriving page', () => {
    const change = pageChange(move({ newUrl: `${origin}/openmrs/spa/home/tab` }), origin);
    expect(change).toBeDefined();
    expect(change).not.toHaveProperty('newPage');
  });

  it('reads an address with no host as on this site', () => {
    expect(
      pageChange(move({ oldUrl: '/openmrs/spa/a', newUrl: '/openmrs/spa/b' }), origin),
    ).toBeDefined();
  });

  it('recognises the event of the page handling by its detail', () => {
    const good = new CustomEvent('x', {
      detail: { appsByNewStatus: { MOUNTED: [] }, cancelNavigation: cancel },
    });
    expect(isBeforeMove(good)).toBe(true);
    expect(isBeforeMove(new CustomEvent('x', { detail: { cancelNavigation: cancel } }))).toBe(
      false,
    );
    expect(isBeforeMove(new CustomEvent('x'))).toBe(false);
  });
});
