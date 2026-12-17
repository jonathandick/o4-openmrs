// O4's page switch (specs/o4-seam.md, rules 1 and 2; first built as the trial of
// docs/trials/2026-12-16-seam.md). It takes the place of two things: O3's hand-over of its pages to single-spa
// (`finishRegisteringAllApps`), and the page handling that hand-over drives.
//
// Every O3 page is drawn as a plain React component, all of them in ONE React tree, each in the
// place on the page O3 gives it. The component comes from the module's own start file: the
// build points the module's framework import at O4 (the door), and O4's `getAsyncLifecycle`
// hands the component over beside the four functions O3 expects.
//
// The order at a move, with nothing asynchronous in the part that matters:
//   1. the news of the move is stopped before any module's own router hears it;
//   2. anyone may refuse the move (O3's workspaces do, for unsaved work);
//   3. the leaving pages are removed from the page, at once;
//   4. the news is let through to the modules' routers;
//   5. the arriving pages are loaded and drawn; then "the page has changed" is announced.
import React, { useLayoutEffect, useSyncExternalStore, type ComponentType } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import {
  getFeatureFlag,
  getSessionStore,
  importDynamic,
  loadLifeCycles,
  type OpenmrsRoutes,
} from '@openmrs/esm-framework/src/internal';
import { hasOwnAddress, pageIsOn, pageList, routeIsOn, type PageEntry } from './pages-on.ts';
import { loadO4Routes, type O4Route } from '../steps/routes-page.tsx';

interface Page {
  name: string;
  app: string;
  component: string;
  place: HTMLElement;
  /** An O3 page's declaration. Absent for O4's own two: its routes, and the "no page" screen. */
  entry?: PageEntry;
  own?: 'o4-routes' | 'no-page';
}

type Plain = ComponentType<Record<string, unknown>>;
interface Shown {
  page: Page;
  Component: Plain;
  /** For a page written by hand: resolves when its own start (bootstrap, mount) is done. */
  started?: Promise<void>;
}

// ---- Which pages belong to which address: decided by the pure functions of pages-on.ts ----

/** The address as pages-on.ts takes it: the part after the app's own. */
function addressOf(location: Location, base: string): string {
  const own = base.replace(/\/$/, '').toLowerCase();
  const inApp = location.pathname.toLowerCase().startsWith(own);
  const path = inApp ? location.pathname.slice(own.length) : location.pathname;
  return path + location.search + location.hash;
}

/** The pages of every module, in the build report's order, each with its place on the page. */
function pagesOf(routes: OpenmrsRoutes): Page[] {
  const counts = new Map<string, number>();
  return pageList(routes.routes).map((entry) => {
    const app = entry.module;
    const index = counts.get(app) ?? 0;
    counts.set(app, index + 1);
    const name = `${app}-page-${String(index)}`;
    const container = document.getElementById(entry.place);
    if (container === null) {
      throw new Error(`${app} ${entry.component} has no place: "${entry.place}" is missing`);
    }
    const place = document.createElement('div');
    // The id O3 gives a page's place. O3's code and O3's tests find the place by it.
    place.id = `single-spa-application:${name}`;
    container.appendChild(place);
    return { name, app, component: entry.component, place, entry };
  });
}

/** A place in the pages area for one of O4's own two entries, named as an O3 page's is. */
function ownPage(own: 'o4-routes' | 'no-page'): Page {
  const container = document.getElementById(pagesAreaId);
  if (container === null) throw new Error(`O4's page switch has no pages area`);
  const place = document.createElement('div');
  const name = `o4-${own === 'no-page' ? 'no-page' : 'routes'}`;
  place.id = `single-spa-application:${name}`;
  container.appendChild(place);
  return { name, app: 'o4', component: own, place, own };
}
const pagesAreaId = 'omrs-apps-container';

/** Rule 5: the screen for an address no O4 screen and no page with an address of its own has. */
function NoPage({ base }: { base: string }) {
  const address = useSyncExternalStore(
    (watcher) => {
      window.addEventListener('popstate', watcher);
      return () => {
        window.removeEventListener('popstate', watcher);
      };
    },
    () => window.location.pathname + window.location.search + window.location.hash,
  );
  // With nobody logged in the app goes to the login page: until a session is known to be there,
  // the screen's words are not shown (specs/o4-seam.md, rule 5).
  const loggedIn = useSyncExternalStore(
    (watcher) => getSessionStore().subscribe(watcher),
    () => {
      const state = getSessionStore().getState();
      return state.loaded && state.session?.authenticated === true;
    },
  );
  if (!loggedIn) return null;
  const home = `${base.replace(/\/$/, '')}/home`;
  return (
    <div style={{ padding: '2rem' }}>
      <h2>There is no page at this address</h2>
      <p>{address}</p>
      <a
        href={home}
        onClick={(event) => {
          event.preventDefault();
          window.history.pushState(null, '', home);
        }}
      >
        Go to the home page
      </a>
    </div>
  );
}

// ---- What is on screen: one React tree ----

let shown: readonly Shown[] = [];
const watchers = new Set<() => void>();

function setShown(next: readonly Shown[]): void {
  shown = next;
  flushSync(() => {
    for (const watcher of watchers) watcher();
  });
}

function Pages() {
  const pages = useSyncExternalStore(
    (watcher) => {
      watchers.add(watcher);
      return () => watchers.delete(watcher);
    },
    () => shown,
  );
  return (
    <>{pages.map(({ page, Component }) => createPortal(<Component />, page.place, page.name))}</>
  );
}

/** The error box, in a page's place, for something declared as a page that is not one. */
function ErrorBox({ page, reason }: { page: Page; reason: string }) {
  return (
    <div role="alert" style={{ padding: '1rem' }}>
      <h3>This page could not be shown</h3>
      <p>
        Module {page.app}, page {page.component}: {reason}
      </p>
    </div>
  );
}

function errorBoxFor(page: Page, reason: string): Shown {
  console.error(`O4: the page ${page.component} of ${page.app} could not be shown: ${reason}`);
  return { page, Component: () => <ErrorBox page={page} reason={reason} /> };
}

type Step = (props: Record<string, unknown>) => unknown;
interface ByHand {
  bootstrap?: Step | Step[];
  mount?: Step | Step[];
  unmount?: Step | Step[];
}
const steps = (value: Step | Step[] | undefined): Step[] =>
  value === undefined ? [] : [value].flat().filter((step) => typeof step === 'function');
const bootstrapped = new WeakSet<object>();

/**
 * A page not made with the framework's helpers runs as the module wrote it (rule 6): its own
 * start when drawn, its own clean-up when taken down, in the order of every other page.
 */
function byHand(page: Page, lifecycle: ByHand): Shown {
  let finished: () => void = () => undefined;
  const started = new Promise<void>((resolve) => {
    finished = resolve;
  });
  const props = (): Record<string, unknown> => ({ name: page.name, domElement: page.place });
  const run = async (list: Step[]): Promise<void> => {
    for (const step of list) await step(props());
  };
  function Page() {
    useLayoutEffect(() => {
      const state = { cancelled: false };
      void (async () => {
        try {
          if (!bootstrapped.has(lifecycle)) {
            bootstrapped.add(lifecycle);
            await run(steps(lifecycle.bootstrap));
          }
          if (!state.cancelled) await run(steps(lifecycle.mount));
        } catch (error) {
          console.error(`O4: the page ${page.component} of ${page.app} failed to start`, error);
        } finally {
          finished();
        }
      })();
      return () => {
        state.cancelled = true;
        run(steps(lifecycle.unmount)).catch((error: unknown) => {
          console.error(`O4: the page ${page.component} of ${page.app} failed to stop`, error);
        });
      };
    }, []);
    return null;
  }
  return { page, Component: Page, started };
}

async function componentOf(page: Page, o4Routes: readonly O4Route[], base: string): Promise<Shown> {
  if (page.own === 'o4-routes') return { page, Component: await loadO4Routes(o4Routes, base) };
  if (page.own === 'no-page') return { page, Component: () => <NoPage base={base} /> };
  // O3's loader answers an export that is not a function with a lifecycle that does nothing;
  // a page that is not a page at all is told apart here, before it asks.
  const hash = page.component.indexOf('#');
  const appName = hash >= 0 ? page.component.slice(0, hash) : page.app;
  const exportName = hash >= 0 ? page.component.slice(hash + 1) : page.component;
  const loadedModule = await importDynamic<Record<string, unknown> | undefined>(appName).catch(
    () => undefined,
  );
  if (typeof loadedModule?.[exportName] !== 'function') {
    return errorBoxFor(page, `its export ${exportName} is not a function that gives a page`);
  }
  let lifecycle: (ByHand & { o4?: { Component?: Plain } }) | undefined;
  try {
    // O3's own loader: it runs the module's one-time set-up exactly once, then calls the export.
    lifecycle = (await loadLifeCycles(page.app, page.component)) as typeof lifecycle;
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return errorBoxFor(page, `it failed to load (${reason})`);
  }
  const component = lifecycle?.o4?.Component;
  if (component !== undefined) return { page, Component: component };
  if (
    typeof lifecycle === 'object' &&
    (steps(lifecycle.bootstrap).length > 0 ||
      steps(lifecycle.mount).length > 0 ||
      steps(lifecycle.unmount).length > 0)
  ) {
    return byHand(page, lifecycle);
  }
  return errorBoxFor(page, 'it gives nothing that can be started, drawn or taken down');
}

// ---- Moves ----

const marked = new WeakSet<Event>();
/** The moves a history call made, told as a move: whether O3's "go to" made it. */
const madeByHistory = new WeakMap<Event, { goTo: boolean }>();
let lastUrl = '';
let lastState: unknown = null;
let moving: Promise<void> = Promise.resolve();

function announce(name: string, detail: Record<string, unknown>): void {
  window.dispatchEvent(new CustomEvent(name, { detail }));
}

/** The pages on at an address: O3's, O4's routes when one is on, the "no page" screen when none. */
function wantedAt(all: Page[], o4Routes: readonly O4Route[], address: string): Page[] {
  const o3 = all.filter(
    (page) => page.entry !== undefined && pageIsOn(page.entry, address, getFeatureFlag),
  );
  const routesOn = o4Routes.some((route) => routeIsOn(route, address));
  const noPage =
    !routesOn && !o3.some((page) => page.entry !== undefined && hasOwnAddress(page.entry));
  return all.filter(
    (page) =>
      o3.includes(page) ||
      (page.own === 'o4-routes' && routesOn) ||
      (page.own === 'no-page' && noPage),
  );
}

/** Steps 2 to 5 for the address the browser is at now. */
async function move(
  all: Page[],
  o4Routes: readonly O4Route[],
  base: string,
  oldUrl: string,
  letNewsThrough: () => void,
  tellRoutersOnRefusal = false,
): Promise<void> {
  const newUrl = window.location.href;
  const address = addressOf(window.location, base);
  const wanted = wantedAt(all, o4Routes, address);
  const arriving = wanted.filter((page) => !shown.some((s) => s.page === page));
  const leaving = shown.filter((s) => !wanted.includes(s.page));

  // 2. Anyone may refuse. (The shell's own step C3 turns this into O3's "before-page-changed".)
  const answers: Promise<boolean>[] = [];
  announce('single-spa:before-routing-event', {
    oldUrl,
    newUrl,
    totalAppChanges: arriving.length + leaving.length,
    appsByNewStatus: { MOUNTED: arriving.map((page) => page.name) },
    cancelNavigation: (value?: boolean | Promise<boolean>) =>
      answers.push(Promise.resolve(value ?? true)),
  });
  const refused = (await Promise.all(answers)).some((answer) => answer);
  if (refused && oldUrl !== newUrl) {
    originalReplace?.(lastState, '', oldUrl);
    lastUrl = oldUrl;
    // A router inside a page moved its own view as it wrote the address (react-router does);
    // tell it the address went back, so its view ends where it was.
    if (tellRoutersOnRefusal) letNewsThrough();
    return;
  }

  // 3. The leaving pages are gone before any module's router hears of the new address.
  if (leaving.length > 0) setShown(shown.filter((s) => !leaving.includes(s)));
  // 4.
  lastUrl = newUrl;
  lastState = window.history.state;
  letNewsThrough();
  // 5.
  if (arriving.length > 0) {
    const loaded = await Promise.all(arriving.map((page) => componentOf(page, o4Routes, base)));
    const order = (s: Shown): number => all.indexOf(s.page);
    setShown([...shown, ...loaded].sort((a, b) => order(a) - order(b)));
    // A page written by hand has done what its start does before the move is announced.
    await Promise.all(loaded.flatMap((s) => (s.started === undefined ? [] : [s.started])));
  }
  announce('single-spa:routing-event', { oldUrl, newUrl });
}

let originalReplace: History['replaceState'] | undefined;

/** Makes the browser say so when a page changes the address itself, as it does for "back". */
function patch(method: 'pushState' | 'replaceState'): void {
  const original = window.history[method].bind(window.history);
  if (method === 'replaceState') originalReplace = original;
  window.history[method] = (...args: Parameters<History['pushState']>) => {
    const before = window.location.href;
    original(...args);
    if (window.location.href !== before) {
      const news = new PopStateEvent('popstate', { state: window.history.state as unknown });
      const goTo = (globalThis as unknown as Record<symbol, boolean | undefined>)[
        Symbol.for('o4.goTo')
      ];
      madeByHistory.set(news, { goTo: goTo === true });
      window.dispatchEvent(news);
    }
  };
}

/** Starts the page switch: draws the pages of the current address, and follows every move. */
export function startPages(routes: OpenmrsRoutes, o4Routes: readonly O4Route[] = []): void {
  const base = window.getOpenmrsSpaBase();
  const all = [
    ...pagesOf(routes),
    ...(o4Routes.length > 0 ? [ownPage('o4-routes')] : []),
    ownPage('no-page'),
  ];
  const host = document.createElement('div');
  host.id = 'o4-pages';
  document.body.appendChild(host);
  createRoot(host).render(<Pages />);

  lastUrl = window.location.href;
  lastState = window.history.state;
  patch('pushState');
  patch('replaceState');
  // Registered first and in the capture phase, so it hears of a move before any module's router.
  window.addEventListener(
    'popstate',
    (event) => {
      if (marked.has(event)) return; // 4: the news O4 has let through.
      event.stopImmediatePropagation(); // 1.
      const oldUrl = lastUrl;
      const state: unknown = event.state;
      const byHistory = madeByHistory.get(event);
      moving = moving
        .then(() =>
          move(
            all,
            o4Routes,
            base,
            oldUrl,
            () => {
              const news = new PopStateEvent('popstate', { state });
              marked.add(news);
              window.dispatchEvent(news);
            },
            byHistory !== undefined && !byHistory.goTo,
          ),
        )
        .catch((error: unknown) => {
          console.error('O4 could not change the page', error);
        });
    },
    true,
  );
  moving = moving
    .then(() => move(all, o4Routes, base, lastUrl, () => undefined))
    .catch((error: unknown) => {
      console.error('O4 could not draw the first page', error);
    });
}
