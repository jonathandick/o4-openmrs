// The seam: start a piece from inside React, which O3's workspaces use, reading the context of
// O4's slim answer. (It began as a copy of the file of the same name in the stand-in package for
// single-spa-react, which is gone: specs/o4-seam.md, line G1.)
// The <Parcel> component: starts a piece (an extension, a workspace) inside a React tree.
// O3 takes it from `single-spa-react/parcel`.
import { Component, createElement, type ReactNode } from 'react';
import { SingleSpaContext } from './single-spa-react.tsx';

type Props = Record<string, unknown>;

interface ParcelHandle {
  mountPromise: Promise<unknown>;
  update?: (props: Props) => Promise<unknown>;
  getStatus: () => string;
  unmount: () => Promise<unknown>;
}

interface ParcelState {
  hasError: boolean;
}

const noMountParcel =
  '\n\t\t\t\t  <Parcel /> was not passed a mountParcel prop, nor is it rendered where mountParcel is within the React context.\n\t\t\t\t  If you are using <Parcel /> within a module that is not a single-spa application, you will need to import mountRootParcel from single-spa and pass it into <Parcel /> as a mountParcel prop\t\n\t\t\t\t';

export default class Parcel extends Component<Props, ParcelState> {
  static defaultProps = {
    wrapWith: 'div',
    wrapStyle: {},
    parcelDidMount() {
      // Nothing to do by default.
    },
  };

  private el: HTMLElement | null = null;
  private unmounted = false;
  private nextThingToDo: Promise<unknown> | undefined;
  private parcel: ParcelHandle | undefined;
  private createdDomElement: HTMLElement | undefined;
  private mountParcel: ((config: unknown, props: Props) => ParcelHandle) | null | undefined;

  constructor(props: Props) {
    super(props);
    this.state = { hasError: false };
    if (!props['config']) {
      throw new Error(
        "The Parcel component requires the 'config' prop to either be a parcel config or a loading function that returns a promise.",
      );
    }
  }

  private readonly handleRef = (element: HTMLElement | null): void => {
    this.el = element;
  };

  private addThingToDo(action: string, thing: () => unknown): void {
    if (this.state.hasError && action !== 'unmount') return;
    this.nextThingToDo = (this.nextThingToDo ?? Promise.resolve())
      .then(() => {
        if (!this.unmounted || action === 'unmount') return thing();
        return undefined;
      })
      .catch((error: unknown) => {
        this.nextThingToDo = Promise.resolve();
        this.setState({ hasError: true });
        const failure = error as Error | undefined;
        if (failure?.message) {
          failure.message = `During '${action}', parcel threw an error: ${failure.message}`;
        }
        const handle = this.props['handleError'] as ((error: unknown) => void) | undefined;
        if (handle) {
          handle(error);
        } else {
          setTimeout(() => {
            throw error;
          });
        }
        throw error;
      });
  }

  private getParcelProps(): Props {
    const props: Props = { ...this.props, domElement: this.el };
    for (const name of [
      'mountParcel',
      'config',
      'wrapWith',
      'wrapStyle',
      'appendTo',
      'handleError',
      'parcelDidMount',
    ]) {
      Reflect.deleteProperty(props, name);
    }
    return props;
  }

  override componentDidMount(): void {
    this.unmounted = false;
    this.addThingToDo('mount', () => {
      const mountParcel = (this.props['mountParcel'] ?? this.mountParcel) as
        ((config: unknown, props: Props) => ParcelHandle) | null | undefined;
      if (!mountParcel) throw new Error(noMountParcel);
      let domElement: HTMLElement;
      if (this.el) {
        domElement = this.el;
      } else {
        const wrapWith = this.props['wrapWith'] as string;
        domElement = document.createElement(wrapWith);
        this.createdDomElement = domElement;
        const style = this.props['wrapStyle'] as Record<string, string>;
        for (const key of Object.keys(style)) {
          (domElement.style as unknown as Record<string, string>)[key] = style[key] ?? '';
        }
        (this.props['appendTo'] as HTMLElement).appendChild(domElement);
      }
      this.parcel = mountParcel(this.props['config'], { domElement, ...this.getParcelProps() });
      void this.parcel.mountPromise.then(this.props['parcelDidMount'] as () => void);
      return this.parcel.mountPromise;
    });
  }

  override componentDidUpdate(): void {
    this.addThingToDo('update', () => {
      if (this.parcel?.update) return this.parcel.update(this.getParcelProps());
      return undefined;
    });
  }

  override componentWillUnmount(): void {
    this.addThingToDo('unmount', () => {
      if (this.parcel && this.parcel.getStatus() === 'MOUNTED') return this.parcel.unmount();
      return undefined;
    });
    this.createdDomElement?.parentNode?.removeChild(this.createdDomElement);
    this.unmounted = true;
  }

  override render(): ReactNode {
    const consumer = createElement(SingleSpaContext.Consumer, null, ((context: unknown) => {
      this.mountParcel = context
        ? (context as { mountParcel: Parcel['mountParcel'] }).mountParcel
        : null;
      return null;
    }) as unknown as ReactNode);
    if (this.props['appendTo']) return consumer;
    return createElement(
      this.props['wrapWith'] as string,
      {
        ref: this.handleRef,
        style: this.props['wrapStyle'],
        className: this.props['wrapClassName'],
      },
      consumer,
    );
  }
}
