// Which feature flags to switch on: the ones a config file lists, and the ones an optional backend
// module's presence calls for. Plain functions, with nothing of the page or the framework in them.
import type { OpenmrsAppRoutes } from '@openmrs/esm-framework/src/internal';
import satisfies from 'semver/functions/satisfies.js';

/**
 * The flags a config file asks for that exist, switched on, and the names of those that do not.
 * Pure: the caller writes the result back and reports the missing ones.
 */
export function enableFlags<T extends Record<string, unknown>>(
  flags: Record<string, T>,
  wanted: Iterable<string>,
): { flags: Record<string, T>; missing: string[] } {
  const next = { ...flags };
  const missing: string[] = [];
  for (const name of new Set(wanted)) {
    const existing = next[name];
    if (existing === undefined) missing.push(name);
    else next[name] = { ...existing, enabled: true };
  }
  return { flags: next, missing };
}

export interface OptionalFlag {
  version: string;
  feature: { flagName: string; label: string; description: string };
}

/**
 * The optional backend modules the module list declares, each with the flag it switches on. A
 * descriptor that is only a version, or whose flag lacks a name, label or description, is not one.
 */
export function optionalBackendFlags(
  modules: readonly (readonly [string, unknown])[],
  warn: (message: string) => void = console.warn,
): Map<string, OptionalFlag> {
  const found = new Map<string, OptionalFlag>();
  for (const [moduleName, routes] of modules) {
    const dependencies = (routes as OpenmrsAppRoutes | undefined)?.optionalBackendDependencies;
    if (!dependencies) continue;
    for (const [uuid, descriptor] of Object.entries(dependencies)) {
      if (typeof descriptor === 'string') continue;
      const feature = descriptor.feature;
      if (
        typeof feature === 'object' &&
        feature.flagName.length > 0 &&
        feature.label.length > 0 &&
        feature.description.length > 0
      ) {
        found.set(uuid, { version: descriptor.version, feature });
      } else {
        warn(
          `${moduleName} declares an optional backend module with an incomplete flag: it needs a flagName, a label and a description`,
        );
      }
    }
  }
  return found;
}

/** Which of the declared flags the installed backend modules call for. */
export function flagsToEnable(
  declared: Map<string, OptionalFlag>,
  installed: readonly { uuid: string; version: string }[],
): OptionalFlag['feature'][] {
  const wanted: OptionalFlag['feature'][] = [];
  for (const backend of installed) {
    const flag = declared.get(backend.uuid);
    if (flag && satisfies(backend.version, flag.version, { includePrerelease: true })) {
      wanted.push(flag.feature);
    }
  }
  return wanted;
}
