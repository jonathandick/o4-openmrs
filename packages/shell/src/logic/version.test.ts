import { describe, expect, it } from 'vitest';
import { applicationVersionOf } from './version.ts';

const translate = (key: string): string => `<${key}>`;

describe('the site version', () => {
  it('is nothing when the module list has none', () => {
    expect(applicationVersionOf(undefined, false, translate)).toBeUndefined();
    expect(applicationVersionOf('  ', false, translate)).toBeUndefined();
  });
  it('is the listed version as it is', () => {
    expect(applicationVersionOf('3.8.0', false, translate)).toBe('3.8.0');
  });
  it('says "prerelease" in words, and "local" for a local build', () => {
    expect(applicationVersionOf('prerelease', false, translate)).toBe('<prereleaseVersion>');
    expect(applicationVersionOf('prerelease', true, translate)).toBe('<localVersion>');
  });
});
