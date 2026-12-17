import { describe, expect, it } from 'vitest';
import { pathToActiveWhen } from './routing.ts';

/** A made-up place in the browser's address bar. */
function at(path: string): Location {
  const origin = 'http://example.test';
  const url = new URL(path, origin);
  return {
    origin,
    href: url.href,
    search: url.search,
    protocol: 'http:',
    host: url.host,
  } as Location;
}

describe('pathToActiveWhen', () => {
  const base = pathToActiveWhen('/openmrs/spa/home');

  it('matches the address itself, below it, with a slash, in capitals, with a query and a hash', () => {
    for (const path of [
      '/openmrs/spa/home',
      '/openmrs/spa/home/',
      '/openmrs/spa/home/deeper/still',
      '/OPENMRS/SPA/HOME',
      '/openmrs/spa/home?a=1',
      '/openmrs/spa/home#section',
    ]) {
      expect(base(at(path)), path).toBe(true);
    }
  });

  it('does not match a near miss or another page', () => {
    for (const path of ['/openmrs/spa/homes', '/openmrs/spa/hom', '/openmrs/spa', '/other']) {
      expect(base(at(path)), path).toBe(false);
    }
  });

  it('takes a path with no leading slash as if it had one', () => {
    expect(pathToActiveWhen('openmrs/spa/home')(at('/openmrs/spa/home'))).toBe(true);
  });

  it('reads a ":name" part as any one piece of the address', () => {
    const patient = pathToActiveWhen('/spa/patient/:uuid/chart');
    expect(patient(at('/spa/patient/abc-123/chart'))).toBe(true);
    expect(patient(at('/spa/patient/abc-123/chart/Summary'))).toBe(true);
    expect(patient(at('/spa/patient/chart'))).toBe(false);
  });

  it('matches only the address itself when asked for an exact match', () => {
    const exact = pathToActiveWhen('/spa/home', true);
    expect(exact(at('/spa/home'))).toBe(true);
    expect(exact(at('/spa/home/'))).toBe(true);
    expect(exact(at('/spa/home/deeper'))).toBe(false);
  });

  it('treats the characters of a path that mean something to a pattern as plain text', () => {
    const odd = pathToActiveWhen('/spa/a.b');
    expect(odd(at('/spa/a.b'))).toBe(true);
    expect(odd(at('/spa/axb'))).toBe(false);
  });
});
