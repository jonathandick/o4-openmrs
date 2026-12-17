// Running the start-up: an ordered list of named steps.
//
// A step is `[row, run]` or `{ row, run }`, where `row` is the number of the row of
// specs/o4-shell-stage-2.md it does ("B5"). They run one after another, in the order given,
// each one waiting for the one before. If a step fails, the rest of the work is skipped, except
// the two closing steps: B23 (which shows the error page and takes the spinner away) and B24
// (which announces "started"), which run in every case, as O3's shell does.
import { settings as readSettings, type ShellSettings } from './settings.ts';
import type { OpenmrsRoutes } from '@openmrs/esm-framework/src/internal';
import type { O4Route } from './steps/routes-page.tsx';

/** What the steps pass to one another. One is made for each start. */
export interface StartContext {
  settings: ShellSettings;
  /** The first error a step ended with, if any. */
  error?: unknown;
  /** B5: the config files, being fetched, in the listed order. */
  configs?: Promise<{ name: string; value: Record<string, unknown> }[]>;
  /** B17: the module list the page carries. */
  routes?: OpenmrsRoutes;
  /** C5: the build's route table, O4's own routes. Empty for a site with none. */
  o4Routes: readonly O4Route[];
  /** Settled once the app has booted: the pages that need the framework wait for it. */
  booted: Deferred;
}

export interface Deferred {
  promise: Promise<void>;
  resolve: () => void;
}

export function deferred(): Deferred {
  let resolve: () => void = () => undefined;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

export type StepFunction = (context: StartContext) => void | Promise<void>;
export type Step = readonly [row: string, run: StepFunction] | { row: string; run: StepFunction };

function isPair(step: Step): step is readonly [string, StepFunction] {
  return Array.isArray(step);
}

export function rowOf(step: Step): string {
  return isPair(step) ? step[0] : step.row;
}

export function runOf(step: Step): StepFunction {
  return isPair(step) ? step[1] : step.run;
}

/** The steps that run even after one has failed. */
export const closingRows: readonly string[] = ['B23', 'B24'];

/**
 * Runs the steps. Never rejects: a step's failure is kept in `context.error` for step B23, and
 * a failure of a closing step is written to the console.
 */
export async function start(
  steps: readonly Step[],
  settings?: ShellSettings,
  o4Routes: readonly O4Route[] = [],
): Promise<StartContext> {
  const context: StartContext = {
    settings: settings ?? readSettings(),
    booted: deferred(),
    o4Routes,
  };
  for (const step of steps) {
    const closing = closingRows.includes(rowOf(step));
    if (context.error !== undefined && !closing) continue;
    try {
      await runOf(step)(context);
    } catch (error) {
      if (closing) console.error(error);
      else context.error ??= error ?? new Error('A start-up step failed');
    }
  }
  return context;
}
