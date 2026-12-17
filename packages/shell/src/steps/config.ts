// B5, B6 and B15: the site's config files, and the one setting of the shell itself.
import {
  defineConfigSchema,
  featureFlagsStore,
  getConfigStore,
  interpolateUrl,
  provide,
  registerModuleLoad,
  Type,
} from '@openmrs/esm-framework/src/internal';
import { enableFlags } from '../logic/flags.ts';
import type { StartContext } from '../start.ts';

/** The name the shell's own setting is registered under, as O3's shell has it. */
export const shellModuleName = '@openmrs/esm-app-shell';

/**
 * B5: starts fetching every config file at once. The addresses may hold the placeholders for the
 * backend's and the app's address. A file that cannot be fetched or read is reported in the
 * console and counts as empty: the app still starts.
 */
export function fetchConfigs(context: StartContext): void {
  context.configs = Promise.all(
    context.settings.configUrls.map((configUrl) => {
      const address = interpolateUrl(configUrl);
      return fetch(address)
        .then((response) => response.json() as Promise<Record<string, unknown>>)
        .then((value) => ({ name: configUrl, value }))
        .catch((error: unknown) => {
          console.error(`Loading the config from "${configUrl}" failed.`, error);
          return { name: configUrl, value: {} };
        });
    }),
  );
}

/**
 * B6: hands the files to the config system, in the listed order, once every module is
 * registered. The system merges them: a later file wins over an earlier one.
 */
export async function provideConfigs(context: StartContext): Promise<void> {
  const loaded = await (context.configs ?? Promise.resolve([]));
  for (const config of loaded) provide(config.value, config.name);
}

/** B15: "Enabled feature flags", the shell's own setting, and switching those flags on. */
export function setUpShellSettings(): void {
  defineConfigSchema(shellModuleName, {
    'Enabled feature flags': {
      _description: 'The feature flags that will be enabled',
      _type: Type.Array,
      _default: [],
      _elements: { _type: Type.String },
    },
  });
  registerModuleLoad(shellModuleName);
  getConfigStore(shellModuleName).subscribe(({ config }) => {
    const listed = config?.['Enabled feature flags'];
    const wanted = Array.isArray(listed) ? (listed as string[]) : [];
    if (wanted.length === 0) return;
    const result = enableFlags(featureFlagsStore.getState().flags, wanted);
    for (const name of result.missing) {
      console.error(`Feature flag "${name}" does not exist. Please define the flag first.`);
    }
    featureFlagsStore.setState({ flags: result.flags });
  });
}
