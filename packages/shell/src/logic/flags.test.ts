import { describe, expect, it, vi } from 'vitest';
import { enableFlags, flagsToEnable, optionalBackendFlags } from './flags.ts';

describe('flags a config file lists', () => {
  const flags = { a: { enabled: false, label: 'A' }, b: { enabled: false, label: 'B' } };

  it('switches on the flags listed that exist, keeping the rest of each flag', () => {
    const result = enableFlags(flags, ['a']);
    expect(result.flags['a']).toEqual({ enabled: true, label: 'A' });
    expect(result.flags['b']).toEqual({ enabled: false, label: 'B' });
    expect(result.missing).toEqual([]);
  });

  it('names a flag that does not exist and changes nothing else', () => {
    const result = enableFlags(flags, ['nope']);
    expect(result.missing).toEqual(['nope']);
    expect(result.flags).toEqual(flags);
  });

  it('does not change the flags it was given', () => {
    enableFlags(flags, ['a']);
    expect(flags['a'].enabled).toBe(false);
  });

  it('counts a flag listed twice once', () => {
    expect(enableFlags(flags, ['nope', 'nope']).missing).toEqual(['nope']);
  });
});

describe('flags an optional backend module calls for', () => {
  const feature = { flagName: 'fhir', label: 'FHIR', description: 'Uses FHIR' };
  const modules = [
    ['@x/one', { optionalBackendDependencies: { fhir2: { version: '>=2.0.0', feature } } }],
    ['@x/two', { optionalBackendDependencies: { other: '>=1.0.0' } }],
    ['@x/three', {}],
  ] as const;

  it('reads the declared descriptors, and not a bare version', () => {
    const declared = optionalBackendFlags(modules);
    expect([...declared.keys()]).toEqual(['fhir2']);
  });

  it('warns about a descriptor whose flag lacks a label', () => {
    const warn = vi.fn();
    const found = optionalBackendFlags(
      [
        [
          '@x/bad',
          {
            optionalBackendDependencies: {
              b: { version: '1', feature: { flagName: 'f', label: '', description: 'd' } },
            },
          },
        ],
      ],
      warn,
    );
    expect(found.size).toBe(0);
    expect(warn).toHaveBeenCalledOnce();
  });

  it('switches on the flag when the backend module is installed at a suitable version', () => {
    const declared = optionalBackendFlags(modules);
    expect(flagsToEnable(declared, [{ uuid: 'fhir2', version: '2.1.0' }])).toEqual([feature]);
  });

  it('leaves it off when the backend module is missing or too old', () => {
    const declared = optionalBackendFlags(modules);
    expect(flagsToEnable(declared, [])).toEqual([]);
    expect(flagsToEnable(declared, [{ uuid: 'fhir2', version: '1.9.0' }])).toEqual([]);
    expect(flagsToEnable(declared, [{ uuid: 'unrelated', version: '9.9.9' }])).toEqual([]);
  });

  it('accepts a pre-release version of the backend module', () => {
    const declared = optionalBackendFlags(modules);
    expect(flagsToEnable(declared, [{ uuid: 'fhir2', version: '2.1.0-SNAPSHOT' }])).toEqual([
      feature,
    ]);
  });
});
