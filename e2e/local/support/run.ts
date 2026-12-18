// Running scripts/local.sh as the spec's contract says: from the repo folder (the fresh
// clone), with a command path that holds only docker, git and basic shell tools, timed with
// this process's own clock. After each run the machine is searched for processes the run
// left behind outside Docker.
import { spawn } from 'node:child_process';
import { accessSync, constants, existsSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { barePathDir, cloneDir, contractScript, repoRoot, scriptOverride } from './env.js';
import { prepareBarePath } from './bare-path.js';
import { lastLines } from './messages.js';
import {
  describeProcesses,
  leftBehind,
  listProcesses,
  markerName,
  ownCgroup,
  type ProcessInfo,
} from './processes.js';
import { readState, updateState } from './state.js';

export type LocalCommand = 'up' | 'down' | 'reset' | 'status';

export interface LocalRun {
  command: LocalCommand;
  shown: string;
  /** Exit code, or null if the command was stopped for taking too long. */
  code: number | null;
  /** Everything it printed, standard output and errors together, in order. */
  output: string;
  seconds: number;
  timedOut: boolean;
  leftBehind: ProcessInfo[];
}

/** The file that is run: the contract's script in the fresh clone, or the stand-in. */
export function scriptFile(): string {
  return scriptOverride === ''
    ? path.join(cloneDir, contractScript)
    : path.resolve(repoRoot, scriptOverride);
}

/**
 * Why the script cannot be run at all, in words a person can act on. Null when it can.
 * Every scenario that needs the script fails with this message when it is not there.
 */
export function scriptProblem(): string | null {
  const state = readState();
  if (state.setupProblem !== null) return state.setupProblem;
  if (!existsSync(cloneDir)) {
    return 'The fresh clone was not made. Run the whole command, `npm run check:local`, not single files.';
  }
  const file = scriptFile();
  const commit = state.head.slice(0, 10);
  if (!existsSync(file)) {
    if (scriptOverride !== '') return `LOCAL_SCRIPT names ${file}, which does not exist.`;
    const uncommitted = existsSync(path.join(repoRoot, contractScript))
      ? ` It exists in your working copy but is not committed. The checks run a fresh clone of the checked-out commit, so commit it first.`
      : '';
    return (
      `${contractScript} does not exist at the commit that is checked out (${commit}). ` +
      `specs/local-view.md, "Contract": the build work provides it. Nothing could be started.` +
      uncommitted
    );
  }
  try {
    accessSync(file, constants.X_OK);
  } catch {
    return `${contractScript} exists but is not marked as a program, so "${contractScript} up" cannot be typed as the spec says. Fix: git update-index --chmod=+x ${contractScript}`;
  }
  return null;
}

let barePath: string | undefined;
function barePathOnce(): string {
  if (barePath === undefined) {
    const prepared = prepareBarePath(barePathDir);
    if (prepared.missing.length > 0) {
      throw new Error(
        `This machine has no ${prepared.missing.join(' and no ')} on its command path. check:local needs Docker and git.`,
      );
    }
    barePath = prepared.path;
  }
  return barePath;
}

/**
 * Run `scripts/local.sh <command>` and wait for it. Throws only if the script cannot be
 * run at all (scriptProblem); a failing command is returned for the scenario to judge.
 * `env` adds to or (with undefined) removes from the environment the script sees.
 */
export async function runLocal(
  command: LocalCommand,
  options: { timeoutSeconds: number; env?: Record<string, string | undefined> },
): Promise<LocalRun> {
  const problem = scriptProblem();
  if (problem !== null) throw new Error(problem);

  const marker = randomUUID();
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    ...options.env,
    PATH: barePathOnce(),
    [markerName]: marker,
  };
  const program = scriptOverride === '' ? contractScript : scriptFile();
  const shown = `${scriptOverride === '' ? contractScript : scriptOverride} ${command}`;
  const start = performance.now();
  console.log(`$ ${shown}`);

  const run = await new Promise<Omit<LocalRun, 'leftBehind'> & { group: number }>((resolve) => {
    // detached: the script becomes the leader of its own process group.
    const child = spawn(program, [command], {
      cwd: cloneDir,
      env,
      detached: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let output = '';
    let timedOut = false;
    let done = false;
    child.stdout.on('data', (chunk: Buffer) => (output += chunk.toString('utf8')));
    child.stderr.on('data', (chunk: Buffer) => (output += chunk.toString('utf8')));
    const timer = setTimeout(() => {
      timedOut = true;
      try {
        if (child.pid !== undefined) process.kill(-child.pid, 'SIGKILL');
      } catch {
        child.kill('SIGKILL');
      }
    }, options.timeoutSeconds * 1000);
    const finish = (code: number | null): void => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      const seconds = (performance.now() - start) / 1000;
      // The script has ended. Something it left behind may still hold its output open, so
      // give the last of the output a moment to arrive and then stop listening.
      void sleep(1000).then(() => {
        child.stdout.destroy();
        child.stderr.destroy();
        resolve({ command, shown, code, output, seconds, timedOut, group: child.pid ?? -1 });
      });
    };
    child.on('error', (error) => {
      output += `\ncould not run: ${error.message}`;
      finish(null);
    });
    child.on('exit', (code) => {
      finish(timedOut ? null : code);
    });
  });

  // "When it has finished": allow two seconds for short-lived helpers to end by themselves.
  await sleep(2000);
  const left = run.timedOut
    ? []
    : leftBehind(listProcesses(marker), {
        group: run.group,
        ownCgroup: ownCgroup(),
        ignore: new Set([process.pid]),
      });

  const outcome = run.timedOut
    ? `stopped after ${String(options.timeoutSeconds)} s without finishing`
    : `exit code ${String(run.code)}`;
  console.log(`  (${outcome}, ${run.seconds.toFixed(1)} s)\n${lastLines(run.output, 40)}`);

  updateState((state) => {
    state.runs.push({
      command,
      code: run.code,
      seconds: run.seconds,
      timedOut: run.timedOut,
      leftBehind: left.map((p) => `pid ${String(p.pid)}: ${p.command}`),
    });
    if (command === 'up' || command === 'reset') state.ready = run.code === 0;
    if (command === 'down') state.ready = false;
  });
  return { ...run, leftBehind: left };
}

/** For failure messages: how the command ended and the end of what it printed. */
export function describeRun(run: LocalRun): string {
  const how = run.timedOut ? 'did not finish in time' : `exit code ${String(run.code)}`;
  const left =
    run.leftBehind.length === 0
      ? ''
      : `\nLeft running outside Docker:\n${describeProcesses(run.leftBehind)}`;
  return `\`${run.shown}\`: ${how} after ${run.seconds.toFixed(1)} s.\n${lastLines(run.output, 40)}${left}`;
}

/**
 * For scenarios that need the apps running: a plain failure unless the last `up` (or
 * `reset`) of this run ended with exit code 0. That is the spec's meaning of "ready".
 */
export function requireReady(): void {
  const problem = scriptProblem();
  if (problem !== null) throw new Error(problem);
  if (!readState().ready) {
    throw new Error(
      `This scenario needs O4 running, and the last "${contractScript} up" of this run did not end with exit code 0. See the first failure above.`,
    );
  }
}
