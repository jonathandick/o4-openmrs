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
    const options = parseStandIns([`${o4ShellName()}=${dir}`]);
    expect(options.from[o4ShellName()]).toBe(dir);
  });

  it('refuses a package that cannot be replaced', () => {
    expect(() => parseStandIns([`react=${folder()}`])).toThrow(/only/);
  });

  it('refuses the same package twice, and a folder without a package.json', () => {
    const dir = folder();
    const shell = o4ShellName();
    expect(() => parseStandIns([`${shell}=${dir}`, `${shell}=${dir}`])).toThrow(/twice/);
    expect(() => parseStandIns([`${shell}=${tmpdir()}/nonexistent-o4`])).toThrow(/package.json/);
  });
});
