// The little of React and ReactDOM that the helper needs. React is handed in by the caller, as it
// is to the real helper, so that the helper uses the caller's copy of React and never its own.
import type { ComponentClass, Context, ReactElement } from 'react';

export type Props = Record<string, unknown>;

export interface ReactApi {
  createElement: (type: unknown, props?: unknown, ...children: unknown[]) => ReactElement;
  createContext?: () => Context<unknown>;
  Component: ComponentClass<Props>;
  version?: unknown;
}

export interface RootHandle {
  render?: (element: ReactElement) => void;
  unmount?: () => void;
}

export interface ReactDomApi {
  createRoot?: (element: HTMLElement) => RootHandle;
  unstable_createRoot?: (element: HTMLElement) => RootHandle;
  createBlockingRoot?: (element: HTMLElement) => RootHandle;
  unstable_createBlockingRoot?: (element: HTMLElement) => RootHandle;
  hydrateRoot?: (element: HTMLElement, content: ReactElement) => RootHandle;
  hydrate?: (content: ReactElement, element: HTMLElement) => unknown;
  render?: (content: ReactElement, element: HTMLElement) => unknown;
  unmountComponentAtNode?: (element: HTMLElement) => unknown;
}

export interface Options {
  React: ReactApi | null;
  ReactDOM: ReactDomApi | null;
  ReactDOMClient: ReactDomApi | null;
  rootComponent: unknown;
  loadRootComponent: ((props: Props) => Promise<unknown>) | null;
  errorBoundary: ((error: unknown, info: unknown, props: Props) => ReactElement) | null;
  errorBoundaryClass: ComponentClass<Props> | null;
  domElementGetter: ((props: Props) => HTMLElement) | null;
  domElement?: HTMLElement | null;
  parcelCanUpdate: boolean;
  suppressComponentDidCatchWarning: boolean;
  renderType?: string | (() => string);
  domElements: Record<string, HTMLElement>;
  renderResults: Record<string, RootHandle | null>;
  updateResolves: Record<string, (() => void)[]>;
  unmountResolves: Record<string, () => void>;
  SingleSpaRoot?: ComponentClass<Props>;
}
