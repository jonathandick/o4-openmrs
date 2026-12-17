import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  fingerprint,
  pathTest,
  readSeamList,
  seamDir,
  seamRefusals,
  type SeamList,
} from './seam.ts';

const made: string[] = [];
afterEach(() => {
  for (const dir of made.splice(0)) rmSync(dir, { recursive: true, force: true });
});

/** A made-up install: the framework, and one package with one file. */
function install(frameworkVersion: string, file: string | undefined) {
  const root = mkdtempSync(path.join(tmpdir(), 'o4-seam-'));
  made.push(root);
  const write = (name: string, version: string): string => {
    const dir = path.join(root, ...name.split('/'));
    mkdirSync(path.join(dir, 'dist'), { recursive: true });
    writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name, version }));
    return dir;
  };
  write('@made-up/framework', frameworkVersion);
  const pieces = write('@made-up/pieces', '2.0.0');
  if (file !== undefined) writeFileSync(path.join(pieces, 'dist', 'render.js'), file);
  return (name: string): string | undefined =>
    name.startsWith('@made-up/') ? path.join(root, ...name.split('/')) : undefined;
}

const list = (over: Partial<SeamList['replacedFiles'][number]> = {}): SeamList => ({
  madeFor: { package: '@made-up/framework', version: '1.0.0' },
  doorAnswers: [],
  replacedFiles: [
    {
      package: '@made-up/pieces',
      version: '2.0.0',
      file: 'dist/render.js',
      sha256: fingerprint('as published'),
      with: './render',
    },
  ].map((entry) => ({ ...entry, ...over })),
});

describe('the two pins of the seam', () => {
  it('says nothing when the framework version and every replaced file are as listed', () => {
    expect(seamRefusals(list(), install('1.0.0', 'as published'))).toEqual([]);
  });

  it('one character changed in the O3 file: names the file', () => {
    const problems = seamRefusals(list(), install('1.0.0', 'as publisheD'));
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain('@made-up/pieces/dist/render.js');
    expect(problems[0]).toContain('is not the one');
  });

  it('the file missing: names the file', () => {
    const problems = seamRefusals(list(), install('1.0.0', undefined));
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain('@made-up/pieces/dist/render.js');
    expect(problems[0]).toContain('no such file');
  });

  it('a list entry that matches no file, or no package: names it', () => {
    const where = install('1.0.0', 'as published');
    expect(seamRefusals(list({ file: 'dist/gone.js' }), where)[0]).toContain(
      '@made-up/pieces/dist/gone.js',
    );
    expect(seamRefusals(list({ package: 'not-installed' }), where)[0]).toContain(
      'not-installed/dist/render.js',
    );
  });

  it('another version of the package a replaced file is in: names both versions', () => {
    const problems = seamRefusals(list({ version: '2.0.1' }), install('1.0.0', 'as published'));
    expect(problems[0]).toContain('2.0.0');
    expect(problems[0]).toContain('2.0.1');
  });

  it('another framework version: names the version found and the one the seam was made for', () => {
    const problems = seamRefusals(list(), install('1.1.0', 'as published'));
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain('@made-up/framework 1.1.0');
    expect(problems[0]).toContain('made for 1.0.0');
  });
});

describe('the list in the repo', () => {
  const real = readSeamList();

  it('names, for each replaced file, a file of packages/seam that exists', () => {
    const exports = (
      JSON.parse(readFileSync(path.join(seamDir, 'package.json'), 'utf8')) as {
        exports: Record<string, string>;
      }
    ).exports;
    for (const entry of real.replacedFiles) {
      expect(exports[entry.with], entry.file).toBeDefined();
      expect(entry.sha256).toMatch(/^[0-9a-f]{64}$/);
    }
  });

  it('names exactly the names the door writes out', () => {
    const door = readFileSync(path.join(seamDir, 'src', 'door.ts'), 'utf8');
    const block = /export \{([^}]*)\}/.exec(door)?.[1] ?? '';
    const names = block
      .split(',')
      .map(
        (part) =>
          part
            .trim()
            .split(/\s+as\s+/)
            .at(-1) ?? '',
      )
      .filter((name) => name !== '');
    expect([...names].sort()).toEqual([...real.doorAnswers].sort());
  });

  it('a replaced file is matched in any installed copy, and nowhere else', () => {
    const test = pathTest({ package: '@openmrs/esm-extensions', file: 'dist/render.js' });
    expect(test.test('/site/node_modules/@openmrs/esm-extensions/dist/render.js')).toBe(true);
    expect(test.test('C:\\site\\node_modules\\@openmrs\\esm-extensions\\dist\\render.js')).toBe(
      true,
    );
    expect(test.test('/site/node_modules/@openmrs/esm-extensions/dist/renderXjs')).toBe(false);
    expect(test.test('/site/node_modules/@openmrs/esm-extensions/dist/other/render.js')).toBe(
      false,
    );
  });
});
