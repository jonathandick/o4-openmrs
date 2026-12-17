// B22 and C5: the pages on screen, and O4's own routes among them.
//
// The page handling (the stand-in for single-spa's page deciding, which O3's framework registers
// its pages with) decides which pages belong to an address, stops the ones that leave, and
// starts the ones that arrive. It is the one owner of the address. O4's routes are one more page
// to it (specs/o4-routes.md): the routes page, which holds O4's router.
import { start as startPageHandling } from 'single-spa';
import { registerRoutesPage } from './routes-page.tsx';
import { startPages } from '../seam/pages.tsx';
import type { StartContext } from '../start.ts';

/** B22: shows the pages for the current address, and goes on showing them as it changes. */
export function showPages(context: StartContext): void {
  // With the seam (specs/o4-seam.md), O4's page switch draws the pages; the page handling is not started.
  if (context.settings.seam === true && context.routes !== undefined)
    startPages(context.routes, context.o4Routes);
  else startPageHandling();
  context.booted.resolve();
}

/** C5: O4's routes, from the build's route table. A site with none registers no routes page. */
export function registerO4Routes(context: StartContext): void {
  // With the seam, the routes are an entry of the page switch itself (specs/o4-seam.md, rule 4).
  if (context.settings.seam === true) return;
  if (context.o4Routes.length > 0) registerRoutesPage(context.o4Routes);
}
