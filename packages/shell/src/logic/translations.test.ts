import { describe, expect, it } from 'vitest';
import { mergeInto, splitNamespace, withOverrides } from './translations.ts';

describe('translation namespaces', () => {
  it('is a module on its own', () => {
    expect(splitNamespace('@openmrs/esm-login-app')).toEqual({
      module: '@openmrs/esm-login-app',
      slot: undefined,
      extension: undefined,
    });
  });
  it('can be one extension in one slot of a module', () => {
    expect(splitNamespace('@openmrs/esm-login-app___top-nav___logout')).toEqual({
      module: '@openmrs/esm-login-app',
      slot: 'top-nav',
      extension: 'logout',
    });
  });
});

describe('overrides', () => {
  it('lays each layer over the texts, a later layer winning', () => {
    const texts = { a: 'one', b: 'two' };
    const result = withOverrides(
      texts,
      [{ fr: { a: 'un' } }, { fr: { a: 'uno', c: 'trois' } }],
      'fr',
    );
    expect(result).toEqual({ a: 'uno', b: 'two', c: 'trois' });
  });
  it('ignores layers that hold no text for the language', () => {
    expect(withOverrides({ a: 'one' }, [{ es: { a: 'uno' } }], 'fr')).toEqual({ a: 'one' });
  });
  it('changes and returns the texts it is given', () => {
    const texts = { a: 'one' };
    expect(mergeInto(texts, { a: 'uno' })).toBe(texts);
    expect(texts.a).toBe('uno');
  });
});
