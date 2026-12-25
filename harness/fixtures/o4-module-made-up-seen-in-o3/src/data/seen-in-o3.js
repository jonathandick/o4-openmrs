// Put into copies of the made-up module by e2e/o4-modules/support/amendment-3-seen.ts. The calls
// its pages make, through the foundation's one function.
//
// Each call says who makes it and in which app (`o3` or `o4`), in words the backend does not know
// and passes over: the same words as the made-up pieces use (o4-module-made-up-pieces), so that
// the same recorder reads them. The two apps are told apart as there: the page-switching library
// single-spa puts a function on the page, and O4 took that library out. Synthetic content only.
/* global window */
import { callBackend } from '@o4/backend';

export const inO3 = () => 'singleSpaNavigate' in window;

const from = (words) => `madeUpPiece=${encodeURIComponent(words)}&madeUpIn=${inO3() ? 'o3' : 'o4'}`;

/** Tells whoever stands before the backend which words are on the screen. */
export async function sayOnTheScreen(words) {
  await callBackend(`/ws/rest/v1/session?madeUpDrawn=yes&${from(words)}`);
}

/** A call to an address the backend does not have: it answers 404. */
export async function askForWhatIsNotThere() {
  await callBackend(`/ws/rest/v1/madeupthingthatisnotthere?${from('the call that fails')}`);
}
