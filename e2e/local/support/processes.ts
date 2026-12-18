// Scenario 12: "When it has finished, no process that it started is still running outside
// Docker." Every run of the script is given its own process group and a marker in its
// environment; afterwards the machine's processes are searched for either.
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';

/** The environment variable every process started by a run of the script inherits. */
export const markerName = 'O4_LOCAL_CHECK_RUN';

export interface ProcessInfo {
  pid: number;
  /** Process group, or null if it could not be read. */
  group: number | null;
  command: string;
  /** True if the process carries this run's marker in its environment. */
  marked: boolean;
  /** Linux: which control group the process is in. Containers have their own. */
  cgroup: string | null;
  zombie: boolean;
}

/**
 * /proc/<pid>/stat: "pid (name) state ppid pgrp ...". The name may itself contain spaces
 * and brackets, so everything is read from after the last ")".
 */
export function parseProcStat(stat: string): { state: string; group: number } | null {
  const rest = stat
    .slice(stat.lastIndexOf(')') + 1)
    .trim()
    .split(/\s+/);
  const state = rest[0];
  const group = Number(rest[2]);
  if (state === undefined || !Number.isInteger(group)) return null;
  return { state, group };
}

/** One line of `ps -axo pid=,pgid=,stat=,command=`. */
export function parsePsLine(line: string): ProcessInfo | null {
  const match = /^\s*(\d+)\s+(\d+)\s+(\S+)\s+(.*)$/.exec(line);
  if (match === null) return null;
  const [, pid = '', group = '', state = '', command = ''] = match;
  return {
    pid: Number(pid),
    group: Number(group),
    command,
    marked: false,
    cgroup: null,
    zombie: state.startsWith('Z'),
  };
}

/** Is this control group a container's, and not the one the checks themselves run in? */
export function inContainer(cgroup: string | null, ownCgroup: string | null): boolean {
  if (cgroup === null || cgroup === ownCgroup) return false;
  return /docker|containerd|buildkit|libpod|kubepods/.test(cgroup);
}

/**
 * The processes a finished run left behind outside Docker: those in its process group or
 * carrying its marker, that are still alive and not inside a container.
 */
export function leftBehind(
  all: ProcessInfo[],
  run: { group: number; ownCgroup: string | null; ignore: ReadonlySet<number> },
): ProcessInfo[] {
  return all.filter(
    (p) =>
      !p.zombie &&
      !run.ignore.has(p.pid) &&
      (p.marked || p.group === run.group) &&
      !inContainer(p.cgroup, run.ownCgroup),
  );
}

function readOrNull(file: string): string | null {
  try {
    return readFileSync(file, 'utf8');
  } catch {
    return null;
  }
}

export function ownCgroup(): string | null {
  return readOrNull('/proc/self/cgroup');
}

/** Every process on the machine that this user can see. */
export function listProcesses(marker: string): ProcessInfo[] {
  if (process.platform === 'linux') {
    const found: ProcessInfo[] = [];
    for (const entry of readdirSync('/proc')) {
      if (!/^\d+$/.test(entry)) continue;
      const stat = readOrNull(`/proc/${entry}/stat`);
      if (stat === null) continue; // gone in the meantime
      const parsed = parseProcStat(stat);
      const environment = readOrNull(`/proc/${entry}/environ`) ?? '';
      found.push({
        pid: Number(entry),
        group: parsed?.group ?? null,
        command: (readOrNull(`/proc/${entry}/cmdline`) ?? '').split('\0').join(' ').trim(),
        marked: environment.split('\0').includes(`${markerName}=${marker}`),
        cgroup: readOrNull(`/proc/${entry}/cgroup`),
        zombie: parsed?.state === 'Z',
      });
    }
    return found;
  }
  // macOS and others: process groups only. `ps` comes with the system.
  const listing = execFileSync('ps', ['-axo', 'pid=,pgid=,stat=,command='], { encoding: 'utf8' });
  return listing
    .split('\n')
    .map(parsePsLine)
    .filter((p): p is ProcessInfo => p !== null);
}

export function describeProcesses(processes: ProcessInfo[]): string {
  return processes.map((p) => `  pid ${String(p.pid)}: ${p.command}`).join('\n');
}
