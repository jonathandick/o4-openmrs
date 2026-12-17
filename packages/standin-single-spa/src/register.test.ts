import { describe, expect, it } from 'vitest';
import { registerApplication } from './index.ts';

describe('registerApplication refuses what cannot work', () => {
  const never = (): boolean => false;
  it('a name that is not a non-empty string', () => {
    expect(() => {
      registerApplication('', {}, never);
    }).toThrow(/1st argument/);
  });
  it('a page with nothing to load', () => {
    expect(() => {
      registerApplication('page', undefined, never);
    }).toThrow(/2nd argument/);
  });
  it('a page with no way to say when it is on screen', () => {
    expect(() => {
      registerApplication('page', {}, 'not a function');
    }).toThrow(/3rd argument/);
  });
  it('a configuration object with a key it does not know', () => {
    expect(() => {
      registerApplication({ name: 'page', app: {}, activeWhen: never, color: 'red' });
    }).toThrow(/Invalid keys: color/);
  });
});
