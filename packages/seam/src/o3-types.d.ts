// The seam: the few things of O3's framework the door's own files use, declared here as the shell
// declares its own (O3's packages are installed in a site, not in this repo).
declare module '@openmrs/esm-framework/src/internal' {
  import type { ComponentType } from 'react';
  export interface ComponentDecoratorOptions {
    moduleName: string;
    featureName: string;
    [key: string]: unknown;
  }
  export function openmrsComponentDecorator<T>(
    options: ComponentDecoratorOptions,
  ): (component: ComponentType<T>) => ComponentType<T>;
}
declare module '@openmrs/esm-extensions' {
  export function getExtensionNameFromId(extensionId: string): string;
  export function getExtensionRegistration(
    extensionId: string,
  ):
    { meta: unknown; moduleName: string; load: () => Promise<Record<string, unknown>> } | undefined;
  export function registerExtensionRendering(rendering: {
    renderingId: string;
    extensionName: string;
    extensionModuleName: string;
    extensionId: string;
    slotName: string;
    slotModuleName: string;
  }): void;
  export function unregisterExtensionRendering(renderingId: string): void;
}
