// A module's O3 version (specs/o4-modules.md, amendment 3; docs/design/modules-in-o3.md).
//
//   npm run module:for-o3 -- <folder> --out <folder> [--allow-mocked]
//
// From one O4 module's folder it makes one package file (.tgz) that O3's own `openmrs assemble`
// takes. The contract's rules are applied first, by the same functions the site build uses; a
// module that breaks one gets no package. Nothing is written in the module's folder.
//
// This file is NOT part of the O4 site's build: build.ts does not import it, and nothing it makes
// goes into an O4 site. What it makes is loaded at run time by an O3 site, because that is how O3
// loads every module: a script that the O3 app finds by its import map, asks for "./start", and
// hands the libraries the app shares. The line runs here: one build and nothing joined at run
// time in O4; a package joined at run time in O3, by O3.
//
// What is made, in a work folder outside the module:
//   - a start file, written here, that exports everything the module's own start file exports and,
//     for each page under `o4Routes`, one page as O3 knows pages: the module's component inside a
//     router of react-router, since O3 gives a page none;
//   - a routes.json as O3 reads it: the module's own without `o4Routes`, with those pages under
//     `pages` at the same addresses;
//   - the two compiled by the Rspack the full site installs (the version O3's tools pin) as a
//     Module Federation container named as O3 names it, with `@o4/backend` compiled in and the
//     libraries the module says the site supplies taken from the O3 app at run time;
//   - a package.json that names the framework version it was made for and no foundation package.
import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  backendCallProblems,
  backendPackage,
  contractOf,
  contractProblems,
  mockedOf,
  mockedProblems,
  mockFolder,
  moduleFiles,
  ruleProblems,
} from './o4-modules.ts';
import { declaredRoutes, withoutO4Routes } from './o4-routes.ts';
import type { Plugin, RspackApi, RspackConfig } from './rspack-types.ts';
import { readJson, readPackageJson, slugify, startFile } from './site.ts';

export interface ForO3Options {
  /** The module's folder. */
  moduleDir: string;
  /** Where the package file goes. Made if it is not there. */
  outDir: string;
  /** Rule 29: a mocked module gets an O3 version only when this is given. */
  allowMocked: boolean;
  /** The site whose installed tools and framework version are used: the full site. */
  siteDir: string;
}

export interface ForO3Result {
  ok: boolean;
  problems: string[];
  /** The package file, when one was made. */
  packageFile?: string;
}

/** The option that lets a mocked module through, as the command line spells it. */
export const allowMockedOption = '--allow-mocked';

/** What a mocked module's version number ends in (rule 29). */
export const mockedSuffix = '-mocked';

/** Rule 25: the `o4Only` a package.json holds. `undefined` when it holds none. */
export function o4OnlyOf(packageJson: unknown): unknown {
  return typeof packageJson === 'object' && packageJson !== null
    ? (packageJson as Record<string, unknown>)['o4Only']
    : undefined;
}

/** Rule 25: what is wrong with a module's `o4Only`, and why such a module gets no O3 version. */
export function o4OnlyProblems(moduleName: string, o4Only: unknown): string[] {
  if (o4Only === undefined) return [];
  if (typeof o4Only !== 'string' || o4Only.trim() === '') {
    return [
      `${moduleName}: package.json: o4Only must be one sentence that says why the module cannot work in O3`,
    ];
  }
  return [
    `${moduleName}: package.json: it declares o4Only, so it gets no O3 version. The module says: ${o4Only}`,
  ];
}

/** Rule 29: a mocked module is refused unless the command was given the option. */
export function mockedForO3Problems(
  moduleName: string,
  mocked: string | undefined,
  allowMocked: boolean,
): string[] {
  if (mocked === undefined || allowMocked) return [];
  return [
    `${moduleName}: package.json: it is mocked (${mocked}), and a mocked module gets an O3 version only when asked for. Give ${allowMockedOption} to make one; its version number will end in ${mockedSuffix}`,
  ];
}

/** The version number of the O3 version: the module's own, marked when the module is mocked. */
export function o3VersionNumber(version: string, mocked: boolean): string {
  if (!mocked) return version;
  // `1.0.0` becomes `1.0.0-mocked`, and `1.0.0-rc.1` becomes `1.0.0-rc.1-mocked`: both are valid
  // version numbers, which O3's own tool insists on. A build part (`+...`) stays at the end.
  const [plain = version, build] = version.split('+');
  const marked = `${plain}${mockedSuffix}`;
  return build === undefined ? marked : `${marked}+${build}`;
}

export interface O3Page {
  /** The name the generated start file exports the page under. */
  component: string;
  /** The page's address, as the module's `o4Routes` gives it. */
  route: string;
  online: true;
  offline: true;
}

/** The pages of the O3 version: one for each `o4Routes` entry, at the same address. */
export function o3Pages(routes: Record<string, unknown>, moduleName: string): O3Page[] {
  return declaredRoutes({ name: moduleName, routes }).map((route, index) => ({
    component: `o4PageInO3_${String(index)}`,
    route: route.path,
    online: true,
    offline: true,
  }));
}

/** The routes.json of the O3 version: what the module declares, in the form O3 reads. */
export function o3Routes(
  routes: Record<string, unknown>,
  moduleName: string,
): Record<string, unknown> {
  const rest = withoutO4Routes(routes);
  const own = Array.isArray(rest['pages']) ? (rest['pages'] as unknown[]) : [];
  return { ...rest, pages: [...own, ...o3Pages(routes, moduleName)] };
}

/**
 * The start file of the O3 version. It exports everything the module's start file exports (its
 * pieces, its `importTranslation`, and so its settings, which the module declares when the file is
 * loaded), and one page for each `o4Routes` entry: the module's component inside a router, at the
 * page's own address. O3 gives a page no router; O4's shell gives every page one.
 */
export function o3StartFile(
  moduleName: string,
  moduleStart: string,
  routes: Record<string, unknown>,
): string {
  const from = JSON.stringify(moduleStart);
  const declared = declaredRoutes({ name: moduleName, routes });
  const pages = o3Pages(routes, moduleName);
  const lines = [
    `// Made by O4's module:for-o3 for ${moduleName}. Not written by the module's author.`,
    `import React from 'react';`,
    `import { BrowserRouter, Route, Routes } from 'react-router-dom';`,
    `import { getSyncLifecycle } from '@openmrs/esm-framework';`,
    `import * as theModule from ${from};`,
    `export * from ${from};`,
    ``,
    `const moduleName = ${JSON.stringify(moduleName)};`,
    ``,
    `function pageInO3(address, exported) {`,
    `  return function O4PageInO3() {`,
    `    const Screen = theModule[exported];`,
    `    if (Screen === undefined) {`,
    `      throw new Error(moduleName + ': the start file exports no ' + exported + ', which o4Routes names');`,
    `    }`,
    `    return React.createElement(`,
    `      BrowserRouter,`,
    `      { basename: window.getOpenmrsSpaBase().replace(/\\/$/, '') },`,
    `      React.createElement(`,
    `        Routes,`,
    `        null,`,
    `        React.createElement(Route, { path: '/' + address, element: React.createElement(Screen) }),`,
    `      ),`,
    `    );`,
    `  };`,
    `}`,
    ``,
    ...pages.map((page, index) => {
      const route = declared[index];
      return `export const ${page.component} = getSyncLifecycle(pageInO3(${JSON.stringify(page.route)}, ${JSON.stringify(route?.component ?? '')}), { featureName: ${JSON.stringify(page.route)}, moduleName });`;
    }),
    ``,
  ];
  return lines.join('\n');
}

/** What the O3 app must supply: the module's own list without the foundation, and the router. */
export function o3Needs(
  peerDependencies: Record<string, string>,
  frameworkMajor: number,
): Record<string, string> {
  const needs: Record<string, string> = {};
  for (const [name, version] of Object.entries(peerDependencies)) {
    if (name.startsWith('@o4/')) continue;
    needs[name] = version;
  }
  needs['@openmrs/esm-framework'] = `${String(frameworkMajor)}.x`;
  needs['react'] ??= '18.x';
  needs['react-router-dom'] ??= '6.x';
  return Object.fromEntries(Object.entries(needs).sort(([a], [b]) => a.localeCompare(b)));
}

interface ContainerApi {
  container: { ModuleFederationPluginV1: new (options: Record<string, unknown>) => Plugin };
}

function compile(rspack: RspackApi, config: RspackConfig): Promise<string[]> {
  return new Promise((resolve, reject) => {
    const compiler = rspack.rspack(config);
    compiler.run((error, stats) => {
      compiler.close(() => {
        if (error !== null) reject(error);
        else if (stats === undefined) reject(new Error('Rspack returned no statistics'));
        else {
          const json = stats.toJson({ all: false, errors: true });
          resolve((json.errors ?? []).map((one) => one.message));
        }
      });
    });
  });
}

/** Applies the rules, and when none is broken makes the module's O3 version. */
export async function forO3(options: ForO3Options): Promise<ForO3Result> {
  const moduleDir = path.resolve(options.moduleDir);
  const outDir = path.resolve(options.outDir);
  const siteDir = path.resolve(options.siteDir);
  const pkg = readPackageJson(moduleDir);
  const raw = readJson(path.join(moduleDir, 'package.json'));

  // The contract's rules first (rule 26), by the functions the site build applies them with.
  const problems: string[] = [];
  const contract = contractOf(raw);
  problems.push(...contractProblems(pkg.name, contract));
  const mocked = mockedOf(raw);
  if (problems.length === 0) {
    const files = moduleFiles(moduleDir);
    const mockDir = path.join(moduleDir, ...mockFolder.split('/'));
    problems.push(
      ...backendCallProblems(pkg.name, files),
      ...ruleProblems(pkg.name, files),
      ...mockedProblems(
        pkg.name,
        mocked,
        existsSync(mockDir) && statSync(mockDir).isDirectory(),
        true,
      ),
      ...mockedForO3Problems(pkg.name, mocked, options.allowMocked),
      ...o4OnlyProblems(pkg.name, o4OnlyOf(raw)),
    );
  }
  const start = startFile(pkg);
  const routesFile = path.join(moduleDir, 'src', 'routes.json');
  if (start === undefined || !existsSync(path.join(moduleDir, start))) {
    problems.push(
      `${pkg.name}: package.json: it names no start file that is there ("main", with "browser")`,
    );
  }
  if (!existsSync(routesFile)) problems.push(`${pkg.name}: src/routes.json: it is not there`);
  if (problems.length > 0 || start === undefined) return { ok: false, problems };

  const siteModules = path.join(siteDir, 'node_modules');
  const require = createRequire(path.join(siteDir, 'package.json'));
  let rspack: RspackApi & ContainerApi;
  let frameworkMajor: number;
  try {
    rspack = require('@rspack/core') as RspackApi & ContainerApi;
    const framework = require('@openmrs/esm-framework/package.json') as { version: string };
    frameworkMajor = Number(framework.version.split('.')[0]);
  } catch {
    return {
      ok: false,
      problems: [
        `${siteDir}: its packages are not installed, and the O3 version is made with them. Run: npm run site-full:install`,
      ],
    };
  }

  const routes = readJson(routesFile) as Record<string, unknown>;
  const needs = o3Needs(pkg.peerDependencies, frameworkMajor);
  const work = mkdtempSync(path.join(tmpdir(), 'o4-module-for-o3-'));
  try {
    const top = path.join(work, 'package');
    const dist = path.join(top, 'dist');
    mkdirSync(dist, { recursive: true });
    const generated = path.join(work, 'o3-start.js');
    writeFileSync(generated, o3StartFile(pkg.name, path.join(moduleDir, start), routes));
    const script = `${slugify(pkg.name).replace(/^_+/, '')}.js`;

    const config: RspackConfig = {
      context: work,
      mode: 'production',
      target: 'web',
      devtool: false,
      entry: {},
      output: {
        path: dist,
        publicPath: 'auto',
        uniqueName: pkg.name,
        hashFunction: 'xxhash64',
        // A file that throws while it is loaded throws again when asked for again, and does not
        // leave a half-made module behind that draws nothing and says nothing.
        strictModuleErrorHandling: true,
      },
      module: {
        rules: [
          {
            test: /\.[cm]?[jt]sx?$/,
            loader: 'builtin:swc-loader',
            options: { jsc: { parser: { syntax: 'typescript', tsx: true } } },
          },
        ],
      },
      optimization: {},
      resolve: {
        extensions: ['.tsx', '.ts', '.jsx', '.js', '.json'],
        // Libraries are looked up in the full site's installed packages and nowhere else: not in
        // the folders above the module, wherever it lies.
        modules: [siteModules],
        // `@o4/backend` is compiled in (rule 28): an O3 site has no such package to give.
        alias: {
          [`${backendPackage}$`]: path.join(import.meta.dirname, '../../backend/src/index.ts'),
        },
      },
      plugins: [
        new rspack.container.ModuleFederationPluginV1({
          name: pkg.name,
          library: { type: 'var', name: slugify(pkg.name) },
          filename: script,
          exposes: { './start': generated },
          // What the module says the site supplies is taken from the O3 app when the module is
          // loaded, and no copy is compiled in.
          shared: Object.fromEntries(
            Object.entries(needs).map(([name, version]) => [
              name,
              { import: false, singleton: true, strictVersion: false, requiredVersion: version },
            ]),
          ),
        }),
      ],
    };
    const errors = await compile(rspack, config);
    if (errors.length > 0) {
      return { ok: false, problems: errors.map((message) => `${pkg.name}: ${message}`) };
    }

    writeFileSync(
      path.join(dist, 'routes.json'),
      `${JSON.stringify(o3Routes(routes, pkg.name), null, 2)}\n`,
    );
    const said = raw as Record<string, unknown>;
    const manifest = {
      name: pkg.name,
      version: o3VersionNumber(pkg.version, mocked !== undefined),
      description: `The O3 version of ${pkg.name}, made by O4's module:for-o3 for version ${String(frameworkMajor)} of O3's framework.${mocked === undefined ? '' : ` MOCKED: ${mocked}`}`,
      ...(typeof said['license'] === 'string' ? { license: said['license'] } : {}),
      browser: `dist/${script}`,
      files: ['dist'],
      peerDependencies: needs,
      o4: {
        contract,
        madeFor: { framework: needs['@openmrs/esm-framework'] },
        ...(mocked === undefined ? {} : { mocked }),
      },
    };
    writeFileSync(path.join(top, 'package.json'), `${JSON.stringify(manifest, null, 2)}\n`);

    mkdirSync(outDir, { recursive: true });
    const packed = spawnSync(
      'npm',
      ['pack', '--ignore-scripts', '--silent', '--pack-destination', outDir],
      { cwd: top, encoding: 'utf8' },
    );
    const packageFile = readdirSync(outDir).find((file) => file.endsWith('.tgz'));
    if (packed.status !== 0 || packageFile === undefined) {
      return { ok: false, problems: [`${pkg.name}: npm pack failed: ${packed.stderr}`] };
    }
    return { ok: true, problems: [], packageFile: path.join(outDir, packageFile) };
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}
