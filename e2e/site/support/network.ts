// Everything the browser asks for, recorded with the bytes it got back, and the rules for
// scenario 3 ("nothing joined in the browser") and scenario 9 ("modules load only when
// needed") of specs/site-build-first-experiment.md.
//
// The rules look at what came back, not at file names: an import map is recognised by its
// content wherever it is fetched from and whatever it is called, and a file only counts as
// part of the build if the same bytes are in the built folder on disk.
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import type { BrowserContext, Page } from '@playwright/test';
import type { Target } from './env.js';
import { readReport } from './report.js';

export interface Seen {
  /** The flow step during which the request was made. */
  step: string;
  method: string;
  url: string;
  resourceType: string;
  status: number | null;
  body: Buffer | null;
}

/** Carbon's loading placeholders and spinners, and anything that says it is busy. */
const loadingSelector =
  '.cds--skeleton, .cds--skeleton__text, .cds--loading, .cds--inline-loading, [aria-busy="true"]';

export class NetworkLog {
  readonly seen: Seen[] = [];
  step = 'start';
  private pending = 0;
  private lastActivity = Date.now();

  /** Records every request any page of this browser context makes from now on. */
  static async attach(context: BrowserContext): Promise<NetworkLog> {
    const log = new NetworkLog();
    await context.route('**/*', async (route) => {
      const request = route.request();
      const entry: Seen = {
        step: log.step,
        method: request.method(),
        url: request.url(),
        resourceType: request.resourceType(),
        status: null,
        body: null,
      };
      log.seen.push(entry);
      log.pending += 1;
      try {
        const response = await route.fetch();
        entry.status = response.status();
        entry.body = await response.body();
        await route.fulfill({ response, body: entry.body });
      } catch {
        // The page went away or the server refused: pass the failure on to the page.
        await route.abort().catch(() => undefined);
      } finally {
        log.pending -= 1;
        log.lastActivity = Date.now();
      }
    });
    context.on('page', (page) => {
      page.on('websocket', (socket) => {
        log.seen.push({
          step: log.step,
          method: 'GET',
          url: socket.url().replace(/^ws/, 'http'),
          resourceType: 'websocket',
          status: null,
          body: null,
        });
      });
    });
    return log;
  }

  /**
   * Waits until the page has stopped loading: no request in flight for a moment, fonts
   * loaded, and none of Carbon's loading placeholders on screen.
   */
  async settle(page: Page, quietMs = 750, timeoutMs = 30_000): Promise<void> {
    const deadline = Date.now() + timeoutMs;
    for (;;) {
      const quiet = this.pending === 0 && Date.now() - this.lastActivity >= quietMs;
      if (quiet) {
        const busy = await page.evaluate(async (selector) => {
          await document.fonts.ready;
          return [...document.querySelectorAll(selector)].some(
            (element) => element.getClientRects().length > 0,
          );
        }, loadingSelector);
        if (!busy && this.pending === 0) return;
      }
      if (Date.now() > deadline) {
        throw new Error(`The page did not settle within ${String(timeoutMs / 1000)} s`);
      }
      await page.waitForTimeout(100);
    }
  }
}

function parseJson(body: Buffer | null): unknown {
  if (body === null || body.length === 0 || body.length > 20_000_000) return undefined;
  const first = body.subarray(0, 64).toString('utf8').trimStart()[0];
  if (first !== '{') return undefined;
  try {
    return JSON.parse(body.toString('utf8')) as unknown;
  } catch {
    return undefined;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** An import map: `{ "imports": { "<module name>": "<url>", ... } }`. */
export function importMapEntries(json: unknown): Record<string, string> | undefined {
  if (!isRecord(json) || !isRecord(json['imports'])) return undefined;
  const entries: Record<string, string> = {};
  for (const [name, url] of Object.entries(json['imports'])) {
    if (typeof url === 'string') entries[name] = url;
  }
  return entries;
}

const routeKeys = ['pages', 'extensions', 'modals', 'workspaces', 'workspaces2', 'workspaceGroups'];

function isModuleRoutes(json: unknown): boolean {
  return isRecord(json) && routeKeys.some((key) => Array.isArray(json[key]));
}

/**
 * A routes registry (each module's pages and extensions, keyed by module name, with or
 * without O3 11's outer "routes" key), or a single module's routes file.
 */
export function isRoutesData(json: unknown): boolean {
  if (!isRecord(json)) return false;
  if (isModuleRoutes(json)) return true;
  const table = isRecord(json['routes']) ? json['routes'] : json;
  return Object.values(table).some(isModuleRoutes);
}

export type ViolationKind =
  | 'import-map'
  | 'routes-registry'
  | 'inline-import-map-used'
  | 'outside-the-build'
  | 'not-the-built-file';

export interface Violation {
  kind: ViolationKind;
  url: string;
  detail: string;
}

export interface Analysis {
  violations: Violation[];
  /** Built files the browser fetched: path relative to the built folder -> step first seen. */
  buildFiles: Map<string, string>;
  apiCalls: number;
}

const apiPrefix = '/openmrs/ws/';

/** An inline `<script type="systemjs-importmap">` (or "importmap") found in the page. */
export async function inlineImportMaps(page: Page): Promise<Record<string, string>[]> {
  const texts = await page.evaluate(() =>
    [...document.querySelectorAll('script[type="systemjs-importmap"], script[type="importmap"]')]
      .filter((script) => !script.hasAttribute('src'))
      .map((script) => script.textContent),
  );
  const maps: Record<string, string>[] = [];
  for (const text of texts) {
    try {
      const entries = importMapEntries(JSON.parse(text) as unknown);
      if (entries !== undefined) maps.push(entries);
    } catch {
      // not JSON: not an import map
    }
  }
  return maps;
}

/**
 * Sorts every recorded request into: a file of the one build, a page of the app, a backend
 * API call, or a violation of scenario 3.
 */
export function analyse(
  seen: Seen[],
  target: Target,
  pageUrl: string,
  inlineMaps: Record<string, string>[],
): Analysis {
  const base = new URL(target.baseUrl);
  const indexHtml = readFileSync(path.join(target.dist, 'index.html'));
  const violations: Violation[] = [];
  const buildFiles = new Map<string, string>();
  let apiCalls = 0;

  for (const request of seen) {
    const url = new URL(request.url);
    const fail = (kind: ViolationKind, detail: string): void => {
      violations.push({ kind, url: request.url, detail: `${detail} (step: ${request.step})` });
    };

    // Recognised by content, so a renamed or relocated import map is still an import map.
    const json = parseJson(request.body);
    if (importMapEntries(json) !== undefined) {
      fail('import-map', 'the browser fetched an import map');
    } else if (isRoutesData(json) && !url.pathname.startsWith(apiPrefix)) {
      fail('routes-registry', 'the browser fetched a routes registry');
    }

    if (url.origin !== base.origin) {
      fail('outside-the-build', 'a request to another server');
    } else if (url.pathname.startsWith(apiPrefix)) {
      apiCalls += 1;
    } else if (!url.pathname.startsWith(base.pathname)) {
      fail('outside-the-build', 'neither under /openmrs/spa/ nor a backend API call');
    } else if (request.resourceType === 'document') {
      if (request.body === null || !request.body.equals(indexHtml)) {
        fail('not-the-built-file', "the page served is not the build's index.html");
      }
    } else {
      const relative = decodeURIComponent(url.pathname.slice(base.pathname.length));
      const file = path.resolve(target.dist, relative);
      const inside = file.startsWith(target.dist + path.sep);
      if (!inside || !existsSync(file) || !statSync(file).isFile()) {
        fail('outside-the-build', `"${relative}" is not a file in ${target.dist}`);
      } else if (request.body === null || !request.body.equals(readFileSync(file))) {
        fail('not-the-built-file', `"${relative}" was served with different content`);
      } else if (!buildFiles.has(relative)) {
        buildFiles.set(relative, request.step);
      }
    }
  }

  // An import map written into the page is not a request. Using it to fetch a module is
  // still joining in the browser. (O3 can be built this way with one option.)
  const requested = new Set(seen.map((request) => request.url.split(/[?#]/)[0]));
  for (const map of inlineMaps) {
    for (const [name, value] of Object.entries(map)) {
      // O3 reads relative entries against the app's base address.
      const candidates = [target.baseUrl, pageUrl].map(
        (from) => new URL(value, from).href.split(/[?#]/)[0],
      );
      const fetched = candidates.find((url) => url !== undefined && requested.has(url));
      if (fetched !== undefined) {
        violations.push({
          kind: 'inline-import-map-used',
          url: fetched,
          detail: `the page holds an import map and the browser fetched ${name} from it`,
        });
      }
    }
  }

  return { violations, buildFiles, apiCalls };
}

export function describeViolations(violations: Violation[]): string {
  return violations.map((v) => `  [${v.kind}] ${v.url}\n      ${v.detail}`).join('\n');
}

/** The module a built file belongs to: a name, null for shared, undefined if unknown. */
export type OwnerOf = (file: string) => string | null | undefined;

/**
 * Which module each built file belongs to. For an O4 build this is the build report. For a
 * standard O3 build (SITE_KIND=o3) there is no report: each module sits in its own folder,
 * named in O3's import map, and everything else is the shared app shell.
 */
export function fileOwners(target: Target): OwnerOf {
  if (target.kind === 'o4') {
    const owners = new Map<string, string | null>();
    for (const file of readReport(target.dist).files) owners.set(file.path, file.module);
    return (file) => owners.get(file);
  }
  const map = importMapEntries(
    JSON.parse(readFileSync(path.join(target.dist, 'importmap.json'), 'utf8')) as unknown,
  );
  const folders = new Map<string, string>();
  for (const [name, url] of Object.entries(map ?? {})) {
    const folder = url.replace(/^\.\//, '').split('/')[0];
    if (folder !== undefined) folders.set(folder, name);
  }
  return (file) => folders.get(file.split('/')[0] ?? '') ?? null;
}
