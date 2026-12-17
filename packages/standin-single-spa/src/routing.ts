// Pages: which of them belong on screen for an address, and the moves between addresses. This is
// the part of single-spa that decides, and the part that must be exact about timing:
//  - a page that is leaving has stopped before any page is told the address changed;
//  - a module may refuse a move before anything is stopped;
//  - news of a move is held back while the pages are being changed.
import { describe, handleError } from './errors.ts';
import {
  toBootstrapPromise,
  toLoadPromise,
  toMountPromise,
  toUnmountPromise,
  type Loadable,
} from './lifecycle.ts';

// ---- Telling pages about the address ----

/** The browser's own two events about the address are held here until the pages are changed. */
const held: Record<'hashchange' | 'popstate', EventListener[]> = { hashchange: [], popstate: [] };
const heldEvents = ['hashchange', 'popstate'];

function isHeldEvent(name: string): name is 'hashchange' | 'popstate' {
  return heldEvents.includes(name);
}

function callHeldListeners(eventArguments: [Event] | undefined): void {
  if (eventArguments === undefined) return;
  const type = eventArguments[0].type;
  if (!isHeldEvent(type)) return;
  for (const listener of held[type]) {
    try {
      // A listener that throws must not stop the others, or the page system.
      listener.apply(window, eventArguments);
    } catch (error) {
      setTimeout(() => {
        throw error;
      });
    }
  }
}

let urlRerouteOnly = true;
let originalReplaceState: History['replaceState'] | null = null;
let historyIsPatched = false;

function patchedUpdateState(update: History['pushState'], method: string): History['pushState'] {
  return function (this: History, ...args: Parameters<History['pushState']>) {
    const before = window.location.href;
    update.apply(this, args);
    const after = window.location.href;
    if (!urlRerouteOnly || before !== after) {
      // The browser says nothing when a page changes the address itself. Pages need to hear
      // it, so an event is made. It is marked, so that it can be told from the browser's own.
      const event = new PopStateEvent('popstate', { state: window.history.state as unknown });
      Object.assign(event, { singleSpa: true, singleSpaTrigger: method });
      window.dispatchEvent(event);
    }
  };
}

function patchHistoryApi(urlOnly: boolean): void {
  if (historyIsPatched) {
    throw new Error(
      describe(
        43,
        [],
        'single-spa: patchHistoryApi() was called after the history api was already patched.',
      ),
    );
  }
  urlRerouteOnly = urlOnly;
  historyIsPatched = true;
  const replace = window.history.replaceState.bind(window.history);
  originalReplaceState = replace;
  const onAddressChange = (...eventArguments: [Event]): void => {
    void reroute([], eventArguments);
  };
  window.addEventListener('hashchange', onAddressChange);
  window.addEventListener('popstate', onAddressChange);

  const originalAdd = window.addEventListener.bind(window);
  const originalRemove = window.removeEventListener.bind(window);
  window.addEventListener = function (
    this: Window,
    ...args: Parameters<Window['addEventListener']>
  ) {
    const [name, listener] = args;
    if (typeof listener === 'function' && isHeldEvent(name)) {
      if (!held[name].includes(listener)) held[name].push(listener);
      return;
    }
    originalAdd(...args);
  } as Window['addEventListener'];
  window.removeEventListener = function (
    this: Window,
    ...args: Parameters<Window['removeEventListener']>
  ) {
    const [name, listener] = args;
    if (typeof listener === 'function' && isHeldEvent(name)) {
      held[name] = held[name].filter((fn) => fn !== listener);
    }
    originalRemove(...args);
  } as Window['removeEventListener'];

  window.history.pushState = patchedUpdateState(
    window.history.pushState.bind(window.history),
    'pushState',
  );
  window.history.replaceState = patchedUpdateState(replace, 'replaceState');
}

function parse(address: string): HTMLAnchorElement {
  const anchor = document.createElement('a');
  anchor.href = address;
  return anchor;
}

/** Moves to an address the way a link does, but inside the page when it can. */
export function navigateToUrl(this: unknown, target: unknown): void {
  let url: string;
  const withHref = (value: unknown): value is { href: string } =>
    typeof value === 'object' && value !== null && 'href' in value && Boolean(value.href);
  if (typeof target === 'string') {
    url = target;
  } else if (withHref(this)) {
    url = this.href;
  } else if (
    typeof target === 'object' &&
    target !== null &&
    'currentTarget' in target &&
    withHref(target.currentTarget) &&
    'preventDefault' in target &&
    typeof target.preventDefault === 'function'
  ) {
    url = target.currentTarget.href;
    (target.preventDefault as () => void)();
  } else {
    throw new Error(
      describe(
        14,
        [],
        'singleSpaNavigate/navigateToUrl must be either called with a string url, with an <a> tag as its context, or with an event whose currentTarget is an <a> tag',
      ),
    );
  }
  const current = parse(window.location.href);
  const destination = parse(url);
  if (url.indexOf('#') === 0) {
    window.location.hash = destination.hash;
  } else if (current.host !== destination.host && destination.host) {
    window.location.href = url;
  } else if (destination.pathname === current.pathname && destination.search === current.search) {
    window.location.hash = destination.hash;
  } else {
    window.history.pushState(null, '', url);
  }
}

// ---- Which pages belong to which address ----

const dynamicPart = '[^/]+/?';

function toPathRegex(given: string, exactMatch: boolean | undefined): RegExp {
  const path = given.startsWith('/') ? given : `/${given}`;
  const state = { lastIndex: 0, inDynamic: false, source: '^' };
  const escape = (text: string): string => text.replace(/[|\\{}()[\]^$+*?.]/g, '\\$&');
  const append = (index: number): void => {
    state.source += state.inDynamic ? dynamicPart : escape(path.slice(state.lastIndex, index));
    if (index === path.length) {
      if (state.inDynamic) {
        // An exact path that ends in a dynamic part does not match what follows another slash.
        if (exactMatch === true) state.source += '$';
      } else {
        const suffix = exactMatch === true ? '' : '.*';
        state.source = state.source.endsWith('/')
          ? `${state.source}${suffix}$`
          : `${state.source}(/${suffix})?(#.*)?$`;
      }
    }
    state.inDynamic = !state.inDynamic;
    state.lastIndex = index;
  };
  for (let index = 0; index < path.length; index += 1) {
    const char = path[index];
    if ((!state.inDynamic && char === ':') || (state.inDynamic && char === '/')) append(index);
  }
  append(path.length);
  return new RegExp(state.source, 'i');
}

export type ActivityFn = (location: Location) => boolean;

export function pathToActiveWhen(path: string, exactMatch?: boolean): ActivityFn {
  const regex = toPathRegex(path, exactMatch);
  return (location) => {
    const origin = location.origin || `${location.protocol}//${location.host}`;
    const route = location.href.replace(origin, '').replace(location.search, '').split('?')[0];
    return regex.test(route ?? '');
  };
}

// ---- Pages ----

interface Registered extends Loadable {
  activeWhen: ActivityFn;
}

const apps: Registered[] = [];

function shouldBeActive(app: Registered): boolean {
  try {
    return app.activeWhen(window.location);
  } catch (error) {
    handleError(error, app, 'SKIP_BECAUSE_BROKEN');
    return false;
  }
}

interface Registration {
  name: string;
  app: unknown;
  activeWhen: unknown;
  customProps?: unknown;
}

const validCustomProps = (props: unknown): boolean =>
  !props || typeof props === 'function' || (typeof props === 'object' && !Array.isArray(props));

function sanitize(
  nameOrConfig: unknown,
  appOrLoad: unknown,
  activeWhen: unknown,
  customProps: unknown,
): Registration {
  if (typeof nameOrConfig === 'object') {
    const config = nameOrConfig as Record<string, unknown> | null;
    if (Array.isArray(config) || config === null) {
      throw new Error(describe(39, [], "Configuration object can't be an Array or null!"));
    }
    const validKeys = ['name', 'app', 'activeWhen', 'customProps'];
    const invalid = Object.keys(config).filter((key) => !validKeys.includes(key));
    if (invalid.length !== 0) {
      throw new Error(
        describe(
          38,
          [validKeys.join(', '), invalid.join(', ')],
          `The configuration object accepts only: ${validKeys.join(', ')}. Invalid keys: ${invalid.join(', ')}.`,
        ),
      );
    }
    if (typeof config['name'] !== 'string' || config['name'].length === 0) {
      throw new Error(
        describe(20, [], 'The config.name on registerApplication must be a non-empty string'),
      );
    }
    if (typeof config['app'] !== 'object' && typeof config['app'] !== 'function') {
      throw new Error(
        describe(
          20,
          [],
          'The config.app on registerApplication must be an application or a loading function',
        ),
      );
    }
    const stringOrFunction = (value: unknown): boolean =>
      typeof value === 'string' || typeof value === 'function';
    const when = config['activeWhen'];
    if (!stringOrFunction(when) && !(Array.isArray(when) && when.every(stringOrFunction))) {
      throw new Error(
        describe(
          24,
          [],
          'The config.activeWhen on registerApplication must be a string, function or an array with both',
        ),
      );
    }
    if (!validCustomProps(config['customProps'])) {
      throw new Error(describe(22, [], 'The optional config.customProps must be an object'));
    }
    return {
      name: config['name'],
      app: config['app'],
      activeWhen: config['activeWhen'],
      customProps: config['customProps'],
    };
  }
  if (typeof nameOrConfig !== 'string' || nameOrConfig.length === 0) {
    throw new Error(
      describe(
        20,
        [],
        "The 1st argument to registerApplication must be a non-empty string 'appName'",
      ),
    );
  }
  if (!appOrLoad) {
    throw new Error(
      describe(
        23,
        [],
        'The 2nd argument to registerApplication must be an application or loading application function',
      ),
    );
  }
  if (typeof activeWhen !== 'function') {
    throw new Error(
      describe(24, [], 'The 3rd argument to registerApplication must be an activeWhen function'),
    );
  }
  if (!validCustomProps(customProps)) {
    throw new Error(
      describe(22, [], 'The optional 4th argument is a customProps and must be an object'),
    );
  }
  return { name: nameOrConfig, app: appOrLoad, activeWhen, customProps };
}

function toActivityFn(activeWhen: unknown): ActivityFn {
  const list = (Array.isArray(activeWhen) ? activeWhen : [activeWhen]) as unknown[];
  const functions = list.map((item) =>
    typeof item === 'function' ? (item as ActivityFn) : pathToActiveWhen(item as string),
  );
  return (location) => functions.some((fn) => fn(location));
}

let started = false;

export function registerApplication(
  nameOrConfig: unknown,
  appOrLoad?: unknown,
  activeWhen?: unknown,
  customProps?: unknown,
): void {
  const registration = sanitize(nameOrConfig, appOrLoad, activeWhen, customProps);
  if (apps.some((app) => app.name === registration.name)) {
    throw new Error(
      describe(
        21,
        [registration.name],
        `There is already an app registered with name ${registration.name}`,
      ),
    );
  }
  const app = registration.app;
  apps.push({
    kind: 'application',
    name: registration.name,
    status: 'NOT_LOADED',
    parcels: {},
    loadErrorTime: null,
    customProps: registration.customProps ? registration.customProps : {},
    loadApp: typeof app === 'function' ? (app as Loadable['loadApp']) : () => Promise.resolve(app),
    activeWhen: toActivityFn(registration.activeWhen),
  });
  void reroute();
}

export function start(options?: { urlRerouteOnly?: boolean }): void {
  started = true;
  patchHistoryApi(options?.urlRerouteOnly ?? true);
  void reroute();
}

// ---- Changing pages ----

interface Waiting {
  resolve: (value: unknown) => void;
  reject: (reason: unknown) => void;
  eventArguments: [Event] | undefined;
}

let changeUnderway = false;
let waiting: Waiting[] = [];
// Where the page was when this code loaded (there is no page when tests run it without one).
let currentUrl = typeof window === 'undefined' ? '' : window.location.href;

function changesNeeded(): Record<'unmount' | 'load' | 'mount', Registered[]> {
  const unmount: Registered[] = [];
  const load: Registered[] = [];
  const mount: Registered[] = [];
  const now = Date.now();
  for (const app of apps) {
    const shouldBe = app.status !== 'SKIP_BECAUSE_BROKEN' && shouldBeActive(app);
    switch (app.status) {
      case 'LOAD_ERROR':
        // A page that failed to load is tried again, but not within 200 ms.
        if (shouldBe && now - (app.loadErrorTime ?? 0) >= 200) load.push(app);
        break;
      case 'NOT_LOADED':
      case 'LOADING_SOURCE_CODE':
        if (shouldBe) load.push(app);
        break;
      case 'NOT_BOOTSTRAPPED':
      case 'NOT_MOUNTED':
        if (shouldBe) mount.push(app);
        break;
      case 'MOUNTED':
        if (!shouldBe) unmount.push(app);
        break;
      default:
        // Every other status is left alone.
        break;
    }
  }
  return { unmount, load, mount };
}

function reroute(
  pending: Waiting[] = [],
  eventArguments?: [Event],
  silent = false,
): Promise<unknown> {
  if (changeUnderway) {
    return new Promise((resolve, reject) => {
      waiting.push({ resolve, reject, eventArguments });
    });
  }

  const { unmount: toUnmount, load: toLoad, mount: toMount } = changesNeeded();
  const cancelPromises: Promise<unknown>[] = [];
  const oldUrl = currentUrl;
  const newUrl = (currentUrl = window.location.href);
  let changed: Registered[] = toLoad;

  const cancelNavigation = (value: unknown = true): void => {
    const thenable = value as { then?: unknown } | null | undefined;
    const promise =
      typeof thenable?.then === 'function' ? (value as Promise<unknown>) : Promise.resolve(value);
    cancelPromises.push(
      promise.catch((reason: unknown) => {
        console.warn(
          new Error(
            describe(
              42,
              [],
              `single-spa: A cancelNavigation promise rejected with the following value: ${String(reason)}`,
            ),
          ),
        );
        console.warn(reason);
        // A refusal that fails means the move goes ahead.
        return false;
      }),
    );
  };

  const mountedNames = (): string[] =>
    apps.filter((app) => app.status === 'MOUNTED').map((app) => app.name);

  /** What the two events carry: which pages start, which stop, and the new state of each. */
  const eventDetail = (beforeChanges: boolean, extra?: object): CustomEventInit => {
    const newAppStatuses: Record<string, string> = {};
    const appsByNewStatus: Record<string, string[]> = {
      MOUNTED: [],
      NOT_MOUNTED: [],
      NOT_LOADED: [],
      SKIP_BECAUSE_BROKEN: [],
    };
    const add = (app: Registered, status?: string): void => {
      const value = status ?? app.status;
      newAppStatuses[app.name] = value;
      (appsByNewStatus[value] ??= []).push(app.name);
    };
    if (beforeChanges) {
      for (const app of toLoad.concat(toMount)) add(app, 'MOUNTED');
      for (const app of toUnmount) add(app, 'NOT_MOUNTED');
    } else {
      for (const app of changed) add(app);
    }
    return {
      detail: {
        newAppStatuses,
        appsByNewStatus,
        totalAppChanges: changed.length,
        originalEvent: eventArguments?.[0],
        oldUrl,
        newUrl,
        ...extra,
      },
    };
  };

  const fire = (name: string, init: CustomEventInit): void => {
    // A move that was refused is put back without anyone being told.
    if (!silent) window.dispatchEvent(new CustomEvent(`single-spa:${name}`, init));
  };

  const callAllHeldListeners = (): void => {
    // When a refused move is being put back, the pages are not told the address changed.
    if (silent) return;
    for (const waitingOne of pending) callHeldListeners(waitingOne.eventArguments);
    callHeldListeners(eventArguments);
  };

  const finish = (): string[] => {
    const result = mountedNames();
    for (const one of pending) one.resolve(result);
    try {
      fire('routing-event', eventDetail(false));
    } catch (error) {
      // A listener that fails must not stop the page system.
      setTimeout(() => {
        throw error;
      });
    }
    changeUnderway = false;
    if (waiting.length > 0) {
      const next = waiting;
      waiting = [];
      void reroute(next);
    }
    return result;
  };

  const tryToMount = (app: Registered, unmountAll: Promise<unknown>): Promise<unknown> => {
    // A page may have stopped being wanted while it loaded, so this is asked a second time.
    if (shouldBeActive(app)) {
      return toBootstrapPromise(app).then((bootstrapped) =>
        unmountAll.then(() => (shouldBeActive(app) ? toMountPromise(bootstrapped) : bootstrapped)),
      );
    }
    return unmountAll.then(() => app);
  };

  if (started) {
    changeUnderway = true;
    changed = toUnmount.concat(toLoad, toMount);
    return Promise.resolve().then(() => {
      fire('before-routing-event', eventDetail(true, { cancelNavigation }));
      return Promise.all(cancelPromises).then((values) => {
        if (values.some(Boolean)) {
          // Put the address back as it was, without the page system noticing.
          originalReplaceState?.call(
            window.history,
            window.history.state as unknown,
            '',
            oldUrl.substring(window.location.origin.length),
          );
          currentUrl = window.location.href;
          changeUnderway = false;
          return reroute(pending, eventArguments, true);
        }
        // Stopping a page takes the same number of steps as in real single-spa, which also
        // asks whether the page is to be unloaded; here no page ever is.
        const unmountAll = Promise.all(
          toUnmount.map((app) =>
            toUnmountPromise(app).then((stopped) => Promise.resolve().then(() => stopped)),
          ),
        );
        // Pages are loaded and started while others stop, but are started only when all have stopped.
        const loadThenMount = toLoad.map((app) =>
          toLoadPromise(app).then((loaded) => tryToMount(loaded as Registered, unmountAll)),
        );
        const mountOnly = toMount
          .filter((app) => !toLoad.includes(app))
          .map((app) => tryToMount(app, unmountAll));
        return unmountAll
          .catch((error: unknown) => {
            callAllHeldListeners();
            throw error;
          })
          .then(() => {
            // The pages that had to stop have stopped, so the held news can be told now.
            callAllHeldListeners();
            return Promise.all(loadThenMount.concat(mountOnly))
              .catch((error: unknown) => {
                for (const one of pending) one.reject(error);
                throw error;
              })
              .then(finish);
          });
      });
    });
  }
  return Promise.resolve().then(() =>
    Promise.all(toLoad.map(toLoadPromise))
      .then(callAllHeldListeners)
      .then(() => [])
      .catch((error: unknown) => {
        callAllHeldListeners();
        throw error;
      }),
  );
}
