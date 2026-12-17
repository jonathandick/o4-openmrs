// O4's stand-in for the package `single-spa`: the five functions O3's shell and framework call,
// and nothing else. Contract: specs/no-single-spa-stage-1.md.
import { setPublicFunctions } from './parcels.ts';
import { mountRootParcel } from './parcels.ts';
import { navigateToUrl, pathToActiveWhen, registerApplication, start } from './routing.ts';

export { mountRootParcel, navigateToUrl, pathToActiveWhen, registerApplication, start };

setPublicFunctions({
  mountRootParcel,
  navigateToUrl,
  pathToActiveWhen,
  registerApplication,
  start,
});
