// C1 to C3: what the shell does when the app has started, and when the page is about to change.
import {
  cleanupObsoleteFeatureFlags,
  fireOpenmrsEvent,
  getSessionStore,
  openmrsFetch,
  registerFeatureFlag,
  restBaseUrl,
  setFeatureFlag,
  subscribeOpenmrsEvent,
} from '@openmrs/esm-framework/src/internal';
import { flagsToEnable, optionalBackendFlags } from '../logic/flags.ts';
import { isBeforeMove, pageChange } from '../logic/page-change.ts';

/** C1: on "started", removes saved feature-flag choices for flags that no longer exist. */
export function cleanUpFlagsWhenStarted(): void {
  subscribeOpenmrsEvent('started', () => {
    cleanupObsoleteFeatureFlags();
  });
}

function switchOnOptionalFlags(): void {
  const declared = optionalBackendFlags(window.installedModules);
  if (declared.size === 0) return;
  openmrsFetch(`${restBaseUrl}/module?v=custom:(uuid,version)`)
    .then((response) => {
      for (const feature of flagsToEnable(declared, response.data.results ?? [])) {
        registerFeatureFlag(feature.flagName, feature.label, feature.description);
        setFeatureFlag(feature.flagName, true);
      }
    })
    .catch(() => undefined); // A failure to ask is ignored.
}

/**
 * C2: on "started", once someone is logged in, asks the backend which of its modules are
 * installed, and switches on the flag of every optional backend module a module declares that
 * is present at a suitable version.
 */
export function switchOnOptionalBackendFlags(): void {
  subscribeOpenmrsEvent('started', () => {
    const store = getSessionStore();
    const handle = ({ loaded, session }: ReturnType<typeof store.getState>): void => {
      if (loaded && session?.authenticated) {
        unsubscribe();
        switchOnOptionalFlags();
      }
    };
    const unsubscribe = store.subscribe(handle);
    handle(store.getState());
  });
}

/**
 * C3: before every address change, announces "the page is about to change" with the old and new
 * address, which page is arriving, and a way to refuse the move. O3's workspaces listen: an
 * open workspace is closed, asking first if it holds unsaved work. Switched on once the app
 * has started.
 */
export function announceLeavingPage(): void {
  let enabled = false;
  subscribeOpenmrsEvent('started', () => {
    enabled = true;
  });
  window.addEventListener('single-spa:before-routing-event', (event) => {
    if (!enabled || !isBeforeMove(event)) return;
    const change = pageChange(event.detail, window.location.origin);
    if (change !== undefined) fireOpenmrsEvent('before-page-changed', change);
  });
}
