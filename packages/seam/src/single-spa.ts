// The seam (specs/o4-seam.md): O4's slim answer to the name `single-spa`. With O4's page switch owning the pages and
// O4's own file starting the pieces (render.tsx), O3's unedited framework still uses one thing
// by this name: "go to an address". The rest are names only, because O3's files import them.

function notUsed(name: string): never {
  throw new Error(`${name} is not used: O4's page switch owns the pages (specs/o4-seam.md)`);
}
export const registerApplication = (): never => notUsed('registerApplication');
export const start = (): never => notUsed('start');
export const pathToActiveWhen = (): never => notUsed('pathToActiveWhen');
export const mountRootParcel = (): never => notUsed('mountRootParcel');

/** "Go to": an address of this app is pushed, which O4's page switch hears; any other is loaded. */
export function navigateToUrl(target: string): void {
  const to = new URL(target, window.location.href);
  if (to.origin !== window.location.origin) {
    window.location.href = to.href;
  } else if (to.href !== window.location.href) {
    // Tells O4's page switch this move is O3's "go to", not a router's own: if it is refused, no
    // module's router has moved its view, so none needs telling the address went back.
    const mark = globalThis as unknown as Record<symbol, boolean | undefined>;
    const key = Symbol.for('o4.goTo');
    mark[key] = true;
    try {
      window.history.pushState(null, '', to.href);
    } finally {
      mark[key] = false;
    }
  }
}
