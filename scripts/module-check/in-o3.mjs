/* global process, console, fetch, URL, AbortSignal, setTimeout, document, window, Buffer */
// The part "in O3" of `npm run check:module` (specs/o4-modules.md, amendment 3, rule 30;
// docs/design/modules-in-o3-amendment-4.md;
// docs/design/modules-in-o3.md).
//
//   node scripts/module-check/in-o3.mjs <module folder> <work folder> <account file>
//
// It makes the module's O3 version, adds it with O3's own `openmrs assemble` to the standard O3
// frontend that docker-compose.yml pins, serves that and the Docker backend on one address, logs
// in, and opens each page, piece and workspace the module declares. Exit 0 only when something
// was opened, nothing failed, and nothing was left unopened but a page whose address is not
// complete; else 1. The account file says, in lines that start "in O3:", for each of them:
// opened, failed, or not opened, with the reason. The browser's console is never printed. The
// container is removed at the end.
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

/** The package file of one folder's O3 version. */
function forO3(folder, out, more = []) {
  must('module:for-o3', process.execPath, [
    'packages/assemble/bin/o4-assemble.js',
    'for-o3',
    folder,
    '--out',
    out,
    ...more,
  ]);
  return path.join(
    out,
    readdirSync(out).find((file) => file.endsWith('.tgz')),
  );
}

function assemble() {
  const dir = path.join(workDir, 'o3-assembled');
  const config = path.join(workDir, 'o3-assemble-config.json');
  const mock = path.join(moduleDir, 'src', 'data', 'mock');
  // Rule 30: for a mocked module the version is made for this check only.
  const mocked = pkg.o4Mocked !== undefined || (existsSync(mock) && statSync(mock).isDirectory());
  const frontendModules = {
    [pkg.name]: `file:${forO3(moduleDir, path.join(workDir, 'o3-package'), mocked ? ['--allow-mocked'] : [])}`,
  };
  // The check's own helper, to open workspaces with (scripts/module-check/opener).
  if (workspaces.length > 0) {
    const opener = path.join(import.meta.dirname, 'opener');
    frontendModules[readJson(path.join(opener, 'package.json')).name] =
      `file:${forO3(opener, path.join(workDir, 'o3-opener'))}`;
  }
  writeFileSync(config, JSON.stringify({ publicUrl: '.', frontendModules }));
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
/**
 * Every call to the backend since the list was last emptied: its method, its address, whether the
 * module's own script made it (its file is in the call's stack), and the answer's status once
 * there is one.
 */
let calls = [];
let moduleFiles;
async function watchWhoCalls(page) {
  const session = await page.context().newCDPSession(page);
  const byId = new Map();
  const inStack = (stack) => {
    for (let one = stack; one; one = one.parent) {
      if (one.callFrames.some((frame) => frame.url.includes(moduleFiles))) return true;
    }
    return false;
  };
  session.on('Network.requestWillBeSent', ({ requestId, request, initiator }) => {
    const { pathname } = new URL(request.url);
    if (!pathname.startsWith('/openmrs/') || pathname.startsWith(spa)) return;
    const call = {
      method: request.method,
      url: new URL(request.url),
      byModule: moduleFiles !== undefined && inStack(initiator.stack),
    };
    byId.set(requestId, call);
    calls.push(call);
  });
  session.on('Network.responseReceived', ({ requestId, response }) => {
    const call = byId.get(requestId);
    if (call !== undefined) call.status = response.status;
  });
  await session.send('Network.enable');
  // The stack of a call made after a wait (a promise, a timer) is kept only when asked for.
  await session.send('Debugger.enable');
  await session.send('Debugger.setAsyncCallStackDepth', { maxDepth: 32 });
}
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

/**
 * Why the module's script did not load, once O3 has asked for it; `undefined` while nothing shows
 * that it did not. O3 itself says nothing: it leaves the piece's place empty.
 */
let loadError;
async function lookAtLoading(page) {
  loadError ??=
    (await page.evaluate(
      async (name) => {
        const container = window[name];
        if (container === undefined) return null;
        try {
          (await container.get('./start'))();
          return null;
        } catch (error) {
          return String(error?.message ?? error).split('\n')[0];
        }
      },
      pkg.name.replace(/[/\-@]/g, '_'),
    )) ?? undefined;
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

// ---------------------------------------------------------------------------------------------
// What the module declares, and what became of each.
// ---------------------------------------------------------------------------------------------

/** The pages, in the order the O3 version has them: O3 numbers their places by that order. */
const pageAddresses = [
  ...(routes.pages ?? []).map((one) => one.route),
  ...(routes.o4Routes ?? []).map((one) => one.path),
];
/** A page is opened only at an address that is complete as written. */
const openable = (address) => typeof address === 'string' && !address.includes(':');

const extensions = routes.extensions ?? [];
const workspaces = routes.workspaces2 ?? [];

/** Everything declared that the account has not yet spoken of. */
const unaccounted = new Set([
  ...pageAddresses.map((address) => `the page ${String(address)}`),
  ...extensions.map((one) => `the piece ${one.name}`),
  ...workspaces.map((one) => `the workspace ${one.name}`),
  ...(routes.workspaces ?? []).map((one) => `the workspace ${one.name}`),
]);

let red = false;
let openedCount = 0;
const opened = (what) => {
  openedCount += 1;
  unaccounted.delete(what.replace(/ \((handed|it shows) .*$/s, ''));
  account(`opened ${what}`);
};
const failed = (what, why) => {
  red = true;
  unaccounted.delete(what);
  account(`${what}: failed, ${why}`);
};
/** Not opened turns the part red, unless the caller says it may pass (a page's changing address). */
const notOpened = (what, why, mayPass = false) => {
  if (!mayPass) red = true;
  unaccounted.delete(what);
  account(`${what}: not opened, because ${why}`);
};
/** A script that did not load is the reason, whatever else was seen. */
async function judged(page, what, problem) {
  await lookAtLoading(page);
  if (loadError !== undefined) failed(what, `the module's script did not load: ${loadError}`);
  else if (problem === undefined) opened(what);
  else failed(what, problem);
}

async function openPages(page) {
  for (const [index, address] of pageAddresses.entries()) {
    const what = `the page ${String(address)}`;
    if (!openable(address)) {
      notOpened(
        what,
        'its address is not complete as written (a changing part, or a pattern) and nothing says what to put there',
        true,
      );
      continue;
    }
    failedCalls = [];
    await page.goto(new URL(address, base).href);
    const id = `single-spa-application:${pkg.name}-page-${String(index)}`;
    await judged(page, what, await problemWith(page, `[id="${id}"]`, 60_000));
  }
}

/** A patient of the test backend (the smoke test's), whose chart is opened. */
/**
 * The one patient opened: the one the module names with its rule (`o4Check.inO3.patient`), else
 * the smoke test's.
 */
const ownPatient = pkg.o4Check?.inO3?.patient;
const patientName = ownPatient?.name ?? process.env['SMOKE_PATIENT'] ?? 'Joshua Johnson';
/** The first patient OpenMRS's own search gives for the name, or `undefined`. */
async function firstNamed(more) {
  const response = await fetch(
    `${backend.href}/ws/rest/v1/patient?q=${encodeURIComponent(patientName)}&v=custom:(uuid,person:(display),identifiers:(identifier))${more}`,
    {
      headers: { Authorization: `Basic ${Buffer.from(`${user}:${password}`).toString('base64')}` },
      signal: AbortSignal.timeout(30_000),
    },
  );
  return response.ok ? (await response.json()).results[0] : undefined;
}
async function findPatient() {
  // The search leaves out patients who have died unless it is asked for them (includeDead). The
  // living are asked for first, so a name that some living patient answers to opens the same chart
  // as ever.
  const found = (await firstNamed('')) ?? (await firstNamed('&includeDead=true'));
  if (found === undefined) return undefined;
  return {
    uuid: found.uuid,
    name: found.person?.display ?? patientName,
    identifiers: (found.identifiers ?? []).map((one) => one.identifier).filter(Boolean),
  };
}

/** One place a piece may be: an address, and the menu to open there. */
const at = (address, menu) => ({ address, menu });

/**
 * Where to look for a piece, the likeliest first: the menu its slot names; the page behind the
 * module's own entry whose slot it is in; then the home page, its help and app menus, the
 * module's own pages and the patient's chart.
 */
function placesFor({ slot }, chart) {
  const places = [];
  if (slot === 'app-menu-slot') places.push(at('home', 'App Menu'));
  if (slot === 'help-menu-slot') places.push(at('home', 'Help menu'));
  const entry = extensions.find((one) => one.meta?.slot === slot);
  const rest = entry?.meta.path ?? entry?.meta.name;
  if (entry !== undefined && rest !== undefined) {
    const under = entry.slot?.startsWith('patient-chart') ? chart : 'home';
    if (under !== undefined) places.push(at(`${under}/${rest}`));
  }
  places.push(at('home'), at('home', 'Help menu'), at('home', 'App Menu'));
  places.push(...pageAddresses.filter(openable).map((address) => at(address)));
  if (chart !== undefined) places.push(at(chart));
  return places;
}

async function openPieces(page, chart, patient) {
  for (const extension of extensions) {
    const { name, slot } = extension;
    const what = `the piece ${name}`;
    const selector = `[data-extension-id="${name}"], [data-extension-id^="${name}#"]`;
    let found = false;
    for (const [index, { address, menu }] of placesFor(extension, chart).entries()) {
      failedCalls = [];
      await page.goto(new URL(address, base).href);
      await settle(page);
      if (menu !== undefined) {
        const button = page.getByRole('button', { name: menu, exact: true });
        if ((await button.count()) === 0) continue;
        await button.click();
      }
      found = await page
        .locator(selector)
        .first()
        .waitFor({ state: 'attached', timeout: index === 0 ? 10_000 : 2_000 })
        .then(
          () => true,
          () => false,
        );
      if (found) break;
    }
    if (found) {
      let problem = await problemWith(page, selector, 10_000);
      await lookAtLoading(page);
      // A chart page: a piece in the place the module's own chart entry names.
      const chartPage = extensions.some(
        (one) => one.meta?.slot === slot && one.slot?.startsWith('patient-chart'),
      );
      const shows = pkg.o4Check?.inO3?.pieces?.[name]?.shows;
      if (loadError !== undefined || problem !== undefined || (shows === undefined && !chartPage)) {
        await judged(page, what, problem);
      } else if (shows === undefined) {
        // A chart page that declares nothing fails (amendment 4, decision 4).
        failed(
          what,
          `it drew, and nothing says it shows a record: the module declares no text it must show (o4Check.inO3.pieces["${name}"].shows)`,
        );
      } else if (!(Array.isArray(shows) && shows.length > 0 && shows.every(isSentence))) {
        failed(what, `o4Check.inO3.pieces["${name}"] has a "shows" that is not a list of texts`);
      } else {
        const text = (await page.locator(selector).allInnerTexts()).join('\n');
        const wanted = withPatient(shows, patient);
        const missing = wanted.filter((one) => !text.includes(one));
        problem =
          missing.length > 0
            ? `it does not show what the module declares it shows: "${missing.join('", "')}"`
            : undefined;
        if (problem !== undefined) failed(what, problem);
        else opened(`${what} (it shows what the module declares: "${wanted.join('", "')}")`);
      }
    } else if (loadError !== undefined) {
      failed(what, `the module's script did not load: ${loadError}`);
    } else {
      const patient =
        chart === undefined ? `; the backend has no patient named ${patientName}` : '';
      notOpened(
        what,
        `it is on none of the pages looked at: home and its menus, the module's pages, a patient's chart (its slot: ${slot ?? 'none named'}${patient})`,
      );
    }
  }
}

// ---------------------------------------------------------------------------------------------
// A workspace of the patient's chart (docs/design/modules-in-o3-amendment-4.md): what it is
// handed, whether it shows its subject, and whose record it reads.
// ---------------------------------------------------------------------------------------------

/** What the module declares for this part: `o4Check.inO3` in its package.json. */
const declared = pkg.o4Check?.inO3?.workspaces ?? {};
const isSentence = (value) => typeof value === 'string' && value.trim() !== '';

/** What is wrong with what the module declares for one workspace, or `undefined`. */
function declarationProblem(name) {
  const one = declared[name];
  if (one === undefined) return undefined;
  const says = (what) => `o4Check.inO3.workspaces["${name}"] ${what}`;
  if (one === null || typeof one !== 'object' || Array.isArray(one))
    return says('is not an object');
  const { handed, shows, otherPatients } = one;
  if (
    handed !== undefined &&
    (handed === null || typeof handed !== 'object' || Array.isArray(handed))
  )
    return says('has a "handed" that is not an object');
  if (
    shows !== undefined &&
    !(Array.isArray(shows) && shows.length > 0 && shows.every((text) => isSentence(text)))
  )
    return says('has a "shows" that is not a list of texts');
  if (handed !== undefined && shows === undefined)
    return says(
      'says what the workspace is handed ("handed") and not what it then shows ("shows")',
    );
  if (otherPatients !== undefined && !isSentence(otherPatients))
    return says('has an "otherPatients" that is not a sentence');
  return undefined;
}

/** A declared value with the open patient put in: {patient}, {patient.name}, {patient.identifier}. */
function withPatient(value, patient) {
  if (typeof value === 'string')
    return value
      .replaceAll('{patient.name}', patient.name)
      .replaceAll('{patient.identifier}', patient.identifiers[0] ?? '')
      .replaceAll('{patient}', patient.uuid);
  if (Array.isArray(value)) return value.map((one) => withPatient(one, patient));
  if (value !== null && typeof value === 'object')
    return Object.fromEntries(
      Object.entries(value).map(([key, one]) => [key, withPatient(one, patient)]),
    );
  return value;
}

/**
 * The patients and persons a call names: in its path (REST `patient/<id>`, `person/<id>`; FHIR
 * `Patient/<id>`, `Person/<id>`) and in its query (`patient`, `patientUuid`, `person`,
 * `personUuid`, `subject`, with or without a FHIR modifier). An id that is there and empty is ''.
 */
function patientsNamed(url) {
  const named = [];
  const inPath =
    /\/ws\/(?:rest\/v1\/(?:patient|person)|fhir2\/R4\/(?:Patient|Person))\/([^/]*)/.exec(
      url.pathname,
    );
  if (inPath !== null) named.push(decodeURIComponent(inPath[1]));
  for (const [key, value] of url.searchParams) {
    if (/^(patient|patientuuid|person|personuuid|subject)(:.*)?$/i.test(key))
      named.push(value.replace(/^(Patient|Person)\//, ''));
  }
  return named;
}
const said = (call) =>
  `${call.method} ${call.url.pathname.replace(/^\/openmrs/, '')}${call.url.search}`;

/** The logged-in user's own person: a call that names it reads no patient's record. */
let userPerson;
async function findUserPerson(page) {
  userPerson ??= await page.evaluate(async () => {
    const response = await fetch('/openmrs/ws/rest/v1/session');
    return (await response.json()).user?.person?.uuid ?? '';
  });
}

/**
 * What is wrong with a chart's workspace that drew, or `{ evidence }`: what shows it has its
 * subject. In this order: a call with an empty patient id; another patient's record read and not
 * declared; the declared texts, or for a workspace that declares none the patient's name or
 * identifier on it, or a call of the module's own that read the patient's record.
 */
async function subjectOf(page, name, patient) {
  const empty = calls.find((call) => patientsNamed(call.url).includes(''));
  if (empty !== undefined) {
    return { problem: `a call to the backend had an empty patient identifier: ${said(empty)}` };
  }
  const { shows, otherPatients } = declared[name] ?? {};
  const own = calls.filter((call) => call.byModule);
  const others = own.filter((call) =>
    patientsNamed(call.url).some((id) => id !== patient.uuid && id !== userPerson),
  );
  if (others.length > 0 && otherPatients === undefined) {
    return {
      problem: `it read a record that is not the open patient's (${said(others[0])}), and the module does not declare that it does (o4Check.inO3.workspaces["${name}"].otherPatients)`,
    };
  }
  const also =
    others.length > 0 ? `; it read other patients' records, as declared: ${otherPatients}` : '';
  const text = await page.locator('#omrs-workspaces-container').innerText();
  if (shows !== undefined) {
    const missing = withPatient(shows, patient).filter((one) => !text.includes(one));
    if (missing.length > 0) {
      return {
        problem: `it does not show what the module declares it shows: "${missing.join('", "')}"`,
      };
    }
    return {
      evidence: `it shows what the module declares: "${withPatient(shows, patient).join('", "')}"${also}`,
    };
  }
  if ([patient.name, ...patient.identifiers].some((one) => text.includes(one))) {
    return { evidence: `it shows the patient's name or identifier${also}` };
  }
  const read = own.find(
    (call) =>
      patientsNamed(call.url).includes(patient.uuid) &&
      call.status !== undefined &&
      call.status < 400,
  );
  if (read !== undefined) {
    return { evidence: `it read the patient's record (${said(read)})${also}` };
  }
  return {
    noSubject: true,
    problem: `it drew, and nothing shows that it has its subject: neither the patient's name nor identifier is on it, the module's own script read nothing of the patient, and the module declares no text it must show (o4Check.inO3.workspaces["${name}"].shows)`,
  };
}

/**
 * A workspace is asked for by name on the page its window's group belongs to, as O3 does it. A
 * workspace of the patient's chart is handed what the module declares, else the patient only.
 */
async function openWorkspaces(page, chart, patient) {
  for (const name of Object.keys(declared)) {
    if (!workspaces.some((one) => one.name === name)) {
      red = true;
      account(
        `failed, o4Check.inO3.workspaces names "${name}", and the module declares no such workspace under "workspaces2"`,
      );
    }
  }
  for (const { name, window: windowName } of workspaces) {
    const what = `the workspace ${name}`;
    const group = (routes.workspaceWindows2 ?? []).find((one) => one.name === windowName)?.group;
    const onChart = group === undefined || group === 'patient-chart';
    const under = onChart ? chart : 'home';
    if (under === undefined) {
      notOpened(what, `the backend has no patient named ${patientName}, whose chart to open`);
      continue;
    }
    const wrong = declarationProblem(name);
    if (wrong !== undefined) {
      failed(what, wrong);
      continue;
    }
    await page.goto(new URL(under, base).href);
    const ready = await page
      .waitForFunction(() => typeof window.o4CheckOpenWorkspace === 'function', undefined, {
        timeout: 30_000,
      })
      .then(
        () => true,
        () => false,
      );
    if (!ready) {
      notOpened(what, "the check's own helper, which asks O3 for it, did not start");
      continue;
    }
    await settle(page);
    await findUserPerson(page);
    const more = declared[name]?.handed;
    const handed = onChart
      ? { patientUuid: patient.uuid, ...withPatient(more ?? {}, patient) }
      : undefined;
    failedCalls = [];
    calls = [];
    const refused = await page.evaluate(
      async ([workspace, props]) => {
        try {
          await window.o4CheckOpenWorkspace(workspace, props);
          return null;
        } catch (error) {
          return String(error?.message ?? error).split('\n')[0];
        }
      },
      [name, handed],
    );
    if (refused !== null) {
      failed(what, `O3 would not open it: ${refused}`);
      continue;
    }
    // What the workspace itself draws is what comes after the title bar O3 puts on it.
    const drawn = '#omrs-workspaces-container header ~ *';
    let problem = await problemWith(page, drawn, 30_000);
    await lookAtLoading(page);
    if (loadError !== undefined || !onChart) {
      await judged(page, what, problem);
      continue;
    }
    // An empty patient identifier is the reason, when a call failed for it.
    const subject =
      problem === undefined || problem.startsWith('a call to the backend failed')
        ? await subjectOf(page, name, patient)
        : {};
    // A failed call is of point 1, and "nothing shows its subject" of point 4: the first point
    // that does not hold is the reason given (amendment 4, section 2).
    if (!(subject.noSubject && problem !== undefined)) problem = subject.problem ?? problem;
    if (problem !== undefined) failed(what, problem);
    else {
      const with_ =
        more === undefined ? 'the patient only' : `the patient and ${Object.keys(more).join(', ')}`;
      opened(`${what} (handed ${with_}; ${subject.evidence})`);
    }
  }
  for (const { name } of routes.workspaces ?? []) {
    notOpened(
      `the workspace ${name}`,
      'it is declared under "workspaces", and this part opens only those under "workspaces2"',
    );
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
  await watchWhoCalls(page);
  moduleFiles = `${spa}${path.dirname(readJson(path.join(assembled, 'importmap.json')).imports[pkg.name]).replace(/^\.\//, '')}/`;
  if (
    ownPatient !== undefined &&
    !(isSentence(ownPatient?.name) && isSentence(ownPatient?.because))
  ) {
    throw new Error(
      'o4Check.inO3.patient must give "name", a made-up patient of the test backend, and "because", the module\'s rule in one sentence',
    );
  }
  const patient = await findPatient();
  if (ownPatient !== undefined) {
    if (patient === undefined) {
      throw new Error(
        `the test backend has no patient named ${patientName} (o4Check.inO3.patient)`,
      );
    }
    account(
      `the patient whose chart is opened: ${patient.name}, because the module says: ${ownPatient.because}`,
    );
  }
  const chart = patient === undefined ? undefined : `patient/${patient.uuid}/chart`;
  await openPages(page);
  await openPieces(page, chart, patient);
  await openWorkspaces(page, chart, patient);
  if (loadError !== undefined) {
    red = true;
    account(`failed, the module's script did not load: ${loadError}`);
  }
  if (openedCount === 0) {
    red = true;
    account('failed, nothing the module declares was opened, so nothing was checked');
  }
} catch (error) {
  red = true;
  account(`failed, ${String(error instanceof Error ? error.message : error)}`);
} finally {
  for (const what of unaccounted) notOpened(what, 'the run stopped before it came to it');
  await browser?.close();
  server?.close();
  server?.closeAllConnections();
  removeContainer();
}
process.exitCode = red ? 1 : 0;
