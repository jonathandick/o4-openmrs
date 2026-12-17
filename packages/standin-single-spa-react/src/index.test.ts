import * as React from 'react';
import * as ReactDOMClient from 'react-dom/client';
import { describe, expect, it } from 'vitest';
import singleSpaReact, { SingleSpaContext } from './index.ts';

const rootComponent = (): null => null;

describe('the helper that makes a page or piece from a React component', () => {
  it('makes the prepare, start and stop functions, and an update function', () => {
    const made = singleSpaReact({ React, ReactDOMClient, rootComponent });
    expect(Object.keys(made).sort()).toEqual(['bootstrap', 'mount', 'unmount', 'update']);
  });

  it('makes no update function when it is told pieces cannot be updated', () => {
    const made = singleSpaReact({ React, ReactDOMClient, rootComponent, parcelCanUpdate: false });
    expect('update' in made).toBe(false);
  });

  it('refuses a call that cannot work, and says what is missing', () => {
    expect(() => singleSpaReact(undefined)).toThrow(/configuration object/);
    expect(() => singleSpaReact({ ReactDOMClient, rootComponent })).toThrow(/opts\.React/);
    expect(() => singleSpaReact({ React, rootComponent })).toThrow(/opts\.ReactDOM/);
    expect(() => singleSpaReact({ React, ReactDOMClient })).toThrow(/opts\.rootComponent/);
    expect(() =>
      singleSpaReact({ React, ReactDOMClient, rootComponent, errorBoundary: 3 }),
    ).toThrow(/errorBoundary/);
  });

  it('loads its component when it is prepared, if it was given a way to load it', async () => {
    let loaded = 0;
    const made = singleSpaReact({
      React,
      ReactDOMClient,
      loadRootComponent: () => {
        loaded += 1;
        return Promise.resolve(rootComponent);
      },
    });
    await made.bootstrap({ name: 'late' });
    expect(loaded).toBe(1);
  });

  it('has the context that hands each part its props', () => {
    expect(SingleSpaContext?.Provider).toBeDefined();
  });
});
