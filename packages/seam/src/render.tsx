// The seam (specs/o4-seam.md): O4's version of one file of O3's framework, `@openmrs/esm-extensions/dist/render.js`.
// With `--seam` the build takes this file in its place. No O3 file is edited.
//
// It is the one place where O3 starts a piece on the page: an extension in a slot, a pop-up
// dialog, a workspace. O3 does it by handing the piece's four functions to single-spa
// (`mountRootParcel`). O4 draws the piece's React component in the place given, with plain
// React, and gives O3's callers back a small handle (stop, update, "is it on screen").
//
// Each piece is still its own React root, as in O3: a piece may draw its own router, and may
// rely on not seeing the page's React context.
import React, { useLayoutEffect, type ComponentType, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import {
  getExtensionNameFromId,
  getExtensionRegistration,
  registerExtensionRendering,
  unregisterExtensionRendering,
} from '@openmrs/esm-extensions';
import { SingleSpaContext } from './single-spa-react.tsx';

type Props = Record<string, unknown>;
type Step = (props: Props) => unknown;

/** What a module's start file exports for a piece, once loaded (see piece.ts). */
interface Config {
  name?: string;
  o4?: { Component: ComponentType<Props> };
  bootstrap?: Step | Step[];
  mount?: Step | Step[];
  update?: Step | Step[];
  unmount?: Step | Step[];
}
type ConfigInput = Config | (() => Promise<Config>);

/** What O3's callers hold for a piece they started. */
export interface Piece {
  mount: () => Promise<null>;
  unmount: () => Promise<null>;
  update: (props: Props) => Promise<null>;
  getStatus: () => string;
  loadPromise: Promise<null>;
  bootstrapPromise: Promise<null>;
  mountPromise: Promise<null>;
  unmountPromise: Promise<null>;
}

function Ready({ done, children }: { done: () => void; children: ReactNode }) {
  useLayoutEffect(done, [done]);
  return children;
}

/** For a piece that was not made with the framework's helpers: its own functions, in order. */
async function run(steps: Step | Step[] | undefined, props: Props): Promise<void> {
  for (const step of steps === undefined ? [] : [steps].flat()) await step(props);
}

let count = 0;

/** Starts one piece in the place its props name (`domElement`). */
function start(input: ConfigInput, customProps: Props): Piece {
  const place = customProps['domElement'];
  let name = `piece-${String(count++)}`;
  let status = 'LOADING_SOURCE_CODE';
  let config: Config = {};
  let custom = customProps;
  let root: Root | undefined;
  const props = (): Props => ({ ...custom, domElement: place, name, mountParcel: start });
  const draw = (done: () => void): ReactNode => {
    const Component = config.o4?.Component;
    if (Component === undefined) return null;
    const all = props();
    return (
      <SingleSpaContext.Provider value={all}>
        <Ready done={done}>
          <Component {...all} />
        </Ready>
      </SingleSpaContext.Provider>
    );
  };

  const loadPromise = Promise.resolve()
    .then(() => (typeof input === 'function' ? input() : input))
    .then((loaded) => {
      config = loaded;
      name = loaded.name ?? name;
      status = 'NOT_MOUNTED';
      return null;
    });
  const mountPromise = loadPromise
    .then(
      () =>
        new Promise<null>((resolve, reject) => {
          if (!(place instanceof HTMLElement)) {
            throw new Error(`The piece ${name} was started without a place on the page`);
          }
          status = 'MOUNTING';
          const mounted = (): void => {
            status = 'MOUNTED';
            resolve(null);
          };
          if (config.o4 === undefined) {
            run(config.bootstrap, props())
              .then(() => run(config.mount, props()))
              .then(mounted, reject);
          } else {
            root = createRoot(place);
            root.render(draw(mounted));
          }
        }),
    )
    .catch((error: unknown) => {
      status = 'SKIP_BECAUSE_BROKEN';
      throw error;
    });

  let stopped: (value: null) => void = () => undefined;
  const unmountPromise = new Promise<null>((resolve) => {
    stopped = resolve;
  });
  const stop = async (): Promise<null> => {
    if (status !== 'MOUNTED') return null;
    status = 'UNMOUNTING';
    // After the current work of React is done: a piece may be stopped from inside another draw.
    await Promise.resolve();
    if (root === undefined) await run(config.unmount, props());
    else root.unmount();
    root = undefined;
    status = 'NOT_MOUNTED';
    stopped(null);
    return null;
  };

  return {
    mount: () => mountPromise,
    // A piece still starting is stopped as soon as it has started.
    unmount: () => mountPromise.then(stop, () => null),
    update: (next) =>
      mountPromise.then(
        () =>
          new Promise<null>((resolve, reject) => {
            if (status !== 'MOUNTED') {
              resolve(null);
              return;
            }
            custom = next;
            const updated = (): void => {
              resolve(null);
            };
            if (root === undefined) run(config.update, props()).then(updated, reject);
            else root.render(draw(updated));
          }),
      ),
    getStatus: () => status,
    loadPromise,
    bootstrapPromise: loadPromise,
    mountPromise,
    unmountPromise,
  };
}

/** O3's name: start a piece, for callers that can wait (pop-up dialogs). */
export function renderParcel(config: ConfigInput, customProps: Props): Promise<Piece> {
  return Promise.resolve(start(config, { ...customProps }));
}

/** O3's name: the function that starts a piece, for callers that cannot wait (workspaces). */
export function createParcelMounter(): (config: ConfigInput, customProps: Props) => Piece {
  return start;
}

/**
 * O3's name: start an extension in a slot. The bookkeeping for settings is O3's; only the moment
 * the piece is told to it differs (after its module is loaded, see below).
 */
export async function renderExtension(
  domElement: HTMLElement | null,
  extensionSlotName: string,
  extensionSlotModuleName: string,
  extensionId: string,
  renderFunction: (config: Config) => ConfigInput = (config) => config,
  additionalProps: Props = {},
): Promise<Piece | null> {
  const extensionName = getExtensionNameFromId(extensionId);
  const registration = getExtensionRegistration(extensionId);
  if (domElement === null) {
    console.warn(
      `Tried to render ${extensionId} into ${extensionSlotName} but no DOM element was available.`,
    );
    return null;
  }
  if (!registration) {
    throw Error(`Couldn't find extension '${extensionName}' to attach to '${extensionSlotName}'`);
  }
  const { meta, moduleName, load } = registration;
  const id = count++;
  const renderingId = `${extensionSlotName}/${extensionId}-${String(id)}`;
  domElement.dataset['extensionRenderingId'] = renderingId;
  const forget = (): void => {
    try {
      unregisterExtensionRendering(renderingId);
    } catch (error) {
      console.error(`Forgetting the extension '${extensionId}' failed`, error);
    }
  };
  // The piece's module is loaded first, and only then is the piece told to O3's settings
  // bookkeeping. Telling it makes O3 read the site's settings for the piece's module at once,
  // against whatever settings the module has declared by then; a module declares them when its
  // start file is loaded. In the other order (O3's own) every setting a site gives the module is
  // reported in the console as "Unknown config key ... Ignoring" until the file has arrived,
  // although the module declares it. Nothing reads the piece's settings before it is started,
  // which is after both.
  const config: Config = await load();
  try {
    registerExtensionRendering({
      renderingId,
      extensionName,
      extensionModuleName: moduleName,
      extensionId,
      slotName: extensionSlotName,
      slotModuleName: extensionSlotModuleName,
    });
  } catch (error) {
    forget();
    throw error;
  }
  const piece = start(
    renderFunction({
      ...config,
      name: `${extensionSlotName}/${extensionName}-${String(id)}`,
    }),
    {
      ...additionalProps,
      _meta: meta,
      _extensionContext: {
        extensionId,
        extensionSlotName,
        extensionSlotModuleName,
        extensionModuleName: moduleName,
        extensionMeta: meta,
      },
      domElement,
    },
  );
  piece.mountPromise.catch((error: unknown) => {
    console.error(
      `Extension '${extensionId}' in slot '${extensionSlotName}' failed to mount`,
      error,
    );
    forget();
  });
  void piece.unmountPromise.then(forget);
  return piece;
}
