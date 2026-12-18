// Unit tests for the bare command path the script is run with.
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, test } from 'vitest';
import {
  allowedOnBarePath,
  chooseTools,
  forbiddenTools,
  macosShellTools,
  prepareBarePath,
  requiredTools,
} from './bare-path.js';

describe('the list of tools', { tags: ['quick'] }, () => {
  test('holds nothing that must not be findable', () => {
    for (const name of forbiddenTools) {
      expect(macosShellTools as readonly string[]).not.toContain(name);
      expect(allowedOnBarePath(name)).toBe(false);
    }
  });
  test("docker, git and docker's own helpers are allowed", () => {
    expect(allowedOnBarePath('docker')).toBe(true);
    expect(allowedOnBarePath('git')).toBe(true);
    expect(allowedOnBarePath('docker-credential-osxkeychain')).toBe(true);
  });
  test.each(['node', 'npm', 'npx', 'java', 'mysql', 'mariadb'])('%s is not allowed', (name) => {
    expect(allowedOnBarePath(name)).toBe(false);
  });
  test.each(['timeout', 'ss', 'sha256sum', 'tac', 'flock', 'setsid', 'nproc', 'wget', 'ip', 'jq'])(
    '%s is not allowed: Linux has it, a Mac does not',
    (name) => {
      expect(allowedOnBarePath(name)).toBe(false);
    },
  );
});

describe('chooseTools', { tags: ['quick'] }, () => {
  test('takes allowed tools only, from the first folder that has each', () => {
    const chosen = chooseTools([
      { dir: '/opt/node/bin', names: ['node', 'npm'] },
      { dir: '/usr/local/bin', names: ['docker', 'git'] },
      { dir: '/usr/bin', names: ['git', 'sed', 'java', 'timeout'] },
    ]);
    expect([...chosen]).toEqual([
      ['docker', '/usr/local/bin/docker'],
      ['git', '/usr/local/bin/git'],
      ['sed', '/usr/bin/sed'],
    ]);
  });
});

describe('prepareBarePath', { tags: ['quick'] }, () => {
  test('on this machine: links only allowed tools, and never node or npm', () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'o4-bare-path-'));
    try {
      const prepared = prepareBarePath(dir);
      const names = readdirSync(dir);
      expect(names.every(allowedOnBarePath)).toBe(true);
      expect(names).not.toContain('node');
      expect(names).not.toContain('npm');
      expect(names).toContain('sh');
      // Anything required that this machine lacks is reported, not silently left out.
      for (const name of requiredTools) {
        expect(names.includes(name) || prepared.missing.includes(name)).toBe(true);
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
