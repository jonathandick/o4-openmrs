/* global process, console, fetch, URL, AbortSignal, setTimeout, document */
// The part "in O3" of `npm run check:module` (specs/o4-modules.md, amendment 3, rule 30;
// docs/design/modules-in-o3.md).
//
//   node scripts/module-check/in-o3.mjs <module folder> <work folder> <account file>
//
// It makes the module's O3 version, adds it with O3's own `openmrs assemble` to the standard O3
// frontend that docker-compose.yml pins, serves that and the Docker backend on one address, logs
// in, opens each page and looks for each piece. Exit 0 when everything it opened drew, else 1.
// The account file says, in lines that start "in O3:", what was opened, what failed and what was
// not opened. The browser's console is never printed. The container is removed at the end.
import { spawnSync } from 'node:child_process';
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { parse } from 'yaml';

const root = path.resolve(import.meta.dirname, '../..');
const [moduleDir, workDir, accountFile] = process.argv.slice(2).map((one) => path.resolve(one));
const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));
const pkg = readJson(path.join(moduleDir, 'package.json'));
const routes = readJson(path.join(moduleDir, 'src', 'routes.json'));

const spa = '/openmrs/spa/';
const port = Number(process.env['O4_MODULE_O3_PORT'] ?? '4381');
const frontendPort = port + 1;
const base = `http://localhost:${String(port)}${spa}`;
const container = 'o4-module-check-o3-frontend';
const backend = new URL(process.env['O4_BACKEND_URL'] ?? 'http://localhost:8080/openmrs');
const user = process.env['O4_BACKEND_USER'] ?? 'admin';
const password = process.env['O4_BACKEND_PASSWORD'] ?? 'Admin123';
const location = process.env['SMOKE_LOCATION'] ?? 'Outpatient Clinic';

const account = (line) => {
  appendFileSync(accountFile, `in O3: ${line}\n`);
  console.log(`in O3: ${line}`);
};

// ---------------------------------------------------------------------------------------------
// The O3 version, and O3's own `openmrs assemble` on it.
// ---------------------------------------------------------------------------------------------

function must(what, command, args) {
  const ran = spawnSync(command, args, { cwd: root, encoding: 'utf8', timeout: 5 * 60_000 });
  if (ran.status !== 0) {
    throw new Error(`${what} failed:\n${ran.stdout ?? ''}${ran.stderr ?? ''}`);
  }
  return ran.stdout.trim();
}
const docker = (...args) => must(`docker ${args[0]}`, 'docker', args);

function assemble() {
  const out = path.join(workDir, 'o3-package');
  const dir = path.join(workDir, 'o3-assembled');
  const config = path.join(workDir, 'o3-assemble-config.json');
  const mock = path.join(moduleDir, 'src', 'data', 'mock');
  // Rule 30: for a mocked module the version is made for this check only.
  const mocked = pkg.o4Mocked !== undefined || (existsSync(mock) && statSync(mock).isDirectory());
  must('module:for-o3', process.execPath, [
    'packages/assemble/bin/o4-assemble.js',
    'for-o3',
    moduleDir,
    '--out',
    out,
    ...(mocked ? ['--allow-mocked'] : []),
  ]);
  const packageFile = path.join(
    out,
    readdirSync(out).find((file) => file.endsWith('.tgz')),
  );
  writeFileSync(
    config,
    JSON.stringify({ publicUrl: '.', frontendModules: { [pkg.name]: `file:${packageFile}` } }),
  );
  must('openmrs assemble', process.execPath, [
    path.join(root, 'sites/reference-48/node_modules/openmrs/dist/cli.js'),
    'assemble',
    '--mode',
    'config',
    '--config',
    config,
    '--target',
    dir,
  ]);
  return dir;
}

// ---------------------------------------------------------------------------------------------
// Standard O3: the pinned frontend image, and in the gateway's place a few lines here (the
// gateway image does not start where there is no IPv6).
// ---------------------------------------------------------------------------------------------

const removeContainer = () => {
  spawnSync('docker', ['rm', '--force', container], { encoding: 'utf8', timeout: 90_000 });
};
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  process.on(signal, () => {
    removeContainer();
    process.exit(130);
  });
}

function startFrontend(assembled) {
  const { frontend } = parse(readFileSync(path.join(root, 'docker-compose.yml'), 'utf8')).services;
  const environment = { ...frontend.environment };
  // The module's own site settings (o4Check.siteSettings), as the command gives them to O4.
  const settings = pkg.o4Check?.siteSettings;
  const settingsName = 'o4-module-site-settings.json';
  if (settings) {
    environment['SPA_CONFIG_URLS'] += `,${spa}${settingsName}`;
    writeFileSync(path.join(assembled, settingsName), readFileSync(path.join(moduleDir, settings)));
  }
  removeContainer(); // what an interrupted run may have left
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
  const html = '/usr/share/nginx/html';
  const theirs = path.join(workDir, 'o3-theirs');
  mkdirSync(theirs, { recursive: true });
  for (const [file, key] of [
    ['importmap.json', 'imports'],
    ['routes.registry.json', 'routes'],
  ]) {
    docker('cp', `${container}:${html}/${file}`, path.join(theirs, file));
    const joined = readJson(path.join(theirs, file));
    Object.assign(joined[key], readJson(path.join(assembled, file))[key]);
    writeFileSync(path.join(assembled, file), JSON.stringify(joined));
    // The image also holds each file packed, and would serve that in place of ours.
    docker(
      'exec',
      '--user',
      'root',
      container,
      'rm',
      '-f',
      `${html}/${file}.br`,
      `${html}/${file}.gz`,
    );
  }
  docker('cp', `${assembled}/.`, `${container}:${html}/`);
  docker('exec', '--user', 'root', container, 'chmod', '-R', 'a+rX', html);
}

/** /openmrs/spa/ goes to the frontend, every other address to the backend. */
function startGateway() {
  const server = http.createServer((request, response) => {
    const url = request.url ?? '/';
    const toFrontend = url.startsWith(spa);
    const onward = http.request(
      {
        host: toFrontend ? 'localhost' : backend.hostname,
        port: toFrontend ? frontendPort : backend.port || 80,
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
    server.listen(port, 'localhost', () => resolve(server));
  });
}

async function frontendAnswers() {
  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`${base}importmap.json`, { signal: AbortSignal.timeout(5_000) });
      if (response.ok && (await response.text()).includes(JSON.stringify(pkg.name))) return;
    } catch {
      // Not up yet.
    }
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  throw new Error('the O3 frontend did not answer with the module in its import map within 60 s');
}

// ---------------------------------------------------------------------------------------------
// What "drawn" means: the content is on the screen, O3's own error words are not, and the browser
// saw no failed call to the backend.
// ---------------------------------------------------------------------------------------------

const errorWords = [/an error has occurred/i, /something went wrong/i, /page not found/i];

async function logIn(page) {
  await page.goto(new URL('login', base).href);
  await page.getByLabel('Username', { exact: true }).fill(user);
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Log in', exact: true }).click();
  await page.getByText(location, { exact: true }).click();
  await page.getByRole('button', { name: 'Confirm', exact: true }).click();
  await page.waitForURL(/\/home(\/|$)/);
}

let failedCalls = [];
function watchCalls(page) {
  const toBackend = (url) => {
    const { pathname } = new URL(url);
    return pathname.startsWith('/openmrs/') && !pathname.startsWith(spa);
  };
  page.on('response', (response) => {
    if (response.status() >= 400 && toBackend(response.url())) {
      failedCalls.push(`${String(response.status())} ${new URL(response.url()).pathname}`);
    }
  });
  page.on('requestfailed', (request) => {
    // A call the page itself gave up (it moved on) is not a failed one.
    if (request.failure()?.errorText !== 'net::ERR_ABORTED' && toBackend(request.url())) {
      failedCalls.push(`no answer from ${new URL(request.url()).pathname}`);
    }
  });
}

const settle = async (page) => {
  await page.waitForLoadState('networkidle', { timeout: 30_000 }).catch(() => undefined);
  await page.waitForTimeout(1_000);
};

/** Whether an element comes to show something of its own within `ms`. */
async function hasContent(page, selector, ms) {
  return page
    .waitForFunction(
      (s) =>
        [...document.querySelectorAll(s)].some(
          (element) =>
            element.checkVisibility() &&
            (element.innerText.trim() !== '' ||
              element.querySelector('img, svg, canvas, input, button') !== null),
        ),
      selector,
      { timeout: ms },
    )
    .then(
      () => true,
      () => false,
    );
}

/** What is wrong with what is on the screen now, or `undefined`. */
async function problemWith(page, selector, ms) {
  const shown = await hasContent(page, selector, ms);
  await settle(page);
  for (const words of errorWords) {
    if ((await page.getByText(words).count()) > 0) {
      const said = (await page.getByText(words).first().innerText()).split('\n')[0];
      return `O3 shows "${said}"`;
    }
  }
  if (!shown || !(await hasContent(page, selector, 1_000))) return 'nothing of it is on the screen';
  if (failedCalls.length > 0) {
    return `a call to the backend failed: ${[...new Set(failedCalls)].join(', ')}`;
  }
  return undefined;
}

let red = false;
const failed = (what, why) => {
  red = true;
  account(`${what}: failed, ${why}`);
};

/** The pages, in the order the O3 version has them: O3 numbers their places by that order. */
const pageAddresses = [
  ...(routes.pages ?? []).map((one) => one.route),
  ...(routes.o4Routes ?? []).map((one) => one.path),
];
/** A page is opened only at an address that is complete as written. */
const openable = (address) => typeof address === 'string' && !address.includes(':');

async function openPages(page) {
  for (const [index, address] of pageAddresses.entries()) {
    const what = `the page ${String(address)}`;
    if (!openable(address)) {
      account(
        `${what}: not opened, because its address is not complete as written (a changing part, or a pattern) and nothing says what to put there`,
      );
      continue;
    }
    failedCalls = [];
    await page.goto(new URL(address, base).href);
    const id = `single-spa-application:${pkg.name}-page-${String(index)}`;
    const problem = await problemWith(page, `[id="${id}"]`, 60_000);
    if (problem === undefined) account(`opened ${what}`);
    else failed(what, problem);
  }
}

/** A piece is looked for on the home page, in its help menu, and on the module's own pages. */
async function openPieces(page) {
  for (const { name, slot } of routes.extensions ?? []) {
    const what = `the piece ${name}`;
    const selector = `[data-extension-id="${name}"], [data-extension-id^="${name}#"]`;
    const there = async (ms) =>
      page
        .locator(selector)
        .first()
        .waitFor({ state: 'attached', timeout: ms })
        .then(
          () => true,
          () => false,
        );
    failedCalls = [];
    await page.goto(new URL('home', base).href);
    await settle(page);
    let found = await there(1_000);
    if (!found) {
      const help = page.getByRole('button', { name: 'Help menu', exact: true });
      if ((await help.count()) > 0) {
        await help.click();
        found = await there(10_000);
      }
    }
    for (const address of pageAddresses.filter(openable)) {
      if (found) break;
      failedCalls = [];
      await page.goto(new URL(address, base).href);
      await settle(page);
      found = await there(1_000);
    }
    if (!found && slot !== 'help-menu-slot') {
      account(
        `${what}: not opened, because it is not on the home page, in the help menu or on the module's pages (its slot: ${slot ?? 'none named'})`,
      );
      continue;
    }
    const problem = await problemWith(page, selector, 10_000);
    if (problem === undefined) account(`opened ${what}`);
    else failed(what, problem);
  }
}

// ---------------------------------------------------------------------------------------------

rmSync(accountFile, { force: true });
let server;
let browser;
try {
  const assembled = assemble();
  startFrontend(assembled);
  server = await startGateway();
  await frontendAnswers();
  browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await logIn(page);
  watchCalls(page);
  await openPages(page);
  await openPieces(page);
  if (pageAddresses.length === 0 && (routes.extensions ?? []).length === 0) {
    account('the module declares no page and no piece, so nothing was opened');
  }
} catch (error) {
  red = true;
  account(`failed, ${String(error instanceof Error ? error.message : error)}`);
} finally {
  await browser?.close();
  server?.close();
  server?.closeAllConnections();
  removeContainer();
}
process.exitCode = red ? 1 : 0;
