// B7 to B10: O3's shared look, the screen-size marks, the named areas, and the backend settings.
import {
  integrateBreakpoints,
  renderActionableNotifications,
  renderInlineNotifications,
  renderSnackbars,
  renderToasts,
  renderWorkspaceWindowsAndMenu,
  setupApiModule,
  setupModals,
  showActionableNotification,
  showNotification,
  showSnackbar,
  showToast,
  subscribeActionableNotificationShown,
  subscribeNotificationShown,
  subscribeSnackbarShown,
  subscribeToastShown,
} from '@openmrs/esm-framework/src/internal';
import { setupStyleguide } from '@openmrs/esm-styleguide/src/index';

/** The areas the page has, by the name O3's stylesheet and modules look for. */
export const areaSelectors = {
  toasts: '.omrs-toasts-container',
  inlineNotifications: '.omrs-inline-notifications-container',
  actionableNotifications: '.omrs-actionable-notifications-container',
  snackbars: '.omrs-snackbars-container',
  modals: '.omrs-modals-container',
  workspaces: '#omrs-workspaces-container',
} as const;

function area(selector: string): HTMLElement | null {
  return document.querySelector<HTMLElement>(selector);
}

/** B7: O3's shared look: its settings, icons and pictures, and the "close this workspace?" prompt. */
export function setUpLook(): void {
  setupStyleguide();
}

/** B8: marks the page as phone, tablet or desktop size, again when the window is resized. */
export function markScreenSize(): void {
  integrateBreakpoints();
}

/**
 * B9: wires six areas to the framework (toasts, pop-up dialogs, inline notifications,
 * actionable notifications, snackbars, and workspaces with their side menu), then connects the
 * four "show a message" functions modules call to those areas.
 */
export function wireAreas(): void {
  renderToasts(area(areaSelectors.toasts));
  setupModals(area(areaSelectors.modals));
  renderInlineNotifications(area(areaSelectors.inlineNotifications));
  renderActionableNotifications(area(areaSelectors.actionableNotifications));
  renderSnackbars(area(areaSelectors.snackbars));
  renderWorkspaceWindowsAndMenu(area(areaSelectors.workspaces));
  subscribeNotificationShown(showNotification);
  subscribeActionableNotificationShown(showActionableNotification);
  subscribeToastShown(showToast);
  subscribeSnackbarShown(showSnackbar);
}

/** B10: registers the settings for backend calls and asks the backend who is logged in. */
export function connectToBackend(): void {
  setupApiModule();
}
