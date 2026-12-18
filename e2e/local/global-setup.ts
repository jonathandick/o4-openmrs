// Before the scenarios: start from an empty scratch folder and make scenario 1's fresh
// clone. If that cannot be done the reason is kept, and every scenario reports it.
import { rmSync } from 'node:fs';
import { workDir } from './support/env.js';
import { makeFreshClone } from './support/clone.js';
import { emptyState, writeState } from './support/state.js';

export default function globalSetup(): void {
  rmSync(workDir, { recursive: true, force: true });
  try {
    const clone = makeFreshClone();
    writeState({ ...emptyState, head: clone.head, branch: clone.branch });
    console.log(
      `check:local: fresh clone of ${clone.head.slice(0, 10)} (${clone.branch ?? 'no branch'}) made.`,
    );
    if (clone.uncommitted !== '') {
      console.log(
        'check:local: NOTE. Your working copy has uncommitted changes. They are not checked: ' +
          'scenario 1 is about a fresh clone, which holds committed files only.',
      );
    }
  } catch (error) {
    const why = error instanceof Error ? error.message : String(error);
    writeState({
      ...emptyState,
      setupProblem: `The fresh clone of this repo could not be made: ${why}`,
    });
  }
}
