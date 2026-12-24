// "In O3" (specs/o4-modules.md, amendment 3): "in the pinned standard O3 frontend, with the
// module's O3 version added, against the Docker backend."
//
// The standard O3 frontend is OpenMRS's own image, at the digest docker-compose.yml pins (read from
// that file, so there is one pin). OpenMRS's gateway image is NOT used: it does not start where
// the computer has no IPv6, as a cloud session has none ("socket() [::]:80 failed", 24 Dec 2026).
// A few lines here stand in its place and do what its settings say: /openmrs/spa/ goes to the
// frontend, every other /openmrs address to the backend, on one address, so the login cookie works.
//
// The module is added as an O3 distribution adds one: its package file goes through O3's own
// `openmrs assemble`, and the entries that tool writes are joined to the frontend's import map and
// routes registry. A site's settings file is one more address in SPA_CONFIG_URLS.
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { expect, type Page } from '@playwright/test';
import { parse } from 'yaml';
import { restGet } from '../../fixtures/openmrs-rest.js';
import {
  assembleWithO3,
  newOutFolder,
  place,
  readImportMap,
  readRoutesRegistry,
  saidByRun,
} from './amendment-3.js';
import { madeUp, repoRoot } from './env.js';
import { expectEntryOpensScreen, screen, spa } from './site.js';

/** The port the checks' O3 is served on. */
export const o3Port = Number(process.env['O4_MODULES_O3_PORT'] ?? '4374');
export const o3Base = `http://localhost:${String(o3Port)}${spa}`;

/** The frontend's container, and the port it is reached on by the lines below. */
const container = 'o4-modules-checks-o3-frontend';
const frontendPort = o3Port + 1;
const backendAddress = new URL(process.env['OPENMRS_URL'] ?? 'http://localhost:8080/openmrs');

interface ComposeService {
  image: string;
  environment?: Record<string, string>;
}

function docker(...args: string[]): string {
  const ran = spawnSync('docker', args, { encoding: 'utf8', timeout: 5 * 60_000 });
  if (ran.status !== 0) {
    throw new Error(`docker ${args.join(' ')} ended with ${String(ran.status)}:\n${ran.stderr}`);
  }
  return ran.stdout.trim();
}

/** Takes the frontend's container away, if there is one, and waits until it is gone. */
function removeContainer(): void {
  const there = (): boolean =>
    docker('ps', '--all', '--quiet', '--filter', `name=^${container}$`) !== '';
  const deadline = Date.now() + 90_000;
  while (there()) {
    // A removal Docker is still busy with makes this fail; it is then asked again.
    spawnSync('docker', ['rm', '--force', container], { encoding: 'utf8', timeout: 90_000 });
    if (!there()) return;
    if (Date.now() > deadline) throw new Error(`the container ${container} cannot be removed`);
    spawnSync('sleep', ['1']);
  }
}

/** What the gateway's settings do: one address for the frontend and the backend. */
function startGateway(): Promise<http.Server> {
  const server = http.createServer((request, response) => {
    const url = request.url ?? '/';
    const toFrontend = url.startsWith(spa);
    const onward = http.request(
      {
        host: toFrontend ? 'localhost' : backendAddress.hostname,
        port: toFrontend ? frontendPort : backendAddress.port,
        method: request.method,
        path: toFrontend ? url.slice(spa.length - 1) : url,
        headers: request.headers,
      },
      (answer) => {
        response.writeHead(answer.statusCode ?? 502, answer.headers);
        answer.pipe(response);
      },
    );
    onward.on('error', (error) => {
      if (!response.headersSent) response.writeHead(502);
      response.end(String(error));
    });
    request.pipe(onward);
  });
  return new Promise((resolve, reject) => {
    server.on('error', reject);
    server.listen(o3Port, 'localhost', () => {
      resolve(server);
    });
  });
}

/** The folder the frontend's image serves its files from. */
const html = '/usr/share/nginx/html';
const settingsName = 'o4-modules-checks-site-settings.json';
const lists = ['importmap.json', 'routes.registry.json'] as const;

interface Running {
  gateway: http.Server;
  /** The frontend's own import map and routes registry, as its image has them. */
  theirs: string;
}
let running: Running | undefined;
/** What the module now in O3 put into the frontend's folder. */
let added: string[] = [];

/** Runs a line in the frontend's container, as root: its files are root's. */
const inFrontend = (line: string): string =>
  docker('exec', '--user', 'root', container, 'sh', '-c', line);

/** The standard frontend as it is, started once for all the tests of a file. */
async function theFrontend(): Promise<Running> {
  if (running !== undefined) return running;
  const { frontend } = (
    parse(readFileSync(path.join(repoRoot, 'docker-compose.yml'), 'utf8')) as {
      services: { frontend: ComposeService };
    }
  ).services;
  removeContainer(); // what an interrupted run may have left
  // Its own settings, as docker-compose.yml gives them, and one more settings address: the site's.
  const environment = { ...frontend.environment };
  environment['SPA_CONFIG_URLS'] = `${environment['SPA_CONFIG_URLS'] ?? ''},${spa}${settingsName}`;
  docker(
    'run',
    '--detach',
    '--name',
    container,
    '--publish',
    `127.0.0.1:${String(frontendPort)}:80`,
    ...Object.entries(environment).flatMap(([name, value]) => ['--env', `${name}=${value}`]),
    frontend.image,
  );
  const theirs = newOutFolder('o3-theirs');
  for (const file of lists) {
    docker('cp', `${container}:${html}/${file}`, path.join(theirs, file));
    // The image also holds each file packed (.br, .gz), which it would serve in place of ours.
    inFrontend(`rm -f ${html}/${file}.br ${html}/${file}.gz`);
  }
  running = { gateway: await startGateway(), theirs };
  return running;
}

/** Stops the checks' O3. For a file's `afterAll`. */
export function stopO3(): void {
  running?.gateway.close();
  running?.gateway.closeAllConnections();
  running = undefined;
  added = [];
  removeContainer();
}

/**
 * Standard O3 with one module added, by its package file, and no other module of the checks' in
 * it. `settings` is the content of the site's settings file, loaded after O3's own.
 */
export async function putInO3(packageFile: string, settings: object = {}): Promise<void> {
  const { ran, dir } = await assembleWithO3(madeUp.name, packageFile);
  if (ran.code !== 0) throw new Error(`openmrs assemble failed\n${saidByRun(ran)}`);
  const { theirs } = await theFrontend();
  if (added.length > 0) {
    inFrontend(`rm -rf ${added.map((entry) => `'${html}/${entry}'`).join(' ')}`);
  }

  // The frontend's own import map and routes registry, with the module's entries joined in.
  const map = readImportMap(theirs);
  const registry = readRoutesRegistry(theirs);
  Object.assign(map.imports, readImportMap(dir).imports);
  Object.assign(registry.routes, readRoutesRegistry(dir).routes);
  writeFileSync(path.join(dir, 'importmap.json'), JSON.stringify(map));
  writeFileSync(path.join(dir, 'routes.registry.json'), JSON.stringify(registry));
  writeFileSync(path.join(dir, settingsName), JSON.stringify(settings));
  added = readdirSync(dir);
  docker('cp', `${dir}/.`, `${container}:${html}/`);
  inFrontend(`chmod -R a+rX ${html}`);

  await answers(`${o3Base}importmap.json`, (text) => text === JSON.stringify(map));
  await answers(`${o3Base}${settingsName}`, (text) => text === JSON.stringify(settings));
  await answers(`http://localhost:${String(o3Port)}/openmrs/ws/rest/v1/session`, (text) =>
    text.includes('authenticated'),
  );
}

/** Waits until an address answers with what is looked for. */
async function answers(url: string, looked: (text: string) => boolean): Promise<void> {
  const deadline = Date.now() + 60_000;
  let last = 'no answer';
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(5_000) });
      const text = await response.text();
      if (response.ok && looked(text)) return;
      last = `${String(response.status)}: ${text.slice(0, 200)}`;
    } catch (error) {
      last = String(error);
    }
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  throw new Error(`${url} did not answer as it should within 60 s; last: ${last}`);
}

// ---------------------------------------------------------------------------------------------
// What must be on the page, said once: used on the module's O3 version, and on the hand-made
// module that shows these can pass and can go red (o3/harness.scenario.ts).
// ---------------------------------------------------------------------------------------------

/** O3's own words where a page or a piece failed to draw (its framework's error box). */
const o3ErrorWords = [/an error has occurred/i, /something went wrong/i, /page not found/i];

async function expectNoO3Error(page: Page, what: string): Promise<void> {
  for (const words of o3ErrorWords) {
    await expect(page.getByText(words), `${what}: O3 does not say ${String(words)}`).toHaveCount(0);
  }
}

/** Scenario 43: the address shows the heading and the logged-in user's name, from the backend. */
export async function expectPageDraws(page: Page): Promise<void> {
  const session = await restGet<{ user?: { person?: { display?: string } } }>('/session');
  const name = session.user?.person?.display ?? '';
  expect(name, "the backend's name for the logged-in user").not.toBe('');
  await page.goto(new URL(madeUp.screen.path, o3Base).href);
  await expect(
    screen(page).getByRole('heading', { name: 'Made-up module' }),
    "43: the module's address shows its heading",
  ).toBeVisible();
  await expect(
    page.locator('[data-made-up-module-user]'),
    "43: the page shows the logged-in user's name, as the backend gives it",
  ).toHaveAttribute('data-made-up-module-user', name);
  await expectNoO3Error(page, '43');
}

/** Scenario 44: the help menu holds the entry, and choosing it opens the module's page. */
export async function expectPieceDraws(page: Page): Promise<void> {
  await page.goto(new URL('home', o3Base).href);
  await expectEntryOpensScreen(page, '44: O3, the home page', madeUp.screen.path);
}

/** Scenario 45: the page shows the changing part; its link to another address shows the other. */
export async function expectChangingAddress(page: Page): Promise<void> {
  const shown = page.locator('[data-made-up-module-place]');
  await page.goto(new URL(place.path.replace(':place', place.first), o3Base).href);
  await expect(shown, '45: the page shows the changing part of its address').toHaveAttribute(
    'data-made-up-module-place',
    place.first,
  );
  await expectNoO3Error(page, '45');
  await page.locator('[data-made-up-module-place-link]').click();
  await expect(page, '45: the link goes to the other address').toHaveURL(
    new RegExp(`${spa}${place.path.replace(':place', place.second)}$`),
  );
  await expect(shown, '45: the page shows the other changing part').toHaveAttribute(
    'data-made-up-module-place',
    place.second,
  );
  await expectNoO3Error(page, '45, after the link');
}

/** Scenario 46: a value given in the site's settings file shows on the module's screen. */
export async function expectSettingReaches(page: Page, value: string): Promise<void> {
  await page.goto(new URL(madeUp.screen.path, o3Base).href);
  await expect(
    page.locator('[data-made-up-module-setting]'),
    "46: the screen shows the value the site's settings file gives",
  ).toHaveAttribute('data-made-up-module-setting', value);
}
