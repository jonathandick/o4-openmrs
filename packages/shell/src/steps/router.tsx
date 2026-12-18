// B22, and B18 and C5 with it: the pages on screen, and O4's own routes among them.
//
// O4's page switch (seam/pages.tsx) decides which pages belong to an address, stops the ones that
// leave, and starts the ones that arrive. It is the one owner of the address, and O4's routes are
// one entry of it (specs/o4-seam.md, rule 4).
import { startPages } from '../seam/pages.tsx';
import type { StartContext } from '../start.ts';

/** B22: shows the pages for the current address, and goes on showing them as it changes. */
export function showPages(context: StartContext): void {
  if (context.routes !== undefined) startPages(context.routes, context.o4Routes);
  context.booted.resolve();
}

/**
 * B18 and C5: nothing is left to do. No page is handed to anything before the pages are shown
 * (B18), and the Back and Forward buttons and every address change made by a module are heard by
 * the page switch started at B22 (C5). The two rows stay in the list of steps because the list is
 * the contract with the checks: one step for each "must" row of specs/o4-shell-stage-2.md.
 */
export function doneByThePageSwitch(): void {}
