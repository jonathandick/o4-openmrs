// The start-up, as a named, ordered list of steps: one for each "must" row of sections B and C
// of specs/o4-shell-stage-2.md, in the order they run. A site's checks can leave one out, change
// one or swap two in a running app (`--stand-in`), so each keeps its row's number.
//
// The order is O3's, where it matters:
//   settings, then the config files start loading while the page is wired up and the modules
//   register; the files are handed over once every module is registered; translations; the
//   pages; and last, the two steps that run in every case.
import { markScreenSize, connectToBackend, setUpLook, wireAreas } from './steps/areas.ts';
import { announceStarted, finishStart } from './steps/closing.ts';
import { fetchConfigs, provideConfigs, setUpShellSettings } from './steps/config.ts';
import {
  announceLeavingPage,
  cleanUpFlagsWhenStarted,
  switchOnOptionalBackendFlags,
} from './steps/events.ts';
import {
  loadDurationFormat,
  preparePages,
  registerCalendars,
  registerModules,
  setSiteVersion,
  startAddressHistory,
} from './steps/modules.ts';
import { setBaseAddress, setPageValues } from './steps/page-values.ts';
import { registerO4Routes, showPages } from './steps/router.tsx';
import {
  showErrorPageWhenBackendFails,
  showStartingPageWhileBackendStarts,
} from './steps/session-pages.ts';
import { setUpTranslations, watchPageLanguage } from './translations.ts';
import type { Step } from './start.ts';

export const steps: readonly Step[] = [
  ['B1', setPageValues],
  ['B3', setBaseAddress],
  ['B5', fetchConfigs],
  ['B7', setUpLook],
  ['B8', markScreenSize],
  ['B9', wireAreas],
  ['B10', connectToBackend],
  ['B12', showErrorPageWhenBackendFails],
  ['B13', showStartingPageWhileBackendStarts],
  ['B14', startAddressHistory],
  ['B15', setUpShellSettings],
  ['C1', cleanUpFlagsWhenStarted],
  ['C2', switchOnOptionalBackendFlags],
  ['C3', announceLeavingPage],
  ['B16', loadDurationFormat],
  ['B17', registerModules],
  ['B18', preparePages],
  ['B6', provideConfigs],
  ['C4', watchPageLanguage],
  [
    'B19',
    async () => {
      try {
        await setUpTranslations();
      } catch (error) {
        // The app starts in English.
        console.error('The translation system could not start; the app is shown in English', error);
      }
    },
  ],
  ['B20', setSiteVersion],
  ['B21', registerCalendars],
  ['B22', showPages],
  ['C5', registerO4Routes],
  ['B23', finishStart],
  ['B24', announceStarted],
];
