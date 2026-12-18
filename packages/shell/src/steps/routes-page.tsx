// O4's routes (specs/o4-routes.md, rule 4 of specs/o4-seam.md): every O4 screen of a site, as one
// entry of the page switch. The page switch starts it at an address one of the routes matches and
// stops it at any other, as it does an O3 page, so an O4 screen and an O3 page are never on
// together.
import React, {
  useLayoutEffect,
  useMemo,
  useState,
  type ComponentType,
  type ReactNode,
} from 'react';
import { Route, Router, Routes } from 'react-router-dom';
import { createBrowserHistory } from '@remix-run/router';
import { openmrsComponentDecorator, registerModuleLoad } from '@openmrs/esm-framework/src/internal';

/** One O4 route, as the build report lists it. */
export interface O4Route {
  path: string;
  package: string;
  component: string;
}

type Exports = Record<string, ComponentType | undefined>;
type Drawn = { path: string; element?: ReactNode }[];

/** The router: react-router's own, told of every move by the browser history it listens to. */
function O4Routes({ base, drawn }: { base: string; drawn: Drawn }) {
  const [history] = useState(() => createBrowserHistory());
  const [where, setWhere] = useState({ action: history.action, location: history.location });
  useLayoutEffect(() => history.listen(setWhere), [history]);
  // O4's router does not move its own view when it writes an address: it waits to hear of the
  // move from the page switch. So when a move of its is refused, nothing needs telling it.
  const navigator = useMemo(() => {
    const mark = globalThis as unknown as Record<symbol, boolean | undefined>;
    const own =
      <A extends unknown[]>(move: (...args: A) => void) =>
      (...args: A): void => {
        mark[Symbol.for('o4.goTo')] = true;
        try {
          move(...args);
        } finally {
          mark[Symbol.for('o4.goTo')] = false;
        }
      };
    return {
      createHref: history.createHref.bind(history),
      go: history.go.bind(history),
      push: own(history.push.bind(history)),
      replace: own(history.replace.bind(history)),
    };
  }, [history]);
  return (
    <Router
      basename={base}
      location={where.location}
      navigationType={where.action}
      navigator={navigator}
    >
      <Routes>
        {drawn.map((route) => (
          <Route key={route.path} path={route.path} element={route.element} />
        ))}
      </Routes>
    </Router>
  );
}

/** Rule 4 of specs/o4-seam.md: O4's screens as one component, for the page switch to draw. */
export async function loadO4Routes(
  routes: readonly O4Route[],
  base: string,
): Promise<ComponentType<Record<string, unknown>>> {
  const spaBase = base.replace(/\/$/, '');
  const drawn: Drawn = routes.map((route) => ({ path: route.path }));
  for (const [index, route] of routes.entries()) {
    const screen = (await loadPackage(route.package))[route.component];
    const at = drawn[index];
    if (screen === undefined || at === undefined) {
      throw new Error(`The O4 package ${route.package} exports no ${route.component}`);
    }
    at.element ??= React.createElement(
      openmrsComponentDecorator({ moduleName: route.package, featureName: route.component })(
        screen,
      ),
    );
  }
  return () => <O4Routes base={spaBase} drawn={drawn} />;
}

const loadedPackages = new Map<string, Promise<Exports>>();

/** Reaches a package as the build reaches every compiled-in module; each package once. */
function loadPackage(name: string): Promise<Exports> {
  let exports = loadedPackages.get(name);
  if (exports === undefined) {
    const compiled = (window as unknown as Record<string, CompiledIn | undefined>)[
      name.replace(/[/\-@]/g, '_')
    ];
    if (compiled === undefined) throw new Error(`The O4 package ${name} is not in this build`);
    exports = Promise.resolve(compiled.get('./start')).then((factory) => {
      const made = factory();
      registerModuleLoad(name);
      return made;
    });
    loadedPackages.set(name, exports);
  }
  return exports;
}

/** What the build puts on the page for each compiled-in package. */
interface CompiledIn {
  get(part: string): Promise<() => Exports> | (() => Exports);
}
