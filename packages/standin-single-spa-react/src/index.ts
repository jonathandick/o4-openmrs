// O4's stand-in for the package `single-spa-react`: the helper that turns a React component into
// the functions a page or piece is started, updated and stopped with, and the context that
// hands a part its props. Contract: specs/no-single-spa-stage-1.md.
import {
  createContext,
  type ComponentClass,
  type Context,
  type ReactElement,
  type ReactNode,
} from 'react';
import { chooseDomElementGetter } from './dom.ts';
import type { Options, Props, ReactApi, ReactDomApi, RootHandle } from './react-types.ts';

/**
 * The context each started part finds its props in. It is made when this package loads, from
 * the page's one copy of React, as the real package does.
 */
export let SingleSpaContext: Context<unknown> | null = createContext<unknown>(undefined);

const defaults: Options = {
  React: null,
  ReactDOM: null,
  ReactDOMClient: null,
  rootComponent: null,
  loadRootComponent: null,
  errorBoundary: null,
  errorBoundaryClass: null,
  domElementGetter: null,
  parcelCanUpdate: true,
  suppressComponentDidCatchWarning: false,
  domElements: {},
  renderResults: {},
  updateResolves: {},
  unmountResolves: {},
};

export interface Lifecycle {
  bootstrap: (props: Props) => Promise<unknown>;
  mount: (props: Props) => Promise<unknown>;
  unmount: (props: Props) => Promise<unknown>;
  update?: (props: Props) => Promise<unknown>;
}

/** What the module gives. Anything beyond these names is ignored, as it is by the real helper. */
export type HelperOptions = Partial<Options>;

export default function singleSpaReact(given: unknown): Lifecycle {
  if (typeof given !== 'object' || given === null) {
    throw new Error('The helper needs a configuration object');
  }
  const options: Options = { ...defaults, ...(given as HelperOptions) };
  if (!options.React) throw new Error('single-spa-react must be passed opts.React');
  if (!options.ReactDOM && !options.ReactDOMClient) {
    throw new Error('single-spa-react must be passed opts.ReactDOM or opts.ReactDOMClient');
  }
  if (options.renderType === undefined) {
    options.renderType = options.ReactDOMClient?.createRoot ? 'createRoot' : 'render';
  }
  if (!options.rootComponent && !options.loadRootComponent) {
    throw new Error('single-spa-react must be passed opts.rootComponent or opts.loadRootComponent');
  }
  if (options.errorBoundary && typeof options.errorBoundary !== 'function') {
    throw new Error(
      'The errorBoundary opt for single-spa-react must either be omitted or be a function that returns React elements',
    );
  }
  if (!SingleSpaContext && options.React.createContext) {
    SingleSpaContext = options.React.createContext();
  }
  options.SingleSpaRoot = makeRoot(options);

  const lifecycle: Lifecycle = {
    bootstrap: (props) => bootstrap(options, props),
    mount: (props) => mount(options, props),
    unmount: (props) => unmount(options, props),
  };
  if (options.parcelCanUpdate) lifecycle.update = (props) => update(options, props);
  return lifecycle;
}

function react(options: Options): ReactApi {
  if (!options.React) throw new Error('single-spa-react must be passed opts.React');
  return options.React;
}

/** The wrapper that tells the helper when React has drawn, updated and removed a part. */
function makeRoot(options: Options): ComponentClass<Props> {
  const Base = react(options).Component;
  class Root extends Base {
    constructor(props: Props) {
      super(props);
      Root.displayName = `SingleSpaRoot(${String(props['name'])})`;
    }
    override componentDidMount(): void {
      setTimeout(this.props['mountFinished'] as () => void);
    }
    override componentWillUnmount(): void {
      setTimeout(this.props['unmountFinished'] as () => void);
    }
    override render(): ReactNode {
      setTimeout(this.props['updateFinished'] as () => void);
      return this.props['children'] as ReactNode;
    }
  }
  return Root;
}

function bootstrap(options: Options, props: Props): Promise<void> {
  if (options.rootComponent) return Promise.resolve();
  const load = options.loadRootComponent;
  if (!load) return Promise.resolve();
  return load(props).then((component) => {
    options.rootComponent = component;
  });
}

function reactDom(options: Options): ReactDomApi {
  return (options.ReactDOMClient ?? options.ReactDOM) as ReactDomApi;
}

function renderType(options: Options): string {
  return typeof options.renderType === 'function'
    ? options.renderType()
    : (options.renderType ?? '');
}

function majorVersion(api: ReactApi): number | undefined {
  const version = api.version;
  if (typeof version !== 'string' || !version.includes('.')) return undefined;
  const major = Number(version.slice(0, version.indexOf('.')));
  return Number.isNaN(major) ? undefined : major;
}

function warnIfNoErrorBoundary(options: Options, props: Props): void {
  const major = majorVersion(react(options));
  if (
    options.suppressComponentDidCatchWarning ||
    major === undefined ||
    major < 16 ||
    options.errorBoundary ||
    options.errorBoundaryClass
  ) {
    return;
  }
  const who = (props['name'] ?? props['appName'] ?? props['childAppName']) as string;
  const component = options.rootComponent as { prototype?: { componentDidCatch?: unknown } };
  if (component.prototype) {
    if (!component.prototype.componentDidCatch) {
      console.warn(
        `single-spa-react: ${who}'s rootComponent should implement componentDidCatch to avoid accidentally unmounting the entire single-spa application.`,
      );
    }
  } else {
    console.warn(
      `single-spa-react: ${who}'s rootComponent does not implement an error boundary.  If using a functional component, consider providing an opts.errorBoundary to singleSpaReact(opts).`,
    );
  }
}

function mount(options: Options, props: Props): Promise<unknown> {
  const name = props['name'] as string;
  return new Promise((resolve) => {
    warnIfNoErrorBoundary(options, props);
    // The browser calls this from a timer, and the helper hands back what it is called on.
    const element = reactElement(options, props, function (this: unknown) {
      resolve(this);
    });
    const domElement = chooseDomElementGetter(options, props)();
    const type = renderType(options);
    const dom = reactDom(options);
    const draw = dom[type as keyof ReactDomApi] as unknown;
    if (typeof draw !== 'function') {
      throw new Error(`renderType "${type}" did not return a function.`);
    }
    let result: RootHandle | null;
    switch (type) {
      case 'createRoot':
      case 'unstable_createRoot':
      case 'createBlockingRoot':
      case 'unstable_createBlockingRoot': {
        const root = (draw as (element: HTMLElement) => RootHandle).call(dom, domElement);
        root.render?.(element);
        result = root;
        break;
      }
      case 'hydrateRoot':
        result = (draw as (e: HTMLElement, c: ReactElement) => RootHandle).call(
          dom,
          domElement,
          element,
        );
        break;
      default:
        (draw as (c: ReactElement, e: HTMLElement) => unknown).call(dom, element, domElement);
        result = null;
    }
    options.domElements[name] = domElement;
    options.renderResults[name] = result;
  });
}

function unmount(options: Options, props: Props): Promise<void> {
  const name = props['name'] as string;
  return new Promise((resolve) => {
    options.unmountResolves[name] = resolve;
    const result = options.renderResults[name];
    if (result?.unmount) {
      result.unmount();
    } else {
      // React 18 and later have no such function, so a part that never got drawn fails to stop
      // here, with the engine's own TypeError, as it does with the real helper.
      (reactDom(options) as Required<ReactDomApi>).unmountComponentAtNode(
        options.domElements[name] as HTMLElement,
      );
    }
    Reflect.deleteProperty(options.domElements, name);
    Reflect.deleteProperty(options.renderResults, name);
  });
}

function update(options: Options, props: Props): Promise<void> {
  const name = props['name'] as string;
  return new Promise((resolve) => {
    (options.updateResolves[name] ??= []).push(resolve);
    const element = reactElement(options, props, null);
    const result = options.renderResults[name];
    if (result?.render) {
      result.render(element);
    } else {
      const domElement = chooseDomElementGetter(options, props)();
      reactDom(options).render?.(element, domElement);
    }
  });
}

/** What is drawn for one part: its component in the context, in its error boundary, in the root. */
function reactElement(
  options: Options,
  props: Props,
  mountFinished: (() => void) | null,
): ReactElement {
  const { createElement } = react(options);
  const name = props['name'] as string;
  const component = createElement(options.rootComponent, props);
  let element: ReactElement = SingleSpaContext
    ? createElement(SingleSpaContext.Provider, { value: props }, component)
    : component;
  if (
    options.errorBoundary ||
    props['errorBoundary'] ||
    options.errorBoundaryClass ||
    props['errorBoundaryClass']
  ) {
    options.errorBoundaryClass =
      options.errorBoundaryClass ??
      (props['errorBoundaryClass'] as ComponentClass<Props> | undefined) ??
      makeErrorBoundary(options, props);
    element = createElement(options.errorBoundaryClass, props, element);
  }
  return createElement(
    options.SingleSpaRoot,
    {
      ...props,
      mountFinished,
      updateFinished() {
        const waiting = options.updateResolves[name];
        if (waiting) {
          for (const resolve of waiting) resolve();
          Reflect.deleteProperty(options.updateResolves, name);
        }
      },
      unmountFinished() {
        const resolve = options.unmountResolves[name];
        if (resolve) {
          resolve();
          Reflect.deleteProperty(options.unmountResolves, name);
        }
      },
    },
    element,
  );
}

function makeErrorBoundary(options: Options, props: Props): ComponentClass<Props> {
  const Base = react(options).Component;
  class Boundary extends Base {
    constructor(boundaryProps: Props) {
      super(boundaryProps);
      this.state = { caughtError: null, caughtErrorInfo: null };
      Boundary.displayName = `SingleSpaReactErrorBoundary(${String(boundaryProps['name'])})`;
    }
    override render(): ReactNode {
      const state = this.state as unknown as { caughtError: unknown; caughtErrorInfo: unknown };
      if (state.caughtError) {
        const show = (options.errorBoundary ?? props['errorBoundary']) as NonNullable<
          Options['errorBoundary']
        >;
        return show(state.caughtError, state.caughtErrorInfo, this.props);
      }
      return this.props['children'] as ReactNode;
    }
    override componentDidCatch(error: unknown, info: unknown): void {
      this.setState({ caughtError: error, caughtErrorInfo: info });
    }
  }
  return Boundary;
}
