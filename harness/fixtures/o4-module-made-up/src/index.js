// The made-up module of specs/o4-modules.md. See "The slice's interface" in that spec.
//
// The module's start file. routes.json names what it adds to a site: one screen, under
// `o4Routes`, and one piece, under `extensions` as an O3 module declares it. Each names something
// exported here. The screen is an ordinary React component. The piece is handed to O3's
// framework the way an O3 module hands its own, through the framework's `getSyncLifecycle`.
//
// It has one setting, declared when this file is first loaded (an O4 package has no start
// function; specs/o4-routes.md). Its screen shows it. A site's settings file can change it: the
// checks of amendment 1 give it one from the module's test-backend/ folder.
import { defineConfigSchema, getSyncLifecycle, Type } from '@openmrs/esm-framework';
import { MadeUpHelpEntry } from './help-entry.js';
import { MadeUpScreen } from './screen.js';

export const moduleName = '@o4-fixtures/made-up-module';

/** The module's one setting. Synthetic: it means nothing. */
const configSchema = {
  madeUpSetting: {
    _type: Type.String,
    _default: 'the made-up setting as shipped',
    _description: 'A setting with no meaning, shown on the module screen.',
  },
};

defineConfigSchema(moduleName, configSchema);

// The framework asks each module for its translations by file name, for example "./en.json".
export function importTranslation(file) {
  if (file === './en.json') return import('../translations/en.json');
  return Promise.reject(new Error(`${moduleName} has no translation file ${file}`));
}

export const madeUpScreen = MadeUpScreen;
export const madeUpHelpEntry = getSyncLifecycle(MadeUpHelpEntry, {
  featureName: 'made-up-help-entry',
  moduleName,
});
