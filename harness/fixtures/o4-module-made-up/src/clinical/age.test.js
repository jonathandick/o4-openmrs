// The made-up module's own tests (specs/o4-modules.md, "How a module's own tests are written and
// run"). Run by `npm run check:module`. Synthetic dates only.
import { describe, expect, it } from 'vitest';
import { ageInYears } from './age.js';

describe('ageInYears', () => {
  it('counts whole years on the birthday', () => {
    expect(ageInYears('2000-06-15', new Date(2020, 5, 15))).toBe(20);
  });

  it('does not count the year before the birthday', () => {
    expect(ageInYears('2000-06-15', new Date(2020, 5, 14))).toBe(19);
    expect(ageInYears('2000-06-15', new Date(2020, 0, 1))).toBe(19);
  });

  it('is 0 in the first year', () => {
    expect(ageInYears('2020-03-01', new Date(2020, 11, 31))).toBe(0);
  });
});
