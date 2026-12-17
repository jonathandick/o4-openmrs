// The small part of Rspack's API this tool uses, typed here.
//
// Rspack itself is not a dependency of this package: the tool drives the Rspack that the SITE
// installs (the exact version O3's app shell pins), loaded from the site's node_modules at run
// time. So its types are not available to the repo's type check, and these few declarations
// stand in for them. They describe Rspack 1.7.9; anything they get wrong shows up as a failed
// build, not as a silent difference.

/** A loader rule. Only the keys this tool reads or writes are named. */
export interface RuleSetRule {
  test?: unknown;
  exclude?: unknown;
  include?: unknown;
  rules?: RuleSetRule[];
  oneOf?: RuleSetRule[];
  resolve?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface Plugin {
  apply: (compiler: Compiler) => void;
  /** Rspack's built-in plugins keep their constructor arguments here. */
  _args?: unknown[];
  /** Set by Module Federation's plugin: what it was given. */
  _options?: unknown;
}

export interface RspackConfig {
  context?: string;
  entry: unknown;
  output: { path: string; [key: string]: unknown };
  module: { rules: RuleSetRule[]; parser?: Record<string, unknown>; [key: string]: unknown };
  optimization: Record<string, unknown>;
  resolve: {
    alias?: Record<string, unknown>;
    extensions?: string[];
    modules?: string[];
    [key: string]: unknown;
  };
  plugins: (Plugin | false | null | undefined)[];
  [key: string]: unknown;
}

/** What `stats.toJson()` returns, for the options this tool asks for. */
export interface StatsReason {
  moduleIdentifier?: string | null;
  userRequest?: string | null;
  type?: string | null;
}

export interface StatsModule {
  identifier: string;
  name?: string;
  moduleType?: string;
  chunks?: (string | number)[];
  reasons?: StatsReason[];
  modules?: StatsModule[];
}

export interface StatsChunkOrigin {
  moduleIdentifier?: string;
  request?: string;
}

export interface StatsChunk {
  id?: string | number | null;
  files?: string[];
  auxiliaryFiles?: string[];
  origins?: StatsChunkOrigin[];
  initial?: boolean;
  entry?: boolean;
  modules?: StatsModule[];
}

export interface StatsAsset {
  name: string;
  size: number;
  chunks?: (string | number | null)[];
  auxiliaryChunks?: (string | number | null)[];
  related?: { name: string; type?: string }[] | Record<string, unknown>;
  info?: Record<string, unknown>;
}

export interface StatsError {
  message: string;
  moduleIdentifier?: string;
  moduleName?: string;
  details?: string;
}

export interface StatsJson {
  assets?: StatsAsset[];
  chunks?: StatsChunk[];
  modules?: StatsModule[];
  errors?: StatsError[];
  warnings?: StatsError[];
}

export interface Stats {
  hasErrors: () => boolean;
  toJson: (options: Record<string, unknown>) => StatsJson;
}

export interface ResolveData {
  request: string;
  context: string;
  contextInfo: { issuer: string };
  /** Filled in once the request is resolved (the afterResolve hook). */
  createData?: { resource?: string; userRequest?: string };
}

export interface Hook<Args extends unknown[], Result> {
  tap: (name: string, callback: (...args: Args) => Result) => void;
}

export interface NormalModuleFactory {
  hooks: {
    beforeResolve: Hook<[ResolveData], false | undefined>;
    afterResolve: Hook<[ResolveData], false | undefined>;
  };
}

export interface Compiler {
  hooks: { normalModuleFactory: Hook<[NormalModuleFactory], void> };
  run: (callback: (error: Error | null, stats?: Stats) => void) => void;
  close: (callback: (error?: Error | null) => void) => void;
}

export type PluginClass = new (...args: never[]) => Plugin;

export interface RspackApi {
  rspack: (config: RspackConfig) => Compiler;
  CopyRspackPlugin: PluginClass;
  DefinePlugin: PluginClass;
  /** The seam (seam.ts): takes one file from another place. */
  NormalModuleReplacementPlugin: PluginClass;
  /** Used by O4's own configuration (o4-config.ts). */
  CssExtractRspackPlugin: PluginClass & { loader: string };
  SwcJsMinimizerRspackPlugin: PluginClass;
  LightningCssMinimizerRspackPlugin: PluginClass;
  rspackVersion?: string;
  version?: string;
}
