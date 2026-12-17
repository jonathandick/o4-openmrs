// What O4's shell uses of O3's framework and the few libraries it shares, typed here.
//
// The shell is compiled into a site, where these packages are installed at the versions the
// site pins. They are not installed in the repo's own node_modules, so the repo's type check
// cannot read them: these declarations stand in for them, and name only what the shell uses.
// Anything they get wrong shows up as a failed build or a failed check, not as a silent
// difference. (Framework and styleguide: 11.0.0.)

declare module '@openmrs/esm-framework/src/internal' {
  export interface SessionStoreState {
    loaded: boolean;
    initializing?: boolean;
    error?: Error;
    session?: { authenticated?: boolean } | null;
  }
  export interface Store<T> {
    getState(): T;
    setState(update: Partial<T> | ((state: T) => Partial<T>)): void;
    subscribe(listener: (state: T) => void): () => void;
  }

  export type Config = Record<string, unknown>;

  /** The routes of one module, as its routes.json holds them. */
  export interface OpenmrsAppRoutes {
    optionalBackendDependencies?: Record<
      string,
      | string
      | { version: string; feature?: { flagName: string; label: string; description: string } }
    >;
    [key: string]: unknown;
  }
  export interface OpenmrsRoutes {
    version?: string;
    routes: Record<string, OpenmrsAppRoutes>;
  }

  export interface BeforePageChanged {
    cancelNavigation: (value?: boolean | Promise<boolean>) => void;
    newPage?: string;
    oldUrl: string;
    newUrl: string;
  }

  export interface ExtensionsConfigState {
    configs: Record<
      string,
      Record<string, { loaded: boolean; config: Record<string, unknown> | null }>
    >;
  }

  export const Type: { Array: unknown; String: unknown };
  export const featureFlagsStore: Store<{ flags: Record<string, Record<string, unknown>> }>;

  export function setupHistory(): void;
  export function setupApiModule(): void;
  export function setupModals(container: HTMLElement | null): void;
  export function integrateBreakpoints(): void;
  export function renderToasts(target: HTMLElement | null): void;
  export function renderInlineNotifications(target: HTMLElement | null): void;
  export function renderActionableNotifications(target: HTMLElement | null): void;
  export function renderSnackbars(target: HTMLElement | null): void;
  export function renderWorkspaceWindowsAndMenu(target: HTMLElement | null): void;
  export function showToast(descriptor: never): void;
  export function showSnackbar(descriptor: never): void;
  export function showNotification(descriptor: never): void;
  export function showActionableNotification(descriptor: never): void;
  export function subscribeToastShown(handler: (descriptor: never) => void): unknown;
  export function subscribeSnackbarShown(handler: (descriptor: never) => void): unknown;
  export function subscribeNotificationShown(handler: (descriptor: never) => void): unknown;
  export function subscribeActionableNotificationShown(
    handler: (descriptor: never) => void,
  ): unknown;

  export function getSessionStore(): Store<SessionStoreState>;
  export function refetchCurrentUser(): Promise<unknown>;
  /** Asks for the installed backend modules; the only call the shell makes this way. */
  export function openmrsFetch(
    url: string,
  ): Promise<{ data: { results?: { uuid: string; version: string }[] } }>;
  export const restBaseUrl: string;

  export function fireOpenmrsEvent(event: string, payload?: unknown): boolean;
  export function subscribeOpenmrsEvent(
    event: string,
    handler: (payload: unknown) => void,
  ): () => void;

  export function getCurrentRouteMap(): Promise<OpenmrsRoutes>;
  export function registerApp(name: string, routes: OpenmrsAppRoutes): void;
  export function finishRegisteringAllApps(): unknown;

  export function provide(config: Config, sourceName?: string): void;
  export function getConfig<T>(moduleName: string): Promise<T>;
  export function defineConfigSchema(moduleName: string, schema: Record<string, unknown>): void;
  export function getConfigStore(moduleName: string): Store<{ config?: Record<string, unknown> }>;
  export function registerModuleLoad(moduleName: string): void;
  /** The wrapper the framework puts round a module's component (settings, translations, errors). */
  export function openmrsComponentDecorator(options: {
    moduleName: string;
    featureName: string;
  }): <P>(component: import('react').ComponentType<P>) => import('react').ComponentType<P>;
  export function registerTranslationNamespace(namespace: string): void;
  export function getTranslationOverrides(
    namespace: string,
    slotName?: string,
    extensionId?: string,
  ): Promise<Record<string, Record<string, string>>[]>;
  export function getExtensionsConfigStore(): Store<ExtensionsConfigState>;
  export function getExtensionConfigFromStore(
    state: ExtensionsConfigState,
    slotName: string,
    extensionId: string,
  ): { loaded: boolean; config: Record<string, unknown> | null };
  export function importDynamic<T = unknown>(jsPackage: string): Promise<T>;

  export function cleanupObsoleteFeatureFlags(): void;
  export function registerFeatureFlag(name: string, label: string, description: string): void;
  export function setFeatureFlag(name: string, value: boolean): void;
  // For O4's page switch (src/seam/pages.tsx)
  export function getFeatureFlag(name: string): boolean;
  export function loadLifeCycles(appName: string, componentName: string): Promise<unknown>;

  export function registerDefaultCalendar(locale: string, calendar: string): void;
  export function interpolateUrl(template: string): string;
  export function makeUrl(path: string): string;
  export function getCoreTranslation(key: string, fallback?: string, options?: object): string;
  export interface StyleguideConfig {
    logo?: { src?: string; alt?: string };
    preferredCalendar: Record<string, string>;
  }
}

declare module '@openmrs/esm-styleguide/src/index' {
  export function setupStyleguide(): void;
}

declare module 'single-spa' {
  export function start(): void;
  export function navigateToUrl(url: string): void;
  export function registerApplication(page: {
    name: string;
    activeWhen: (location: Location) => boolean;
    app: {
      bootstrap: () => Promise<unknown>;
      mount: () => Promise<unknown>;
      unmount: () => Promise<unknown>;
    };
  }): void;
}

declare module '@remix-run/router' {
  export type Action = 'POP' | 'PUSH' | 'REPLACE';
  export interface Location {
    pathname: string;
    search: string;
    hash: string;
    state: unknown;
    key: string;
  }
  export interface History {
    readonly action: Action;
    readonly location: Location;
    createHref(to: string): string;
    go(delta: number): void;
    push(to: string, state?: unknown): void;
    replace(to: string, state?: unknown): void;
    listen(listener: (update: { action: Action; location: Location }) => void): () => void;
  }
  export function createBrowserHistory(): History;
}

declare module 'semver/functions/satisfies.js' {
  export default function satisfies(
    version: string,
    range: string,
    options?: { includePrerelease?: boolean },
  ): boolean;
}

declare module 'i18next' {
  export interface BackendModule {
    type: 'backend';
    init(): void;
    read(
      language: string | undefined,
      namespace: string | undefined,
      callback: (error: Error | null, data: Record<string, string> | null) => void,
    ): void;
  }
  export interface Instance {
    language: string;
    isInitialized: boolean;
    use(plugin: unknown): Instance;
    init(options: object): Promise<unknown>;
    on(event: 'languageChanged', handler: () => void): void;
    changeLanguage(language?: string): Promise<unknown>;
    dir(): string;
    addResourceBundle(
      language: string,
      namespace: string,
      resources: Record<string, string>,
      deep?: boolean,
      overwrite?: boolean,
    ): unknown;
  }
  const instance: Instance;
  export default instance;
}

declare module 'i18next-browser-languagedetector' {
  export default class LanguageDetector {
    constructor(services?: unknown, options?: object);
    type: 'languageDetector';
    detect(): string | string[] | undefined;
  }
}

declare module 'react-i18next' {
  export const initReactI18next: unknown;
}

declare module 'react-router-dom' {
  import type { ReactElement, ReactNode } from 'react';
  export interface Navigator {
    createHref(to: string): string;
    go(delta: number): void;
    push(to: string): void;
    replace(to: string): void;
  }
  export function Router(props: {
    basename?: string;
    location: string | import('@remix-run/router').Location;
    navigationType?: import('@remix-run/router').Action;
    navigator: Navigator;
    children?: ReactNode;
  }): ReactElement | null;
  export function matchRoutes(
    routes: { path: string }[],
    location: { pathname: string },
    basename?: string,
  ): unknown[] | null;
  export function Routes(props: { children?: ReactNode }): ReactElement | null;
  export function Route(props: { path: string; element?: ReactNode }): ReactElement | null;
}

declare module '@carbon/react' {
  import type { ReactElement, ReactNode } from 'react';
  export function Tile(props: { className?: string; children?: ReactNode }): ReactElement;
  export function Link(props: { href: string; children?: ReactNode }): ReactElement;
  export function Loading(props: { withOverlay?: boolean; description?: string }): ReactElement;
}

declare module '@formatjs/intl-durationformat/lib/polyfill' {
  const loaded: unknown;
  export default loaded;
}

/**
 * The page-wide values O3's modules read. Each is set once and cannot be written afterwards.
 */
interface Window {
  openmrsBase: string;
  spaBase: string;
  spaEnv: string;
  spaVersion: string;
  getOpenmrsSpaBase: () => string;
  copyText: (source: HTMLElement) => void;
  installedModules: [string, unknown][];
  applicationVersion: string | undefined;
  i18next: import('i18next').Instance;
}
