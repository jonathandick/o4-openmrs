// The Rspack configuration of a build that starts with O4's own shell.
//
// It is written here and does not run O3's app shell configuration, and it opens no file of
// `@openmrs/esm-app-shell`: not its source, not its build recipe (specs/o4-shell-stage-2.md,
// "Contract: what the build side provides"). It does the build jobs of section A of that spec:
//  - the page (o4-page.ts), the "install as app" file, the tab icon and two logo files (A1, A8);
//  - O3's shared stylesheet compiled into one file, and its fonts copied (A7);
//  - the version stamp, without a date (A9);
//  - the browsers the code is compiled for: OpenMRS's published list, and smaller files (A10).
// It leaves out the plumbing for sharing libraries between separately built modules (A11):
// there is one build, so each library is simply compiled in once.
//
// Each module's own loader rules, the strictness a one-build site needs and the naming of
// ids are added by `applyModuleRules` (config.ts), the same for this and for the comparison build.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { applyModuleRules, siteRequire, type Adjustment, type Composed } from './config.ts';
import { pageHtml } from './o4-page.ts';
import type { Plugin, RspackApi, RspackConfig } from './rspack-types.ts';
import { readPackageJson, type Site } from './site.ts';

/** Where the app is served from, and where the backend is (the same as O3's production build). */
export const publicPath = '/openmrs/spa';
export const apiUrl = '/openmrs';

/** The files O4 ships itself: the OpenMRS tab icon and logos (see assets/README.md). */
const assetsDir = path.resolve(import.meta.dirname, '..', 'assets');

/**
 * The libraries every module shares one copy of (specs/o4-shell-stage-2.md, scenario 3). They
 * are the ten O3's shell lists in its `dependencies.json`: written out here, because this build
 * does not read that file.
 */
export const sharedLibraries = [
  '@carbon/react',
  'i18next',
  'dayjs',
  'react',
  'react-dom',
  'react-router-dom',
  'react-i18next',
  '@openmrs/esm-framework/src/internal',
  'single-spa',
  'swr',
] as const;

export interface O4ConfigOptions {
  site: Site;
  rspack: RspackApi;
  outDir: string;
  genDir: string;
  entryFile: string;
  registry: Record<string, unknown>;
  /** Imports to be taken from another file: an exact name and the file (see standins.ts). */
  aliases: Record<string, string>;
  /** The seam: the file that answers the modules' import of @openmrs/esm-framework (seam.ts). */
  door?: string | undefined;
  /** The seam: O3 files taken from O4 instead (seam.ts). */
  replacements?: { file: RegExp; with: string }[] | undefined;
}

interface Compiled {
  css: string;
  fonts: string[];
}

/**
 * O3's shared stylesheet, compiled once to a plain file with no script involved. Sass leaves
 * the `@import`s of plain `.css` files as they are, so each is replaced by the file's contents;
 * the fonts the sheet names (`url(~package/file)`) are given a place in a `fonts` folder.
 */
function compileStyleguide(site: Site): Compiled {
  const require = siteRequire(site);
  const sass = require('sass-embedded') as {
    compile: (file: string, options: object) => { css: string };
  };
  const entry = require.resolve('@openmrs/esm-styleguide/styles');
  const output = sass.compile(entry, {
    style: 'compressed',
    quietDeps: true,
    loadPaths: [site.nodeModules],
  }).css;
  const inlined: string[] = [];
  const stripped = output.replace(
    /@import\s*["']([^"']+)["']\s*;?\n?/g,
    (whole, request: string) => {
      const file = path.resolve(site.nodeModules, request);
      if (!existsSync(file)) {
        console.warn(`o4-assemble: could not find the stylesheet ${request}`);
        return whole;
      }
      inlined.push(readFileSync(file, 'utf8'));
      return '';
    },
  );
  const fonts = new Set<string>();
  const css = (inlined.join('\n') + stripped).replace(
    /url\(["']?~([^"')]+)["']?\)/g,
    (whole, request: string) => {
      const file = path.resolve(site.nodeModules, request);
      if (!existsSync(file)) {
        console.warn(`o4-assemble: could not find the font ${request}`);
        return whole;
      }
      fonts.add(file);
      return `url("fonts/${path.basename(file)}")`;
    },
  );
  return { css, fonts: [...fonts].sort() };
}

export function composeO4Config(options: O4ConfigOptions): Composed {
  const { site, rspack, outDir, genDir } = options;
  const require = siteRequire(site);
  const adjustments: Adjustment[] = [];
  const adjust = (what: string, why: string): void => {
    adjustments.push({ what, why });
  };
  adjust(
    "O4's own build configuration, not the one of O3's app shell",
    "O4's shell starts the site; no file of the app shell is read (specs/o4-shell-stage-2.md)",
  );

  const browserTargets = require('browserslist-config-openmrs') as string[];
  const frameworkVersion = readPackageJson(
    path.dirname(require.resolve('@openmrs/esm-framework/package.json')),
  ).version;
  const HtmlPlugin = require('html-webpack-plugin') as new (options: object) => Plugin;
  const PwaManifest = require('webpack-pwa-manifest') as new (options: object) => Plugin;
  const title = site.pageTitle ?? 'OpenMRS';
  const locale = site.defaultLocale ?? 'en';

  // The stylesheet, written into this build's own folder and named by its contents.
  mkdirSync(genDir, { recursive: true });
  const styles = compileStyleguide(site);
  const cssFile = `openmrs.${createHash('sha256').update(styles.css).digest('hex').slice(0, 16)}.css`;
  writeFileSync(path.join(genDir, cssFile), styles.css);

  const cssLoader = require.resolve('css-loader');
  const extract = { loader: require.resolve(rspack.CssExtractRspackPlugin.loader) };
  const rules = [
    { test: /\.css$/, use: [extract, { loader: cssLoader }] },
    {
      test: /\.s[ac]ss$/,
      use: [
        extract,
        { loader: cssLoader },
        { loader: require.resolve('sass-loader'), options: { sassOptions: { quietDeps: true } } },
      ],
    },
    { test: /\.(woff2?|png)$/, type: 'asset/resource' },
    { test: /\.(svg|html)$/, type: 'asset/source' },
    {
      test: /\.(j|t)sx?$/,
      use: [{ loader: 'builtin:swc-loader', options: { env: { targets: browserTargets } } }],
    },
  ];

  const Copy = rspack.CopyRspackPlugin as unknown as new (options: unknown) => Plugin;
  const Define = rspack.DefinePlugin as unknown as new (values: unknown) => Plugin;
  const Extract = rspack.CssExtractRspackPlugin as unknown as new (options: unknown) => Plugin;
  const CssMinimizer = rspack.LightningCssMinimizerRspackPlugin as unknown as new (
    options: unknown,
  ) => Plugin;

  const config: RspackConfig = {
    context: site.dir,
    entry: options.entryFile,
    output: {
      path: outDir,
      filename: 'openmrs.[contenthash].js',
      chunkFilename: '[contenthash].js',
      publicPath: `${publicPath}/`,
      hashFunction: 'xxhash64',
      clean: true,
    },
    // The runtime Rspack writes itself (chunk loading and the like), as well as the code, is
    // compiled for OpenMRS's published browser list.
    target: ['web', `browserslist:${browserTargets.join(', ')}`],
    mode: 'production',
    devtool: 'hidden-nosources-source-map',
    module: { rules },
    optimization: {
      minimizer: [
        new rspack.SwcJsMinimizerRspackPlugin(),
        new CssMinimizer({ minimizerOptions: { targets: browserTargets } }),
      ],
      splitChunks: {
        maxAsyncRequests: Infinity,
        maxInitialRequests: 1,
        cacheGroups: { default: { minChunks: 1, reuseExistingChunk: true } },
      },
    },
    resolve: {
      mainFields: ['module', 'main'],
      extensions: ['.ts', '.tsx', '.js', '.jsx', '.css', '.scss'],
      fallback: { http: false, stream: false, https: false, zlib: false, url: false },
      alias: {
        // The seam: the exact name goes to O4's door; it must come before the line below.
        ...(options.door === undefined ? {} : { '@openmrs/esm-framework$': options.door }),
        '@openmrs/esm-framework': '@openmrs/esm-framework/src/internal',
        'lodash.debounce': 'lodash-es/debounce',
        'lodash.findlast': 'lodash-es/findLast',
        'lodash.isequal': 'lodash-es/isEqual',
        'lodash.omit': 'lodash-es/omit',
        'lodash.throttle': 'lodash-es/throttle',
        // Texts are read by language name, so the bundler needs the folder that holds them.
        '@openmrs/esm-translations/translations': path.join(
          path.dirname(require.resolve('@openmrs/esm-translations/package.json')),
          'translations',
        ),
        ...options.aliases,
      },
    },
    plugins: [
      new HtmlPlugin({
        inject: false,
        scriptLoading: 'blocking',
        publicPath,
        templateContent: ({
          htmlWebpackPlugin,
        }: {
          htmlWebpackPlugin: { tags: { headTags: unknown[]; bodyTags: unknown[] } };
        }) =>
          pageHtml({
            title,
            locale,
            publicPath,
            cssFile,
            routes: options.registry,
            headTags: htmlWebpackPlugin.tags.headTags.map(String).join(''),
            bodyTags: htmlWebpackPlugin.tags.bodyTags.map(String).join(''),
          }),
      }),
      new PwaManifest({
        name: title,
        short_name: title,
        publicPath,
        description:
          'Open source Health IT by and for the entire planet, starting with the developing world.',
        background_color: '#ffffff',
        theme_color: '#005d5d',
        icons: [
          { src: path.join(assetsDir, 'logo-512.png'), sizes: [96, 128, 144, 192, 256, 384, 512] },
        ],
      }),
      new Copy({
        patterns: [
          { from: site.favicon ?? path.join(assetsDir, 'favicon.ico'), to: 'favicon.ico' },
          { from: path.join(assetsDir, 'logo-512.png') },
          { from: path.join(assetsDir, 'logo.svg') },
          { from: path.join(genDir, cssFile), to: cssFile, info: { minimized: true } },
          ...styles.fonts.map((font) => ({ from: font, to: 'fonts' })),
        ],
      }),
      new Extract({ filename: '[contenthash].css', ignoreOrder: true }),
      new Define({
        // O4's version stamp has no date, so the same inputs give the same files on any day.
        'process.env.BUILD_VERSION': JSON.stringify(`${frameworkVersion}-o4`),
        'process.env.FRAMEWORK_VERSION': JSON.stringify(frameworkVersion),
        'process.env.NODE_ENV': JSON.stringify('production'),
        // O3's module loader hands each module the scope of shared libraries the bundler's
        // sharing plumbing keeps. This build has no such plumbing (nothing is shared in the
        // browser), and the modules it loads ignore the scope: an empty one is given.
        __webpack_share_scopes__: '({ default: {} })',
      }),
    ],
  };

  const Replace = rspack.NormalModuleReplacementPlugin as unknown as new (
    file: RegExp,
    replacement: string,
  ) => Plugin;
  for (const replacement of options.replacements ?? []) {
    config.plugins.push(new Replace(replacement.file, replacement.with));
  }

  applyModuleRules(site, config, genDir, adjust, 'o4-shell');
  return { config, adjustments };
}
