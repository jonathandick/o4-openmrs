// B12 and B13: what the shell shows when the backend cannot say who is logged in.
//
// No page can be drawn without a session, so a failed first "who is logged in" call gets the
// error page (B12). A backend still running its first-time set-up gets the "server is starting
// up" page instead (B13), and the call is repeated every 5 seconds until set-up is done.
// Either page goes away by itself once a call succeeds.
//
// The two steps are separate, and each watches the same session store; they share only the
// place on the page where the one page that is showing sits.
import { getSessionStore, refetchCurrentUser } from '@openmrs/esm-framework/src/internal';
import { renderErrorPage } from '../pages/error-page.ts';
import { renderServerStartingPage } from '../pages/server-starting.tsx';
import type { StartContext } from '../start.ts';

/** How often the backend is asked again while it is starting up. */
export const pollMillis = 5000;

type Kind = 'error' | 'starting';

/** The page on screen, if any: at most one, and showing the same kind again changes nothing. */
let shown: { kind: Kind; remove: () => void } | undefined;

function show(kind: Kind, draw: () => (() => void) | undefined): void {
  if (shown?.kind === kind) return;
  shown?.remove();
  const remove = draw();
  shown = remove === undefined ? undefined : { kind, remove };
}

function clear(): void {
  shown?.remove();
  shown = undefined;
}

/** B12 */
export function showErrorPageWhenBackendFails(): void {
  const store = getSessionStore();
  let done = false;
  const unsubscribe = store.subscribe((state) => {
    if (done) return;
    if (state.loaded) {
      done = true;
      unsubscribe();
      clear();
    } else if (!state.initializing && state.error !== undefined) {
      show('error', () => renderErrorPage(state.error));
    }
  });
}

/** B13 */
export function showStartingPageWhileBackendStarts(context: StartContext): void {
  const store = getSessionStore();
  let booted = false;
  let done = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const update = (state: ReturnType<typeof store.getState>): void => {
    if (done) return;
    if (state.loaded) {
      done = true;
      unsubscribe();
      clearTimeout(timer);
      clear();
    } else if (state.initializing) {
      if (booted) show('starting', renderServerStartingPage);
      timer ??= setTimeout(() => {
        timer = undefined;
        refetchCurrentUser().catch(() => undefined);
      }, pollMillis);
    }
  };
  const unsubscribe = store.subscribe(update);
  void context.booted.promise.then(() => {
    booted = true;
    update(store.getState());
  });
}
