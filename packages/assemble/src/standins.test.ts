import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { o4ShellName, parseStandIns } from './standins.ts';

function folder(): string {
  const dir = mkdtempSync(path.join(tmpdir(), 'o4-standin-'));
  writeFileSync(path.join(dir, 'package.json'), '{"name":"x","version":"1.0.0"}');
  return dir;
}

describe('--stand-in', () => {
  it("takes O4's shell package from a folder", () => {
    const dir = folder();
    const options = parseStandIns([`${o4ShellName()}=${dir}`], false);
    expect(options.from[o4ShellName()]).toBe(dir);
  });

  it('still takes the two single-spa packages', () => {
    const dir = folder();
    expect(parseStandIns([`single-spa=${dir}`], false).from['single-spa']).toBe(dir);
  });

  it('refuses a package that cannot be replaced', () => {
    expect(() => parseStandIns([`react=${folder()}`], false)).toThrow(/only/);
  });

  it('refuses the same package twice, and a folder without a package.json', () => {
    const dir = folder();
    expect(() => parseStandIns([`single-spa=${dir}`, `single-spa=${dir}`], false)).toThrow(/twice/);
    expect(() => parseStandIns([`single-spa=${tmpdir()}/nonexistent-o4`], false)).toThrow(
      /package.json/,
    );
  });

  it('refuses the comparison build together with a replacement', () => {
    expect(() => parseStandIns([`single-spa=${folder()}`], true)).toThrow(
      /cannot be used together/,
    );
  });
});
