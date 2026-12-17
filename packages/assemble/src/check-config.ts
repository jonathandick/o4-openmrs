// `o4-assemble check-config`: checks an O3 site config file with O3's own validation.
//
// O3 checks a config file only in the browser: each module declares its settings with
// `defineConfigSchema` when it starts, and the framework's config system (esm-config 11.0.0)
// then compares the provided config with that schema and writes each problem to the browser
// console ("Unknown config key ...", "Invalid configuration value ... for ..."). There is no
// command-line validator. So this command does what the browser does:
//
//   1. builds the site with the config file as its config URL, plus two framework functions
//      exposed for the check (see entry.ts),
//   2. serves that build locally, with no backend (every API call answers 503),
//   3. opens it in headless Chromium and starts every module the way the shell does when a
//      module is first needed (its startupApp, then registerModuleLoad), which makes the
//      config system validate that module's part of the config,
//   4. collects the config system's messages, names the module of each, and fails on any.
//
// Limits, all from how O3 itself validates:
//   - Settings of extensions (defineExtensionConfigSchema) are validated only when the
//     extension is shown on a page. A bad key under "extensionSlots.<slot>.configure.<ext>"
//     may pass.
//   - A module whose startupApp needs the backend to define its schema cannot be checked
//     without one; that is reported as a failure, not passed.
//   - A top-level key that names no module of the site is ignored by O3 without a message.
//     This command reports it, so it is stricter than O3 there.
import { readFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { chromium } from 'playwright';
import { build, readSite, workDir } from './build.ts';
import { configProbeGlobal } from './entry.ts';
import { createServer, listen, spaPath } from './serve.ts';
import { slugify } from './site.ts';

export interface CheckConfigOptions {
  siteDir: string;
  configFile: string;
  log?: (line: string) => void;
}

/** The name the config file is served under, next to the built site. */
const servedName = 'o4-check-config.json';

/** A config system message, with the key path it is about. */
export interface ConfigMessage {
  keyPath: string;
  message: string;
}

/**
 * The key path a config system console message is about, or undefined when the message is not
 * one of the config system's validation messages (esm-config 11.0.0, module-config.ts).
 */
export function configMessage(text: string): ConfigMessage | undefined {
  const patterns = [
    /^Unknown config key '([^']+)' provided/,
    /^Invalid configuration (?:value [\s\S]*? )?for ([^\s:]+): /,
    /^Extension slot config '([^']+)/,
  ];
  for (const pattern of patterns) {
    const found = pattern.exec(text);
    if (found?.[1] !== undefined)
      return { keyPath: found[1], message: text.split('\n')[0] ?? text };
  }
  return undefined;
}

/** The config namespace (module) a key path starts with: the longest one that matches. */
export function namespaceOf(keyPath: string, namespaces: string[]): string | undefined {
  return namespaces
    .filter((name) => keyPath === name || keyPath.startsWith(`${name}.`))
    .sort((a, b) => b.length - a.length)[0];
}

/** Turns the collected messages into the lines to print, one per bad key. */
export function describeConfigProblems(
  messages: ConfigMessage[],
  namespaces: string[],
  topLevelKeys: string[],
): string[] {
  const lines = new Set<string>();
  for (const { keyPath, message } of messages) {
    const namespace = namespaceOf(keyPath, namespaces);
    const key = namespace === undefined ? keyPath : keyPath.slice(namespace.length + 1);
    lines.add(`${namespace ?? '(no module)'}: "${key === '' ? keyPath : key}": ${message}`);
  }
  for (const key of topLevelKeys) {
    if (!namespaces.includes(key)) {
      lines.add(
        `${key}: "${key}" is not a module or settings namespace of this site. O3 ignores it without a message.`,
      );
    }
  }
  return [...lines];
}

function readConfig(file: string): { config?: Record<string, unknown>; problem?: string } {
  let text: string;
  try {
    text = readFileSync(file, 'utf8');
  } catch (error) {
    return {
      problem: `cannot read ${file}: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    return {
      problem: `${file} is not valid JSON: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return { problem: `${file} must hold a JSON object, with one key per module` };
  }
  return { config: parsed as Record<string, unknown> };
}

interface PageResult {
  namespaces: string[];
  failedStarts: string[];
}

export async function checkConfig(options: CheckConfigOptions): Promise<boolean> {
  const log =
    options.log ??
    ((line: string) => {
      console.log(line);
    });
  const fail = (lines: string[]): false => {
    console.error(`\no4-assemble: the config check FAILED for ${options.configFile}:`);
    for (const line of lines) console.error(`  - ${line}`);
    return false;
  };

  const { config, problem } = readConfig(options.configFile);
  if (config === undefined) return fail([problem ?? 'the config file could not be read']);

  // 1. Build. Into the tool's own working folder, never over the site's dist.
  const site = readSite(options.siteDir);
  const outDir = path.join(workDir(site), 'check-config', 'dist');
  log('o4-assemble: building the site for the config check');
  const built = await build({
    siteDir: options.siteDir,
    outDir,
    configUrls: [`${spaPath}${servedName}`],
    configProbe: true,
    log: () => undefined,
  });
  if (!built.ok || built.report === undefined) {
    return fail(['the site did not build:', ...built.problems]);
  }
  const modules = Object.keys(built.report.modules);

  // 2. Serve it, with the config file and no backend.
  const server = createServer({
    dir: outDir,
    port: 0,
    backend: new URL('http://127.0.0.1:9'),
    noBackend: true,
    extra: new Map([
      [servedName, { type: 'application/json', body: Buffer.from(JSON.stringify(config)) }],
    ]),
  });
  const port = await listen(server, 0).then(() => (server.address() as AddressInfo).port);

  // 3. Start every module in Chromium and collect what the config system reports.
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  let result: PageResult;
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    page.on('console', (message) => {
      if (message.type() === 'error') consoleErrors.push(message.text());
    });
    page.on('pageerror', (error) => pageErrors.push(error.message));
    await page.goto(`http://127.0.0.1:${String(port)}${spaPath}`);
    log(`o4-assemble: starting ${String(modules.length)} modules in headless Chromium`);
    // The shell has loaded the config file once the config system lists it as provided.
    await page.waitForFunction(
      ({ probe, source }) => {
        const found = (window as unknown as Record<string, unknown>)[probe] as
          | { configInternalStore: { getState: () => { providedConfigs: { source: string }[] } } }
          | undefined;
        return (
          found?.configInternalStore.getState().providedConfigs.some((c) => c.source === source) ===
          true
        );
      },
      { probe: configProbeGlobal, source: `${spaPath}${servedName}` },
      { timeout: 120_000 },
    );
    result = await page.evaluate(
      async ({ probe, list }) => {
        interface Probe {
          configInternalStore: { getState: () => { schemas: Record<string, unknown> } };
          registerModuleLoad: (name: string) => void;
        }
        interface Container {
          get: (name: string) => Promise<() => Record<string, unknown>>;
        }
        const globals = window as unknown as Record<string, unknown>;
        const found = globals[probe] as Probe;
        const failedStarts: string[] = [];
        for (const { name, slug } of list) {
          try {
            const factory = await (globals[slug] as Container).get('./start');
            const exports = factory();
            const startup = exports['startupApp'];
            // What the shell does when a module is first needed (esm-routes, initializeApp).
            if (typeof startup === 'function') await (startup as () => unknown)();
            found.registerModuleLoad(name);
          } catch (error) {
            failedStarts.push(`${name}: ${error instanceof Error ? error.message : String(error)}`);
          }
        }
        return {
          namespaces: Object.keys(found.configInternalStore.getState().schemas),
          failedStarts,
        };
      },
      { probe: configProbeGlobal, list: modules.map((name) => ({ name, slug: slugify(name) })) },
    );
  } finally {
    await browser.close();
    server.close();
    server.closeAllConnections();
  }

  // 4. Report.
  const messages = consoleErrors.flatMap((text) => configMessage(text) ?? []);
  const loadFailures = consoleErrors.filter(
    (text) =>
      text.startsWith('Loading the config from') ||
      text.startsWith('Failed to recompute the configuration'),
  );
  const lines = [
    ...describeConfigProblems(messages, result.namespaces, Object.keys(config)),
    ...loadFailures,
    ...result.failedStarts.map(
      (text) => `could not start ${text}, so its settings were not checked`,
    ),
  ];
  for (const name of modules) {
    if (!result.namespaces.includes(name))
      lines.push(`${name}: its settings were not registered, so not checked`);
  }
  if (lines.length > 0) return fail(lines);
  if (pageErrors.length > 0)
    log(
      `o4-assemble: ${String(pageErrors.length)} page error(s) unrelated to config (no backend in this check)`,
    );
  log(
    `o4-assemble: ${options.configFile} is valid for the ${String(modules.length)} modules of the site`,
  );
  return true;
}
