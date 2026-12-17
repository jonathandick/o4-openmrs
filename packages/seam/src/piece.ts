// The seam (specs/o4-seam.md): what a module's page or piece is. O3's three helpers, answered by O4.
//
// A module writes `export const root = getAsyncLifecycle(() => import('./root'), options)`.
// O3 turns that into four functions for single-spa (prepare, start here, update, stop). O4 gives
// back the plain React component itself (`o4.Component`), wrapped as O3 wraps it (settings,
// translations, an error boundary), which O4 draws directly.
import {
  Component as ReactComponent,
  createElement,
  type ComponentType,
  type ReactNode,
} from 'react';
import {
  openmrsComponentDecorator,
  type ComponentDecoratorOptions,
} from '@openmrs/esm-framework/src/internal';
import { pieceOf, type O4Piece } from './single-spa-react.tsx';

/**
 * Sits inside the framework's error box: writes the failed piece's name to the console, then
 * hands the failure on, so the box still shows in the piece's place (specs/o4-seam.md, rule 3).
 */
const named = new WeakSet<object>();

class NamesFailure extends ReactComponent<
  { label: string; children?: ReactNode },
  { failure?: { error: unknown } }
> {
  override state: { failure?: { error: unknown } } = {};
  static getDerivedStateFromError(error: unknown): { failure: { error: unknown } } {
    return { failure: { error } };
  }
  override render(): ReactNode {
    if (this.state.failure !== undefined) {
      // Here, not in componentDidCatch: a boundary that hands the failure on never gets that call.
      const { error } = this.state.failure;
      if (typeof error === 'object' && error !== null && !named.has(error)) {
        named.add(error);
        console.error(`O4: the piece ${this.props.label} failed`, error);
      }
      throw error;
    }
    return this.props.children;
  }
}

function withName<T>(Component: ComponentType<T>, options: ComponentDecoratorOptions) {
  return function Named(props: T) {
    const given = (props as { name?: unknown }).name;
    const label = `${typeof given === 'string' ? `${given} ` : ''}(${options.moduleName}/${options.featureName})`;
    return createElement(
      NamesFailure,
      { label },
      createElement(Component as ComponentType<Record<string, unknown>>, props as never),
    );
  };
}

export function getLifecycle<T>(
  Component: ComponentType<T>,
  options: ComponentDecoratorOptions,
): O4Piece {
  return pieceOf(
    openmrsComponentDecorator<T>(options)(
      withName(Component, options) as ComponentType<T>,
    ) as unknown as ComponentType<Record<string, unknown>>,
  );
}

export function getAsyncLifecycle<T>(
  lazy: () => Promise<{ default: ComponentType<T> }>,
  options: ComponentDecoratorOptions,
): () => Promise<O4Piece> {
  return () => lazy().then(({ default: Component }) => getLifecycle(Component, options));
}

export function getSyncLifecycle<T>(
  Component: ComponentType<T>,
  options: ComponentDecoratorOptions,
): () => Promise<O4Piece> {
  return () => Promise.resolve(getLifecycle(Component, options));
}
