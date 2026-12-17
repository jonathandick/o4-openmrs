// How the shell lays a site's translation overrides over a module's texts. Plain functions.

export type Texts = Record<string, string>;
export type Overrides = Record<string, Texts>;

/**
 * Lays each layer over `target`, in order, changing and returning `target`: a later layer wins.
 * Layers are flat (a text for each key), as translation files and overrides are.
 */
export function mergeInto(target: Texts, ...layers: Texts[]): Texts {
  for (const layer of layers) Object.assign(target, layer);
  return target;
}

/**
 * A namespace is "<module>", or "<module>___<slot>___<extension>" for one extension in one slot
 * (which may have texts of its own in a config file).
 */
export function splitNamespace(namespace: string): {
  module: string;
  slot: string | undefined;
  extension: string | undefined;
} {
  const [module = namespace, slot, extension] = namespace.split('___');
  return { module, slot, extension };
}

/** The texts of one language with every override that has that language laid over them. */
export function withOverrides(
  texts: Texts,
  overrides: readonly Overrides[],
  language: string,
): Texts {
  return mergeInto(
    texts,
    ...overrides.flatMap((layer) => {
      const own = layer[language];
      return own === undefined ? [] : [own];
    }),
  );
}
