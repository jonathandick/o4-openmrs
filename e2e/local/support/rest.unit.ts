// Unit tests for how the checks' synthetic patients are named.
import { describe, expect, test } from 'vitest';
import { familyNameFor, randomLetters } from './rest.js';

describe('synthetic patient names', { tags: ['quick'] }, () => {
  test('recognisable, letters only, and different from run to run', () => {
    expect(familyNameFor('reset', 'qwert')).toBe('Localcheckresetqwert');
    expect(familyNameFor('found')).toMatch(/^Localcheckfound[a-z]{5}$/);
    expect(randomLetters(() => 0)).toBe('aaaaa');
    expect(randomLetters(() => 0.999)).toBe('zzzzz');
    expect(() => familyNameFor('Reset 1')).toThrow();
  });
});
