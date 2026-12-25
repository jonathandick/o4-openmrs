// The start file of the made-up pieces. It exports everything the checks may declare; each check's
// copy has a routes.json that names what that check needs, and no more
// (e2e/o4-modules/support/amendment-3-pieces.ts).
import { getSyncLifecycle } from '@openmrs/esm-framework';
import * as pieces from './pieces.js';

export const moduleName = '@o4-fixtures/made-up-pieces';

const forO3 = (component, featureName) => getSyncLifecycle(component, { featureName, moduleName });

export function importTranslation(file) {
  if (file === './en.json') return import('../translations/en.json');
  return Promise.reject(new Error(`${moduleName} has no translation file ${file}`));
}

export const ownPage = pieces.OwnPage;
export const chartEntry = forO3(pieces.ChartEntry, 'made-up-chart-entry');
export const chartRecord = forO3(pieces.ChartRecord, 'made-up-chart-record');
export const chartEntryThrows = forO3(pieces.ChartEntryThrows, 'made-up-chart-entry-1');
export const chartRecordThrows = forO3(pieces.ChartRecordThrows, 'made-up-chart-record-throws');
export const chartEntryNoData = forO3(pieces.ChartEntryNoData, 'made-up-chart-entry-2');
export const chartRecordNoData = forO3(pieces.ChartRecordNoData, 'made-up-chart-record-no-data');
export const chartRecordWithPanel = forO3(pieces.ChartRecordWithPanel, 'made-up-chart-record');
export const panel = forO3(pieces.Panel, 'made-up-panel');
export const chartRecordWithFailingPanels = forO3(
  pieces.ChartRecordWithFailingPanels,
  'made-up-chart-record',
);
export const panelThrows = forO3(pieces.PanelThrows, 'made-up-panel-throws');
export const panelNoData = forO3(pieces.PanelNoData, 'made-up-panel-no-data');
export const appMenuLink = forO3(pieces.AppMenuLink, 'made-up-app-menu-link');
export const appMenuLinkThrows = forO3(pieces.AppMenuLinkThrows, 'made-up-app-menu-link-throws');
export const nowherePiece = forO3(pieces.NowherePiece, 'made-up-nowhere-piece');
export const helpEntry = forO3(pieces.HelpEntry, 'made-up-help-entry');
