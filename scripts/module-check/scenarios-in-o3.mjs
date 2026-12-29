/* global process, console, fetch, URL, AbortSignal, setTimeout, Buffer */
// The part "the scenarios in O3" of `npm run check:module -- <folder> --scenarios-in-o3`
// (README.md, "A module's own scenarios inside O3"). Opt-in: without the option it is not run.
//
//   node scripts/module-check/scenarios-in-o3.mjs <module folder> <work folder> <account file> [<other module folder>]
//
// It makes the module's O3 version, adds it with O3's own `openmrs assemble` to the standard O3
// frontend that docker-compose.yml pins, as the part "in O3" does (in-o3.mjs), and then, in place
// of opening things, runs the module's own browser scenarios there, unedited, with the settings the
// command runs them with on O4 (playwright.config.mjs and the module's own). With another module's
// folder, one O3 holds both, that module's set-up is run, and then both modules' scenarios, one
// module after the other.
//
// Exit 0 only when each module had a scenario that passed, none failed, and each that did not run
// has a reason the module gives; else 1. The account file says, in lines that start "scenarios in
// O3:", how many of each, and names each that failed or did not run. The names of those that passed
// are on the output. The container is removed at the end.
//
// in-o3.mjs is left as it is, and a planted fault's patch must go on fitting it, so what is needed
// of an O3 frontend is written here again, for one module or two. It adds no helper of the check's
// own to O3.
//
// The folder a module's scenarios find beside them. The command runs a module's scenarios on a copy
// of its folder, with the site's folder beside it, `dist`; a module's own set-up of its browser run
// may change files there (one of the real modules gives its settings file another name so). O3 is
// not built here, so `dist` holds only what the command itself adds to a site: the settings file and
// a script file that holds its address. They are served in O3 from that folder, before O3's own
// files, and the address O3 is told is the one the script file holds. So such a change reaches O3
// as it reaches O4.
import { spawn, spawnSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
  appendFileSync,
} from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { parse } from 'yaml';
import { declaredNotRun, runnerErrors, scenariosOf, whatBecame } from './scenario-results.mjs';

const root = path.resolve(import.meta.dirname, '../..');
const given = process.argv.slice(2).map((one) => path.resolve(one));
if (given.length < 3 || given.length > 4) {
  console.error(
    'usage: node scenarios-in-o3.mjs <module folder> <work folder> <account file> [<other module folder>]',
  );
  process.exit(2);
}
const [firstDir, commandWork, accountFile, ...others] = given;
const workDir = path.join(commandWork, 'scenarios-in-o3');
const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));

const spa = '/openmrs/spa/';
const port = Number(process.env['O4_MODULE_O3_PORT'] ?? '4381');
const frontendPort = port + 1;
const base = `http://localhost:${String(port)}${spa}`;
const container = 'o4-module-check-o3-scenarios';
const backend = new URL(process.env['O4_BACKEND_URL'] ?? 'http://localhost:8080/openmrs');
/** The name the command gives a module's site settings, on O4 too (scripts/check-module.sh). */
const settingsName = 'o4-module-site-settings.json';
const addressFile = 'o4-module-site-settings-address.js';

const account = (line) => {
  appendFileSync(accountFile, `scenarios in O3: ${line}\n`);
  console.log(`scenarios in O3: ${line}`);
};

// ---------------------------------------------------------------------------------------------
// The modules: each with a folder of its own, laid out as the command lays one out for O4.
// ---------------------------------------------------------------------------------------------

/** A file a module's o4Check names, or an error that says what is wrong with it. */
function named(module, key, inTestBackend) {
  const file = module.pkg.o4Check?.[key];
  if (file === undefined || file === '') return undefined;
  const normal = path.posix.normalize(file);
  if (inTestBackend && !normal.startsWith('test-backend/')) {
    throw new Error(
      `${module.name}: ${file}: o4Check.${key} must name a file inside test-backend/ of the module`,
    );
  }
  if (!existsSync(path.join(module.dir, normal))) {
    throw new Error(`${module.name}: ${file}: o4Check.${key} names a file that is not there`);
  }
  return normal;
}

function readModule(dir, index) {
  const pkg = readJson(path.join(dir, 'package.json'));
  const module = { dir, pkg, name: pkg.name };
  if (pkg.o4Only !== undefined) {
    throw new Error(`${pkg.name} is for O4 only, so it is in no O3. It says: ${pkg.o4Only}`);
  }
  module.setUp = named(module, 'setUp', true);
  module.settings = named(module, 'siteSettings', true);
  module.browserSettings = named(module, 'browserSettings', false);
  module.work = path.join(workDir, String(index + 1));
  module.copy = path.join(module.work, 'module');
  module.site = path.join(module.work, 'dist');
  return module;
}

/** The modules' site settings, in one file, as O3 takes them: keyed by the module's name. */
function siteSettings(modules) {
  const all = {};
  for (const { dir, name, settings } of modules) {
    if (settings === undefined) continue;
    for (const [key, value] of Object.entries(readJson(path.join(dir, settings)))) {
      if (key in all && JSON.stringify(all[key]) !== JSON.stringify(value)) {
        throw new Error(
          `the modules' site settings disagree: ${name} gives other settings for ${key} than the module before it, and one site has one set`,
        );
      }
      all[key] = value;
    }
  }
  return Object.keys(all).length === 0 ? undefined : `${JSON.stringify(all, null, 2)}\n`;
}

function layOut(module, settings) {
  cpSync(module.dir, module.copy, {
    recursive: true,
    filter: (from) => {
      const parts = path.relative(module.dir, from).split(path.sep);
      return !parts.includes('node_modules') && !parts.includes('.git');
    },
  });
  mkdirSync(module.site, { recursive: true });
  if (settings === undefined) return;
  writeFileSync(path.join(module.site, settingsName), settings);
  writeFileSync(
    path.join(module.site, addressFile),
    `// Where this O3 reads the modules' site settings (scripts/module-check/scenarios-in-o3.mjs).\nglobalThis.o4ModuleSiteSettings = '${spa}${settingsName}';\n`,
  );
}

// ---------------------------------------------------------------------------------------------
// The O3 versions, O3's own `openmrs assemble`, and the pinned frontend image with them in it.
// ---------------------------------------------------------------------------------------------

function must(what, command, args) {
  const ran = spawnSync(command, args, { cwd: root, encoding: 'utf8', timeout: 5 * 60_000 });
  if (ran.status !== 0) {
    throw new Error(`${what} failed:\n${ran.stdout ?? ''}${ran.stderr ?? ''}`);
  }
  return ran.stdout.trim();
}
const docker = (...args) => must(`docker ${args[0]}`, 'docker', args);

function forO3(module) {
  const out = path.join(module.work, 'o3-package');
  const mock = path.join(module.dir, 'src', 'data', 'mock');
  // Rule 30: for a mocked module the version is made for this check only.
  const mocked =
    module.pkg.o4Mocked !== undefined || (existsSync(mock) && statSync(mock).isDirectory());
  must(`module:for-o3 of ${module.name}`, process.execPath, [
    'packages/assemble/bin/o4-assemble.js',
    'for-o3',
    module.dir,
    '--out',
    out,
    ...(mocked ? ['--allow-mocked'] : []),
  ]);
  return path.join(
    out,
    readdirSync(out).find((file) => file.endsWith('.tgz')),
  );
}

function assemble(modules) {
  const dir = path.join(workDir, 'o3-assembled');
  const config = path.join(workDir, 'o3-assemble-config.json');
  const frontendModules = Object.fromEntries(
    modules.map((module) => [module.name, `file:${forO3(module)}`]),
  );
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

const removeContainer = () => {
  spawnSync('docker', ['rm', '--force', container], { encoding: 'utf8', timeout: 90_000 });
};
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  process.on(signal, () => {
    removeContainer();
    process.exit(130);
  });
}

function startFrontend(assembled, withSettings) {
  const { frontend } = parse(readFileSync(path.join(root, 'docker-compose.yml'), 'utf8')).services;
  const environment = { ...frontend.environment };
  if (withSettings) environment['SPA_CONFIG_URLS'] += `,${spa}${settingsName}`;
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
    const packed = [`${html}/${file}.br`, `${html}/${file}.gz`];
    docker('exec', '--user', 'root', container, 'rm', '-f', ...packed);
  }
  docker('cp', `${assembled}/.`, `${container}:${html}/`);
  docker('exec', '--user', 'root', container, 'chmod', '-R', 'a+rX', html);
}

// ---------------------------------------------------------------------------------------------
// One address for O3 and the backend.
// ---------------------------------------------------------------------------------------------

/** The `dist` folder of the module whose scenarios are running. */
let siteFolder;

/** A file of that folder, if the address names one. */
function fromSiteFolder(url) {
  if (siteFolder === undefined) return undefined;
  const { pathname } = new URL(url, base);
  if (!pathname.startsWith(spa)) return undefined;
  const file = path.join(siteFolder, decodeURIComponent(pathname.slice(spa.length)));
  if (!file.startsWith(siteFolder + path.sep)) return undefined;
  return existsSync(file) && statSync(file).isFile() ? file : undefined;
}

/** The address of the modules' settings that the folder's script file holds now. */
function settingsAddress() {
  const file = siteFolder === undefined ? undefined : path.join(siteFolder, addressFile);
  if (file === undefined || !existsSync(file)) return undefined;
  return /'([^']+)';/.exec(readFileSync(file, 'utf8'))?.[1];
}

const types = { '.json': 'application/json', '.js': 'application/javascript' };

/** /openmrs/spa/ goes to the frontend, every other address to the backend. */
function startGateway() {
  const server = http.createServer((request, response) => {
    const url = request.url ?? '/';
    const toFrontend = url.startsWith(spa);
    const ours = request.method === 'GET' ? fromSiteFolder(url) : undefined;
    if (ours !== undefined) {
      response.writeHead(200, {
        'content-type': types[path.extname(ours)] ?? 'application/octet-stream',
        'cache-control': 'no-cache, must-revalidate',
      });
      response.end(readFileSync(ours));
      return;
    }
    const onward = http.request(
      {
        host: toFrontend ? 'localhost' : backend.hostname,
        port: toFrontend ? frontendPort : backend.port || 80,
        method: request.method,
        path: toFrontend ? url.slice(spa.length - 1) : url,
        headers: request.headers,
      },
      (answer) => {
        const address = settingsAddress();
        const asShipped = `${spa}${settingsName}`;
        const isApp = toFrontend && (answer.headers['content-type'] ?? '').startsWith('text/html');
        if (!isApp || address === undefined || address === asShipped) {
          response.writeHead(answer.statusCode ?? 502, answer.headers);
          answer.pipe(response);
          return;
        }
        // O3's page holds the list of settings addresses it was started with. A module's own set-up
        // of its browser run gave the settings another name, so the page is told that name.
        const parts = [];
        answer.on('data', (part) => parts.push(part));
        answer.on('end', () => {
          const page = Buffer.concat(parts).toString('utf8').replaceAll(asShipped, address);
          const ofTheOldPage = ['content-length', 'etag', 'last-modified', 'transfer-encoding'];
          const headers = Object.fromEntries(
            Object.entries(answer.headers).filter(([name]) => !ofTheOldPage.includes(name)),
          );
          response.writeHead(answer.statusCode ?? 502, headers);
          response.end(page);
        });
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

async function frontendAnswers(modules) {
  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`${base}importmap.json`, { signal: AbortSignal.timeout(5_000) });
      const text = response.ok ? await response.text() : '';
      if (modules.every(({ name }) => text.includes(JSON.stringify(name)))) return;
    } catch {
      // Not up yet.
    }
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  throw new Error('the O3 frontend did not answer with the module in its import map within 60 s');
}

// ---------------------------------------------------------------------------------------------
// The scenarios.
// ---------------------------------------------------------------------------------------------

/** Runs a command with its output on ours. Not spawnSync: the gateway answers from this process. */
const running = (command, args, environment) =>
  new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: root,
      stdio: ['ignore', 'inherit', 'inherit'],
      env: {
        // Rule 18: every check and set-up is told these. The command has set the backend's three.
        O4_BACKEND_URL: backend.href,
        O4_BACKEND_USER: 'admin',
        O4_BACKEND_PASSWORD: 'Admin123',
        ...process.env,
        O4_MODULE_SITE_URL: base,
        ...environment,
      },
    });
    child.on('error', reject);
    child.on('close', (code) => resolve(code));
  });

/** Runs this repository's Playwright on a module's copy, and gives its JSON report. */
async function playwright(module, label, more) {
  const file = path.join(module.work, `${label}.json`);
  const code = await running(
    path.join(root, 'node_modules/.bin/playwright'),
    [
      'test',
      '-c',
      'scripts/module-check/playwright.config.mjs',
      '--trace',
      'off',
      // A test.only would leave the others out without a word.
      '--forbid-only',
      ...more,
    ],
    {
      O4_MODULE_COPY: module.copy,
      O4_MODULE_BROWSER_SETTINGS:
        module.browserSettings === undefined ? '' : path.join(module.copy, module.browserSettings),
      PLAYWRIGHT_JSON_OUTPUT_FILE: file,
    },
  );
  let report;
  try {
    report = readJson(file);
  } catch {
    report = undefined;
  }
  return { code, report };
}

let red = false;
const wrong = (line) => {
  red = true;
  account(line);
};

async function runScenarios(module) {
  siteFolder = module.site;
  const list = await playwright(module, 'listed', ['--list', '--reporter=json']);
  const listed = scenariosOf(list.report);
  for (const error of runnerErrors(list.report)) wrong(`${module.name}: failed, ${error}`);
  if (list.code !== 0 || listed.length === 0) {
    wrong(
      `${module.name}: failed, ${listed.length === 0 ? 'no browser scenario was found (*.scenario.ts)' : 'its browser scenarios could not be read'}, so none was run`,
    );
    return;
  }
  const { reasons, problems } = declaredNotRun(module.pkg.o4Check?.inO3?.scenariosNotRun, listed);
  for (const problem of problems) wrong(`${module.name}: failed, ${problem}`);

  const leaveOut = listed.filter(({ id }) => reasons.has(id));
  const more = ['--reporter=list,json'];
  if (leaveOut.length > 0) {
    const file = path.join(module.work, 'left-out.txt');
    writeFileSync(
      file,
      leaveOut.map((one) => `${[one.file, ...one.titles].join(' › ')}\n`).join(''),
    );
    more.push(`--test-list-invert=${file}`);
  }
  // With every scenario left out there is nothing to run, and the runner would say so in red.
  const run =
    leaveOut.length === listed.length
      ? { code: 0, report: undefined }
      : await playwright(module, 'ran', more);

  const became = whatBecame(listed, scenariosOf(run.report), reasons);
  const of = (state) => became.filter((one) => one.state === state);
  console.log('');
  for (const { name } of of('passed')) console.log(`scenarios in O3: passed: ${name}`);
  account(
    `${module.name}: ${String(listed.length)} scenarios: ${String(of('passed').length)} passed, ${String(of('failed').length)} failed, ${String(of('not run').length)} not run`,
  );
  for (const error of runnerErrors(run.report)) wrong(`${module.name}: failed, ${error}`);
  for (const { name, state, why } of became) {
    if (state === 'failed') account(`failed: ${name}: ${why}`);
    if (state === 'not run') account(`not run: ${name}: ${why}`);
  }
  if (became.some((one) => one.red)) red = true;
  if (of('passed').length === 0) {
    wrong(`${module.name}: failed, no scenario passed, so nothing was shown`);
  }
  if (run.code !== 0 && !red) {
    wrong(`${module.name}: failed, the runner ended with exit code ${String(run.code)}`);
  }
}

// ---------------------------------------------------------------------------------------------

rmSync(accountFile, { force: true });
rmSync(workDir, { recursive: true, force: true });
mkdirSync(workDir, { recursive: true });
let server;
/** The folders whose scenarios the account has not yet spoken of. */
const waiting = new Set([firstDir, ...others]);
try {
  const modules = [firstDir, ...others].map(readModule);
  if (new Set(modules.map((one) => one.name)).size !== modules.length) {
    throw new Error(`the two folders hold one and the same module, ${modules[0].name}`);
  }
  const settings = siteSettings(modules);
  for (const module of modules) layOut(module, settings);
  startFrontend(assemble(modules), settings !== undefined);
  server = await startGateway();
  await frontendAnswers(modules);
  if (modules.length > 1) {
    account(`one O3 holds ${modules.map((one) => one.name).join(' and ')}`);
  }
  // The command has run the first module's set-up. The other's is run here.
  for (const module of modules.slice(1)) {
    if (module.setUp === undefined) continue;
    const code = await running(process.execPath, [path.join(module.dir, module.setUp)], {});
    if (code !== 0) throw new Error(`the set-up of ${module.name} failed, so nothing was run`);
    account(`the set-up of ${module.name} was run`);
  }
  for (const module of modules) {
    await runScenarios(module);
    waiting.delete(module.dir);
  }
} catch (error) {
  wrong(`failed, ${String(error instanceof Error ? error.message : error)}`);
  for (const dir of waiting) wrong(`the scenarios of ${dir}: not run, for that reason`);
} finally {
  server?.close();
  server?.closeAllConnections();
  removeContainer();
}
process.exitCode = red ? 1 : 0;
