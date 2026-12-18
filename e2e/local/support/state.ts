// What one run of check:local has learned so far, kept on disk. A failed scenario makes the
// test runner start a new worker, which forgets everything held in memory; later scenarios
// read what they need from here instead.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { stateFile } from './env.js';
import type { ContainerInfo } from './ports.js';

export interface RunRecord {
  command: string;
  code: number | null;
  seconds: number;
  timedOut: boolean;
  /** Processes the run left behind outside Docker, as text. */
  leftBehind: string[];
}

export interface State {
  /** The commit and branch of the fresh clone. Branch is null when no branch is checked out. */
  head: string;
  branch: string | null;
  /** Why the fresh clone could not be made, if it could not. */
  setupProblem: string | null;
  /** True while the last `up` or `reset` ended with exit code 0 and no `down` came after. */
  ready: boolean;
  runs: RunRecord[];
  /** The output of the first `up`, for scenario 1. */
  firstUpOutput: string | null;
  /** The containers running after the first `up`: "the project". */
  containers: ContainerInfo[];
  /** Answers kept from one scenario for a later one. */
  notes: Record<string, string>;
}

export const emptyState: State = {
  head: '',
  branch: null,
  setupProblem: null,
  ready: false,
  runs: [],
  firstUpOutput: null,
  containers: [],
  notes: {},
};

export function readState(): State {
  if (!existsSync(stateFile)) return { ...emptyState };
  return { ...emptyState, ...(JSON.parse(readFileSync(stateFile, 'utf8')) as Partial<State>) };
}

export function writeState(state: State): void {
  mkdirSync(path.dirname(stateFile), { recursive: true });
  writeFileSync(stateFile, JSON.stringify(state, null, 2));
}

export function updateState(change: (state: State) => void): State {
  const state = readState();
  change(state);
  writeState(state);
  return state;
}

/** A note an earlier scenario left, or a plain failure saying which scenario did not get there. */
export function note(name: string, from: string): string {
  const value = readState().notes[name];
  if (value === undefined) {
    throw new Error(
      `This step needs a result from "${from}", which did not get that far. See its failure above.`,
    );
  }
  return value;
}

export function setNote(name: string, value: string): void {
  updateState((state) => {
    state.notes[name] = value;
  });
}
