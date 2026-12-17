import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mountRootParcel } from './index.ts';
import type { ParcelHandle } from './parcels.ts';

type Step = (props: Record<string, unknown>) => Promise<unknown>;

/** A piece that writes down each call made on it. */
function piece(
  calls: string[],
  failAt?: 'bootstrap' | 'mount' | 'update' | 'unmount',
): Record<string, Step> {
  const step =
    (word: string): Step =>
    (props) => {
      calls.push(`${word} ${String(props['value'])}`);
      return failAt === word ? Promise.reject(new Error(`${word} failed`)) : Promise.resolve();
    };
  return {
    bootstrap: step('bootstrap'),
    mount: step('mount'),
    update: step('update'),
    unmount: step('unmount'),
  };
}

/** A failed piece leaves the promises nobody asked about failed, as real single-spa does. */
function watch(parcel: ParcelHandle): ParcelHandle {
  for (const promise of [
    parcel.loadPromise,
    parcel.bootstrapPromise,
    parcel.mountPromise,
    parcel.unmountPromise,
  ]) {
    promise.catch(() => undefined);
  }
  return parcel;
}

const settled = (promise: Promise<unknown>): Promise<string> =>
  promise.then(
    () => 'done',
    (error: unknown) => (error as Error).message,
  );

describe('a piece started with mountRootParcel', () => {
  beforeEach(() => {
    vi.stubGlobal('window', { location: { href: 'http://example.test/' } });
    // A failure that is reported later, outside everything, must not fail the test run.
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('is prepared, started, updated and stopped in that order, with the latest values', async () => {
    const calls: string[] = [];
    const parcel = mountRootParcel(piece(calls), { domElement: {}, value: 1 });
    await parcel.mountPromise;
    expect(parcel.getStatus()).toBe('MOUNTED');
    await parcel.update?.({ domElement: {}, value: 2 });
    await parcel.unmount();
    expect(parcel.getStatus()).toBe('NOT_MOUNTED');
    expect(calls).toEqual(['bootstrap 1', 'mount 1', 'update 2', 'unmount 2']);
  });

  it('is handed its name, a way to start pieces of its own, and the five public functions', async () => {
    let handed: Record<string, unknown> = {};
    const parcel = mountRootParcel(
      {
        name: 'my-piece',
        mount: (props: Record<string, unknown>) => {
          handed = props;
          return Promise.resolve();
        },
        unmount: () => Promise.resolve(),
      },
      { domElement: {}, extra: true },
    );
    await parcel.mountPromise;
    expect(Object.keys(handed).sort()).toEqual(
      ['domElement', 'extra', 'mountParcel', 'name', 'singleSpa', 'unmountSelf'].sort(),
    );
    expect(handed['name']).toBe('my-piece');
    expect(Object.keys(handed['singleSpa'] as object).sort()).toEqual([
      'mountRootParcel',
      'navigateToUrl',
      'pathToActiveWhen',
      'registerApplication',
      'start',
    ]);
  });

  it('is stopped, and marked broken, when it fails to start', async () => {
    const calls: string[] = [];
    const parcel = watch(mountRootParcel(piece(calls, 'mount'), { domElement: {}, value: 1 }));
    // The message names the status the piece had once it had been stopped.
    expect(await settled(parcel.mountPromise)).toMatch(
      /^parcel 'parcel-\d+' died in status NOT_MOUNTED: mount failed$/,
    );
    expect(parcel.getStatus()).toBe('SKIP_BECAUSE_BROKEN');
    expect(calls).toEqual(['bootstrap 1', 'mount 1', 'unmount 1']);
  });

  it('is marked broken when it fails to prepare, and is then never started', async () => {
    const calls: string[] = [];
    const parcel = watch(mountRootParcel(piece(calls, 'bootstrap'), { domElement: {}, value: 1 }));
    await settled(parcel.mountPromise);
    expect(parcel.getStatus()).toBe('SKIP_BECAUSE_BROKEN');
    expect(calls).toEqual(['bootstrap 1']);
  });

  it('refuses to start without a place on the page, and without a config', () => {
    expect(() => mountRootParcel(piece([]), {})).toThrow(/domElement/);
    expect(() => mountRootParcel(undefined, { domElement: {} })).toThrow(/config/);
  });

  it('refuses an update once it has stopped', async () => {
    const parcel = mountRootParcel(piece([]), { domElement: {}, value: 1 });
    await parcel.mountPromise;
    await parcel.unmount();
    expect(
      await settled(parcel.update?.({ domElement: {}, value: 2 }) ?? Promise.resolve()),
    ).toMatch(/Cannot update parcel/);
  });
});
