// The seam (specs/o4-seam.md): O4's slim answer to the name `single-spa-react`. O3's unedited framework asks for
// three things by this name: the default helper (called once, by O3's styleguide, for its
// "close this workspace?" prompt), `SingleSpaContext` (O3's workspaces read a piece's props
// from it), and `single-spa-react/parcel` (parcel.ts).
//
// The helper gives back the React component itself (`o4.Component`), which O4 draws (render.tsx
// for a piece, the shell's page switch for a page). single-spa's four functions are there as
// names only: in a trial build nothing calls them, and one that did would stop with a message.
import { createContext, type ComponentType } from 'react';

type Props = Record<string, unknown>;

export interface O4Piece {
  o4: { Component: ComponentType<Props> };
  bootstrap: () => never;
  mount: () => never;
  unmount: () => never;
}

export const SingleSpaContext = createContext<unknown>(undefined);

function notUsed(name: string): never {
  throw new Error(`${name} is not used: O4 draws the component itself (trial of the seam)`);
}

export function pieceOf(Component: ComponentType<Props>): O4Piece {
  return {
    o4: { Component },
    bootstrap: () => notUsed('bootstrap'),
    mount: () => notUsed('mount'),
    unmount: () => notUsed('unmount'),
  };
}

export default function singleSpaReact(options: { rootComponent?: ComponentType<Props> }): O4Piece {
  if (options.rootComponent === undefined) {
    throw new Error("O4's answer to single-spa-react needs a rootComponent");
  }
  return pieceOf(options.rootComponent);
}
