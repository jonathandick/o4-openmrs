// Pieces ("parcels"): an extension, a pop-up dialog or a workspace, each started on its own
// part of the page, by whoever asks.
import { describe } from './errors.ts';
import {
  flatten,
  toBootstrapPromise,
  toMountPromise,
  toUnmountPromise,
  toUpdatePromise,
  validLifecycleFn,
  type Loaded,
} from './lifecycle.ts';
import type { LifecycleInput, ParcelPart, Part, Props } from './part.ts';

/** What the page system hands to every part as `singleSpa`: its own public functions. */
let publicFunctions: object = {};
export function setPublicFunctions(functions: object): void {
  publicFunctions = functions;
}

/** What a part is handed each time one of its steps is run. */
export function getProps(part: Part): Props {
  const name = part.name;
  let custom: unknown =
    typeof part.customProps === 'function'
      ? (part.customProps as (name: string, location: Location) => unknown)(name, window.location)
      : part.customProps;
  if (typeof custom !== 'object' || custom === null || Array.isArray(custom)) {
    custom = {};
    console.warn(
      describe(
        40,
        [],
        `single-spa: ${name}'s customProps function must return an object. Received {}`,
      ),
      name,
      custom,
    );
  }
  const result: Props = {
    ...(custom as Props),
    name,
    mountParcel: (config: unknown, props: Props) => mountParcel(part, config, props),
    singleSpa: publicFunctions,
  };
  if (part.kind === 'parcel') result['unmountSelf'] = (part as ParcelPart).unmountThisParcel;
  return result;
}

/** A piece is described by its steps, or by a function that gives back a promise of them. */
export type ParcelConfig = (Partial<Loaded> & { name?: unknown }) | (() => Promise<unknown>);

export interface ParcelHandle {
  mount: () => Promise<null>;
  unmount: () => Promise<null>;
  getStatus: () => string;
  loadPromise: Promise<null>;
  bootstrapPromise: Promise<null>;
  mountPromise: Promise<null>;
  unmountPromise: Promise<null>;
  update?: (customProps: Props) => Promise<null>;
}

let parcelCount = 0;
const rootParcels: Pick<Part, 'parcels' | 'name'> = { parcels: {}, name: '' };

const withoutValue = (promise: Promise<unknown>): Promise<null> => promise.then(() => null);

/** Starts a piece that belongs to no page. This is the public function. */
export function mountRootParcel(config: unknown, customProps: Props): ParcelHandle {
  return mountParcel(rootParcels, config, customProps);
}

function mountParcel(
  owner: Pick<Part, 'parcels' | 'name'>,
  config: unknown,
  customProps: Props,
): ParcelHandle {
  if (!config || (typeof config !== 'object' && typeof config !== 'function')) {
    throw new Error(
      describe(2, [], 'Cannot mount parcel without a config object or config loading function'),
    );
  }
  const given = (config as { name?: unknown }).name;
  if (given && typeof given !== 'string') {
    throw new Error(
      describe(
        3,
        [typeof given],
        `Parcel name must be a string, if provided. Was given ${typeof given}`,
      ),
    );
  }
  const id = parcelCount++;
  let name = (typeof given === 'string' && given) || `parcel-${String(id)}`;
  if (typeof customProps !== 'object') {
    throw new Error(
      describe(
        4,
        [name, typeof customProps],
        `Parcel ${name} has invalid customProps -- must be an object but was given ${typeof customProps}`,
      ),
    );
  }
  if (!customProps['domElement']) {
    throw new Error(
      describe(
        5,
        [name],
        `Parcel ${name} cannot be mounted without a domElement provided as a prop`,
      ),
    );
  }

  const passedLoadingFunction = typeof config === 'function';
  const loadConfig: () => Promise<unknown> = passedLoadingFunction
    ? (config as () => Promise<unknown>)
    : () => Promise.resolve(config);

  const parcel: ParcelPart = {
    kind: 'parcel',
    id,
    parcels: {},
    status: passedLoadingFunction ? 'LOADING_SOURCE_CODE' : 'NOT_BOOTSTRAPPED',
    customProps,
    name,
    unmountThisParcel() {
      return mountPromise
        .then(() => {
          if (parcel.status !== 'MOUNTED') {
            throw new Error(
              describe(
                6,
                [name, parcel.status],
                `Cannot unmount parcel '${name}' -- it is in a ${parcel.status} status`,
              ),
            );
          }
          return toUnmountPromise(parcel, true);
        })
        .then((value) => {
          // Pieces that belong to no page are kept in the list of root pieces.
          if (owner.name) Reflect.deleteProperty(owner.parcels, parcel.id);
          return value;
        })
        .then((value) => {
          resolveUnmount(value);
          return value;
        })
        .catch((error: unknown) => {
          parcel.status = 'SKIP_BECAUSE_BROKEN';
          rejectUnmount(error);
          throw error;
        });
    },
  };

  owner.parcels[id] = parcel;
  let loadPromise = loadConfig();
  if (typeof (loadPromise as Partial<Promise<unknown>> | undefined)?.then !== 'function') {
    throw new Error(
      describe(
        7,
        [],
        'When mounting a parcel, the config loading function must return a promise that resolves with the parcel config',
      ),
    );
  }

  loadPromise = loadPromise.then((loaded) => {
    const options = loaded as (Partial<Loaded> & { name?: string }) | undefined;
    if (!options) {
      throw new Error(
        describe(
          8,
          [],
          'When mounting a parcel, the config loading function returned a promise that did not resolve with a parcel config',
        ),
      );
    }
    name = options.name || `parcel-${String(id)}`;
    if (
      Object.prototype.hasOwnProperty.call(options, 'bootstrap') &&
      !validLifecycleFn(options.bootstrap)
    ) {
      throw new Error(describe(9, [name], `Parcel ${name} provided an invalid bootstrap function`));
    }
    if (!validLifecycleFn(options.mount)) {
      throw new Error(describe(10, [name], `Parcel ${name} must have a valid mount function`));
    }
    if (!validLifecycleFn(options.unmount)) {
      throw new Error(describe(11, [name], `Parcel ${name} must have a valid unmount function`));
    }
    if (options.update && !validLifecycleFn(options.update)) {
      throw new Error(describe(12, [name], `Parcel ${name} provided an invalid update function`));
    }
    const flat = (input: LifecycleInput | undefined, which: string) =>
      flatten(input, 'parcel', name, which);
    parcel.status = 'NOT_BOOTSTRAPPED';
    parcel.name = name;
    parcel.bootstrap = flat(options.bootstrap, 'bootstrap');
    parcel.mount = flat(options.mount, 'mount');
    parcel.unmount = flat(options.unmount, 'unmount');
    if (options.update) {
      parcel.update = flat(options.update, 'update');
      external.update = (newProps) => {
        parcel.customProps = newProps;
        return withoutValue(toUpdatePromise(parcel));
      };
    }
  });

  // The extra step puts the work on the event loop instead of doing it at once.
  const bootstrapPromise = loadPromise.then(() => toBootstrapPromise(parcel, true));
  const mountPromise = bootstrapPromise.then(() => toMountPromise(parcel, true));
  let resolveUnmount: (value: unknown) => void = () => undefined;
  let rejectUnmount: (reason: unknown) => void = () => undefined;
  const unmountPromise = new Promise((resolve, reject) => {
    resolveUnmount = resolve;
    rejectUnmount = reject;
  });
  const external: ParcelHandle = {
    mount() {
      return withoutValue(
        Promise.resolve().then(() => {
          if (parcel.status !== 'NOT_MOUNTED') {
            throw new Error(
              describe(
                13,
                [name, parcel.status],
                `Cannot mount parcel '${name}' -- it is in a ${parcel.status} status`,
              ),
            );
          }
          owner.parcels[id] = parcel;
          return toMountPromise(parcel);
        }),
      );
    },
    unmount() {
      return withoutValue(parcel.unmountThisParcel());
    },
    getStatus() {
      return parcel.status;
    },
    loadPromise: withoutValue(loadPromise),
    bootstrapPromise: withoutValue(bootstrapPromise),
    mountPromise: withoutValue(mountPromise),
    unmountPromise: withoutValue(unmountPromise),
  };
  return external;
}
