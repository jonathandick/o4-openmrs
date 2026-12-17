// What "the page is about to change" carries. Plain functions, with nothing of the page in them.
import type { BeforePageChanged } from '@openmrs/esm-framework/src/internal';

/** What the page handling says when a move is about to happen (the event of its own name). */
export interface BeforeMove {
  appsByNewStatus: { MOUNTED: string[] };
  totalAppChanges: number;
  oldUrl: string;
  newUrl: string;
  cancelNavigation: (value?: boolean | Promise<boolean>) => void;
}

/** The pages that are never "the page arriving": the top bar, the developer tools and the help menu. */
const notArriving = [
  '@openmrs/esm-primary-navigation-app',
  '@openmrs/esm-devtools-app',
  '@openmrs/esm-help-menu-app',
];

export function isBeforeMove(event: Event): event is Event & { detail: BeforeMove } {
  const detail = (event as Partial<CustomEvent<Partial<BeforeMove> | null>>).detail;
  return (
    typeof detail === 'object' &&
    detail !== null &&
    typeof detail.appsByNewStatus === 'object' &&
    typeof detail.cancelNavigation === 'function'
  );
}

/**
 * What "the page is about to change" carries, or nothing when the move changes neither the
 * pages nor the path. `newPage` is set only when a page is arriving: a move inside one page
 * (for example between its tabs) has none.
 */
export function pageChange(move: BeforeMove, origin: string): BeforePageChanged | undefined {
  const path = (address: string): string => new URL(address, origin).pathname;
  const pathChanged = path(move.oldUrl) !== path(move.newUrl);
  if (move.totalAppChanges === 0 && !pathChanged) return undefined;
  const newPage =
    move.totalAppChanges > 0
      ? move.appsByNewStatus.MOUNTED.find(
          (name) => !notArriving.some((skip) => name.startsWith(skip)),
        )
      : undefined;
  return {
    cancelNavigation: move.cancelNavigation,
    ...(newPage === undefined ? {} : { newPage }),
    oldUrl: move.oldUrl,
    newUrl: move.newUrl,
  };
}
