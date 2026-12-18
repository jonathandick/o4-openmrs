// Unit tests for finding processes a run left behind outside Docker. Made-up process lists.
import { describe, expect, test } from 'vitest';
import {
  inContainer,
  leftBehind,
  parseProcStat,
  parsePsLine,
  type ProcessInfo,
} from './processes.js';

const own = '0::/user.slice/session-1.scope\n';
const container = '0::/system.slice/docker-0123abcd.scope\n';

function proc(pid: number, extra: Partial<ProcessInfo>): ProcessInfo {
  return {
    pid,
    group: 1,
    command: `p${String(pid)}`,
    marked: false,
    cgroup: own,
    zombie: false,
    ...extra,
  };
}

describe('parseProcStat', { tags: ['quick'] }, () => {
  test('reads the state and process group', () => {
    expect(parseProcStat('4242 (bash) S 1 4200 4200 0 -1')).toEqual({ state: 'S', group: 4200 });
  });
  test('a name with spaces and brackets does not confuse it', () => {
    expect(parseProcStat('7 (tmux: (1) server) Z 1 99 99 0')).toEqual({ state: 'Z', group: 99 });
  });
  test('nonsense gives null', () => {
    expect(parseProcStat('')).toBeNull();
  });
});

describe('parsePsLine', { tags: ['quick'] }, () => {
  test('reads one line of ps', () => {
    expect(parsePsLine('  501   500 S+   node server.js --port 8040')).toMatchObject({
      pid: 501,
      group: 500,
      command: 'node server.js --port 8040',
      zombie: false,
    });
    expect(parsePsLine(' 9 9 Z (sh)')?.zombie).toBe(true);
    expect(parsePsLine('')).toBeNull();
  });
});

describe('inContainer', { tags: ['quick'] }, () => {
  test('a docker control group other than our own', () => {
    expect(inContainer(container, own)).toBe(true);
    expect(inContainer(own, own)).toBe(false);
    expect(inContainer(null, own)).toBe(false);
  });
  test('when the checks themselves run inside a container, their own group does not count', () => {
    expect(inContainer(container, container)).toBe(false);
  });
});

describe('leftBehind (scenario 12)', { tags: ['quick'] }, () => {
  const run = { group: 700, ownCgroup: own, ignore: new Set([1]) };

  test("finds a process in the run's group and one that carries its marker", () => {
    const all = [
      proc(10, {}),
      proc(11, { group: 700, command: 'node serve.js' }),
      proc(12, { marked: true, group: 12, command: 'sleep 9999' }),
    ];
    expect(leftBehind(all, run).map((p) => p.pid)).toEqual([11, 12]);
  });

  test('nothing left behind when only unrelated processes run', () => {
    expect(leftBehind([proc(10, {}), proc(11, { group: 5 })], run)).toEqual([]);
  });

  test('zombies, ignored pids and processes inside containers are not counted', () => {
    const all = [
      proc(20, { group: 700, zombie: true }),
      proc(1, { marked: true }),
      proc(21, { marked: true, cgroup: container }),
    ];
    expect(leftBehind(all, run)).toEqual([]);
  });
});
