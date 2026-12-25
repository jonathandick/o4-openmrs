// A piece of the top bar that draws nothing and hands the check O3's own way to open a workspace:
// the framework's `launchWorkspace2`, as any O3 module calls it. Used by
// scripts/module-check/in-o3.mjs, and by nothing else.
/* global window */
import { useEffect } from 'react';
import { getSyncLifecycle, launchWorkspace2 } from '@openmrs/esm-framework';

function Opener() {
  useEffect(() => {
    window.o4CheckOpenWorkspace = (name) => launchWorkspace2(name);
  }, []);
  return null;
}

export const opener = getSyncLifecycle(Opener, {
  featureName: 'o4-check-opener',
  moduleName: '@o4-check/opener',
});
