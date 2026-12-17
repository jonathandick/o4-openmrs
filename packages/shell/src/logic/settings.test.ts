import { describe, expect, it } from 'vitest';
import { missingSettings, withTrailingSlash } from './settings.ts';

describe('the site settings', () => {
  it('finds nothing wrong with both addresses present', () => {
    expect(missingSettings({ apiUrl: '/openmrs', spaPath: '/openmrs/spa' })).toEqual([]);
  });
  it('names the backend address when it is missing', () => {
    expect(missingSettings({ spaPath: '/openmrs/spa' })).toHaveLength(1);
    expect(missingSettings({ spaPath: '/openmrs/spa' })[0]).toContain('apiUrl');
  });
  it('names the app address when it is missing', () => {
    expect(missingSettings({ apiUrl: '/openmrs', spaPath: '' })[0]).toContain('spaPath');
  });
  it('names both when both are missing', () => {
    expect(missingSettings({})).toHaveLength(2);
  });
  it('gives the app address exactly one slash at its end', () => {
    expect(withTrailingSlash('/openmrs/spa')).toBe('/openmrs/spa/');
    expect(withTrailingSlash('/openmrs/spa/')).toBe('/openmrs/spa/');
  });
});
