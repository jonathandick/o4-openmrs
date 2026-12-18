// Check fixture: a minimal O3 module. See harness/fixtures/README.md.
import { getAsyncLifecycle } from '@openmrs/esm-framework';

const moduleName = '@o4-fixtures/esm-removed-api-app';

const options = {
  featureName: 'o4-fixture-note',
  moduleName,
};

// The framework asks each module for its translations by file name, for example "./en.json".
export function importTranslation(file) {
  if (file === './en.json') {
    return import('../translations/en.json');
  }
  return Promise.reject(new Error(`${moduleName} has no translation file ${file}`));
}

export const fixtureNote = getAsyncLifecycle(() => import('./fixture-note.extension.js'), options);

export function startupApp() {
  // Nothing to set up: this module has no configuration.
}
