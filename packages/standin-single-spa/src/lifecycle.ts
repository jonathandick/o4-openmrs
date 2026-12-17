// Starting, updating and stopping one page or piece: what real single-spa does to a part's own
// functions and in which order. The order of the promises is the point: a caller can see it.
import { describe, handleError, transformError } from './errors.ts';
import { getProps } from './parcels.ts';
import type { LifecycleFn, LifecycleInput, Part, Props, Step } from './part.ts';

export interface Loaded {
  bootstrap?: LifecycleInput;
  mount: LifecycleInput;
  unmount: LifecycleInput;
  update?: LifecycleInput;
}

/** Rejects with whatever it is given, as real single-spa does, even when that is not an Error. */
export function rejectWith(reason: unknown): Promise<never> {
  return Promise.reject(asError(reason));
}

/** Only a way of saying to the type checker that a reason is passed on unchanged. */
export function asError(reason: unknown): Error {
  return reason as Error;
}

export function smellsLikeAPromise(value: unknown): value is Promise<unknown> {
  const thing = value as { then?: unknown; catch?: unknown } | null | undefined;
  return typeof thing?.then === 'function' && typeof thing.catch === 'function';
}

export function validLifecycleFn(value: unknown): value is LifecycleInput {
  const isFn = (item: unknown): item is LifecycleFn => typeof item === 'function';
  return Boolean(value) && (isFn(value) || (Array.isArray(value) && value.every(isFn)));
}

/** One function that runs each of the list in turn, each only when the one before has finished. */
export function flatten(
  input: LifecycleInput | undefined,
  kind: Part['kind'],
  name: string,
  lifecycle: string,
): Step {
  let functions: readonly LifecycleFn[] = Array.isArray(input) ? input : input ? [input] : [];
  if (functions.length === 0) functions = [() => Promise.resolve()];
  const list = functions;
  return (props) =>
    list.reduce<Promise<unknown>>(
      (previous, fn, index) =>
        previous.then(() => {
          const result = fn(props);
          return smellsLikeAPromise(result)
            ? result
            : rejectWith(
                describe(
                  15,
                  [kind, name, lifecycle, String(index)],
                  `Within ${kind} ${name}, the lifecycle function ${lifecycle} at array index ${String(index)} did not return a promise`,
                ),
              );
        }),
      Promise.resolve(),
    );
}

/** Runs one of a part's steps and gives back how it ended. */
function run(
  part: Part,
  lifecycle: 'bootstrap' | 'mount' | 'unmount' | 'update',
): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const step = part[lifecycle];
    if (step === undefined) throw new Error(`${part.name} has no ${lifecycle}`);
    step(getProps(part))
      .then((value) => {
        resolve(value);
      })
      .catch((reason: unknown) => {
        reject(asError(reason));
      });
  });
}

export function toBootstrapPromise<T extends Part>(part: T, hardFail?: boolean): Promise<T> {
  return Promise.resolve().then(() => {
    if (part.status !== 'NOT_BOOTSTRAPPED') return part;
    part.status = 'BOOTSTRAPPING';
    if (!part.bootstrap) {
      // A part with no bootstrap of its own is ready at once.
      return Promise.resolve().then(() => {
        part.status = 'NOT_MOUNTED';
        return part;
      });
    }
    return run(part, 'bootstrap')
      .then(() => {
        part.status = 'NOT_MOUNTED';
        return part;
      })
      .catch((error: unknown) => {
        if (hardFail === true) throw transformError(error, part, 'SKIP_BECAUSE_BROKEN');
        handleError(error, part, 'SKIP_BECAUSE_BROKEN');
        return part;
      });
  });
}

export function toUnmountPromise<T extends Part>(part: T, hardFail?: boolean): Promise<T> {
  return Promise.resolve().then(() => {
    if (part.status !== 'MOUNTED') return part;
    part.status = 'UNMOUNTING';
    const unmountChildren = Object.values(part.parcels).map((parcel) => parcel.unmountThisParcel());

    const unmountPart = (): Promise<void> =>
      run(part, 'unmount').then(
        () => {
          part.status = 'NOT_MOUNTED';
        },
        (error: unknown) => {
          if (hardFail === true) throw transformError(error, part, 'SKIP_BECAUSE_BROKEN');
          handleError(error, part, 'SKIP_BECAUSE_BROKEN');
        },
      );

    return Promise.all(unmountChildren)
      .then(unmountPart, (parcelError: unknown) =>
        // The part is stopped even when one of its pieces would not stop.
        unmountPart().then(() => {
          const parentError = new Error((parcelError as Error).message);
          if (hardFail === true) throw transformError(parentError, part, 'SKIP_BECAUSE_BROKEN');
          handleError(parentError, part, 'SKIP_BECAUSE_BROKEN');
        }),
      )
      .then(() => part);
  });
}

export function toMountPromise<T extends Part>(part: T, hardFail?: boolean): Promise<T> {
  return Promise.resolve().then(() => {
    if (part.status !== 'NOT_MOUNTED') return part;
    part.status = 'MOUNTING';
    return run(part, 'mount')
      .then(() => {
        part.status = 'MOUNTED';
        return part;
      })
      .catch((error: unknown) => {
        // A part that failed to start is stopped before it is marked broken. It is first put back
        // to MOUNTED, since only a mounted part is stopped.
        part.status = 'MOUNTED';
        const markBroken = (): T => {
          if (hardFail !== true) {
            handleError(error, part, 'SKIP_BECAUSE_BROKEN');
            return part;
          }
          throw transformError(error, part, 'SKIP_BECAUSE_BROKEN');
        };
        return toUnmountPromise(part, true).then(markBroken, markBroken);
      });
  });
}

export function toUpdatePromise<T extends Part>(part: T): Promise<T> {
  return Promise.resolve().then(() => {
    if (part.status !== 'MOUNTED') {
      throw new Error(
        describe(32, [part.name], `Cannot update parcel '${part.name}' because it is not mounted`),
      );
    }
    part.status = 'UPDATING';
    return run(part, 'update')
      .then(() => {
        part.status = 'MOUNTED';
        return part;
      })
      .catch((error: unknown) => {
        throw transformError(error, part, 'SKIP_BECAUSE_BROKEN');
      });
  });
}

/** The page's own loading function and what it must give back. */
export interface Loadable extends Part {
  kind: 'application';
  loadApp: (props: Props) => unknown;
  loadErrorTime: number | null;
  loadPromise?: Promise<unknown>;
}

export function toLoadPromise(app: Loadable): Promise<unknown> {
  return Promise.resolve().then(() => {
    if (app.loadPromise) return app.loadPromise;
    if (app.status !== 'NOT_LOADED' && app.status !== 'LOAD_ERROR') return app;

    app.status = 'LOADING_SOURCE_CODE';
    let isUserError = false;
    return (app.loadPromise = Promise.resolve()
      .then(() => {
        const loading = app.loadApp(getProps(app));
        if (!smellsLikeAPromise(loading)) {
          // The name of the page is put in front of this message by handleError.
          isUserError = true;
          throw new Error(
            describe(
              33,
              [app.name],
              `single-spa loading function did not return a promise. Check the second argument to registerApplication('${app.name}', loadingFunction, activityFunction)`,
            ),
          );
        }
        return loading.then((value) => {
          app.loadErrorTime = null;
          const options = value as Partial<Loaded> | undefined;
          let problem: string | undefined;
          if (typeof options !== 'object') problem = 'does not export anything';
          if (
            Object.prototype.hasOwnProperty.call(options, 'bootstrap') &&
            !validLifecycleFn(options?.bootstrap)
          ) {
            problem = 'does not export a valid bootstrap function or array of functions';
          }
          if (!validLifecycleFn(options?.mount)) {
            problem = 'does not export a mount function or array of functions';
          }
          if (!validLifecycleFn(options?.unmount)) {
            problem = 'does not export a unmount function or array of functions';
          }
          if (problem !== undefined) {
            console.error(
              describe(
                36,
                ['application', app.name],
                `The loading function for single-spa application '${app.name}' resolved with the following, which does not have bootstrap, mount, and unmount functions`,
              ),
              value,
            );
            handleError(problem, app, 'SKIP_BECAUSE_BROKEN');
            return app;
          }
          const loaded = options as Loaded;
          app.status = 'NOT_BOOTSTRAPPED';
          app.bootstrap = flatten(loaded.bootstrap, 'application', app.name, 'bootstrap');
          app.mount = flatten(loaded.mount, 'application', app.name, 'mount');
          app.unmount = flatten(loaded.unmount, 'application', app.name, 'unmount');
          delete app.loadPromise;
          return app;
        });
      })
      .catch((error: unknown) => {
        delete app.loadPromise;
        let newStatus: 'SKIP_BECAUSE_BROKEN' | 'LOAD_ERROR';
        if (isUserError) {
          newStatus = 'SKIP_BECAUSE_BROKEN';
        } else {
          newStatus = 'LOAD_ERROR';
          app.loadErrorTime = Date.now();
        }
        handleError(error, app, newStatus);
        return app;
      }));
  });
}
