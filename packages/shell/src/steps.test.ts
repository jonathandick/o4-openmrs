// The list of steps is the contract with the checks: one named step for each "must" row of
// sections B and C of specs/o4-shell-stage-2.md, in the order they run. The list's file imports
// O3's framework, which is not installed here, so this test reads the file as text.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const source = readFileSync(new URL('./steps.ts', import.meta.url), 'utf8');
const listed = [...source.matchAll(/^\s*\[\s*'([BC]\d+)'/gm)].map((match) => match[1] ?? '');

/** The "must" rows of sections B and C (spec: 21 of B, 5 of C). */
const mustRows = [
  ...[1, 3, 5, 6, 7, 8, 9, 10, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24].map(
    (n) => `B${String(n)}`,
  ),
  ...[1, 2, 3, 4, 5].map((n) => `C${String(n)}`),
];

describe('the start-up steps', () => {
  it('has one step for each "must" row of sections B and C, and no other', () => {
    expect([...listed].sort()).toEqual([...mustRows].sort());
  });

  it('names each row once', () => {
    expect(new Set(listed).size).toBe(listed.length);
  });

  it('ends with the two steps that run in every case: the error page and the spinner, then "started"', () => {
    expect(listed.slice(-2)).toEqual(['B23', 'B24']);
  });

  it('hands the config files over (B6) after every module is registered (B17, B18) and before "started" (B24)', () => {
    const at = (row: string): number => listed.indexOf(row);
    expect(at('B6')).toBeGreaterThan(at('B17'));
    expect(at('B6')).toBeGreaterThan(at('B18'));
    expect(at('B6')).toBeLessThan(at('B24'));
  });

  it('starts fetching the config files (B5) before it hands them over (B6)', () => {
    expect(listed.indexOf('B5')).toBeLessThan(listed.indexOf('B6'));
  });

  it('sets the page-wide values (B1) first, since everything after reads them', () => {
    expect(listed[0]).toBe('B1');
  });

  it('watches the page language (C4) before the translation system starts (B19)', () => {
    expect(listed.indexOf('C4')).toBeLessThan(listed.indexOf('B19'));
  });

  it('shows the pages (B22) after the translations, the version and the calendars', () => {
    for (const row of ['B19', 'B20', 'B21']) {
      expect(listed.indexOf('B22')).toBeGreaterThan(listed.indexOf(row));
    }
  });
});
