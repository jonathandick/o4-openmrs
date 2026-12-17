// Where on the page a piece or page is drawn.
import type { Options, Props } from './react-types.ts';

const kindOf = (value: unknown): string => typeof value;

/** The element a page is drawn in when its module does not name one: one made from its name. */
function defaultGetter(props: Props): () => HTMLElement {
  const name = (props['appName'] ?? props['name']) as string | undefined;
  if (!name) {
    throw new Error(
      'The helper was not given an application name as a prop, so it cannot make a unique dom element container for the react application',
    );
  }
  const id = `single-spa-application:${name}`;
  return () => {
    let element = document.getElementById(id);
    if (!element) {
      element = document.createElement('div');
      element.id = id;
      document.body.appendChild(element);
    }
    return element;
  };
}

/** A function that gives back the element to draw in, and checks what it gives. */
export function chooseDomElementGetter(options: Partial<Options>, props: Props): () => HTMLElement {
  const own = props['domElement'] as HTMLElement | undefined;
  const fromProps = props['domElementGetter'] as ((props: Props) => HTMLElement) | undefined;
  const chosen: unknown = own
    ? () => own
    : (fromProps ?? options.domElementGetter ?? defaultGetter(props));
  if (typeof chosen !== 'function') {
    throw new Error(
      `The helper was given an invalid domElementGetter for application or parcel '${String(props['name'])}'. Expected a function, received ${kindOf(chosen)}`,
    );
  }
  return () => {
    const element: unknown = (chosen as (props: Props) => unknown)(props);
    if (!(element instanceof HTMLElement)) {
      throw new Error(
        `The domElementGetter returned an invalid dom element for application or parcel '${String(props['name'])}'. Expected HTMLElement, received ${kindOf(element)}`,
      );
    }
    return element;
  };
}
