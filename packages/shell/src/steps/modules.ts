// B14, B16 to B18, B20 and B21: the modules, their pages, and the values that depend on them.
import {
  finishRegisteringAllApps,
  getConfig,
  getCoreTranslation,
  getCurrentRouteMap,
  registerApp,
  registerDefaultCalendar,
  setupHistory,
  type StyleguideConfig,
} from '@openmrs/esm-framework/src/internal';
import { applicationVersionOf } from '../logic/version.ts';
import type { StartContext } from '../start.ts';

/** B14: starts the list of addresses visited in this tab, which "back to where I came from" links use. */
export function startAddressHistory(): void {
  setupHistory();
}

/** B16: a language add-on for writing durations such as "3 hours", in browsers that lack it. */
export async function loadDurationFormat(): Promise<void> {
  if (typeof Intl !== 'undefined' && 'DurationFormat' in Intl) return;
  await import('@formatjs/intl-durationformat/lib/polyfill');
}

/**
 * B17: registers every module (its pages, extensions, pop-up dialogs, workspaces, feature flags
 * and settings name) and publishes the list as a page-wide value (Implementer Tools and the
 * orders module read it). The registering itself is the framework's work.
 */
export async function registerModules(context: StartContext): Promise<void> {
  const routes = await getCurrentRouteMap();
  context.routes = routes;
  const modules: [string, unknown][] = [];
  // Each is registered on its own: one that fails is reported, and the others still register.
  void Promise.all(
    Object.entries(routes.routes).map(
      ([name, moduleRoutes]) =>
        new Promise<void>((registered) => {
          modules.push([name, moduleRoutes]);
          registerApp(name, moduleRoutes);
          registered();
        }),
    ),
  );
  Object.defineProperty(window, 'installedModules', {
    value: modules,
    writable: false,
    configurable: false,
  });
}

/**
 * B18: prepares the pages: orders them by module name, makes a place for each inside its area
 * (the top bar's in the top-bar area, every other in the pages area) and hands each to the page
 * handling with its rule and its feature flag. The framework does this; it only has to be told
 * that every module is registered.
 */
export async function preparePages(context: StartContext): Promise<void> {
  // With the seam (specs/o4-seam.md), the pages are not handed to the page handling. O4's page switch has them.
  if (context.settings.seam === true) return;
  await Promise.resolve(finishRegisteringAllApps());
}

/** B20: the site's version, which the login page and the top bar show. */
export function setSiteVersion(context: StartContext): void {
  const value = applicationVersionOf(
    context.routes?.version,
    window.spaVersion === 'local',
    (key) => getCoreTranslation(key),
  );
  Object.defineProperty(window, 'applicationVersion', {
    value,
    writable: false,
    configurable: false,
  });
}

/** B21: which calendar each language uses (for example the Ethiopian one for Amharic). */
export async function registerCalendars(): Promise<void> {
  const { preferredCalendar } = await getConfig<StyleguideConfig>('@openmrs/esm-styleguide');
  for (const [locale, calendar] of Object.entries(preferredCalendar)) {
    registerDefaultCalendar(locale, calendar);
  }
}
