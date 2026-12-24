/* global process, console */
// The module's tests part of `npm run check:module` (specs/o4-modules.md, amendment 2, rules 16
// and 19). Usage: node tests.mjs <copy of the module> <repo root> <account file>
//
// A check file is any file of the module the rules leave out because of its name: `*.test.*` or
// `*.spec.*` (a `*.scenario.*` file is a browser scenario, run by Playwright, not here). Each is
// run by the runner it is written for, read from the file: one that imports `vitest` goes to
// Vitest, one that imports `node:test` to Node's own runner. A file that no runner takes, or that
// holds no test, is not run: it is named, and the part is red. The account file is given the
// lines the command's end account holds for this part.
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const [copy, root, accountFile] = process.argv.slice(2);
if (copy === undefined || root === undefined || accountFile === undefined) {
  console.error('usage: node tests.mjs <copy of the module> <repo root> <account file>');
  process.exit(2);
}

const scriptFile = /\.(?:[cm]?[jt]s|[jt]sx)$/;
const checkFile = /\.(?:test|spec)\.[^.]+$/;
const found = [];
const walk = (folder) => {
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
    const full = path.join(folder, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (scriptFile.test(entry.name) && checkFile.test(entry.name)) {
      found.push(path.relative(copy, full).split(path.sep).join('/'));
    }
  }
};
walk(copy);
found.sort();

const imports = (text, name) =>
  new RegExp(`(?:from|import|require\\()\\s*\\(?\\s*['"]${name.replace(':', '\\:')}['"]`).test(
    text,
  );

const vitestFiles = [];
const nodeFiles = [];
const notRun = [];
for (const file of found) {
  const text = readFileSync(path.join(copy, file), 'utf8');
  if (imports(text, 'vitest')) vitestFiles.push(file);
  else if (imports(text, 'node:test')) nodeFiles.push(file);
  else {
    notRun.push([
      file,
      "written for neither runner (it imports neither 'vitest' nor 'node:test'), so no runner takes it",
    ]);
  }
}

let vitestTests = 0;
let vitestPassed = 0;
let failed = false;
const vitestRan = [];

if (vitestFiles.length > 0) {
  const jsonFile = path.join(copy, '..', 'vitest-result.json');
  rmSync(jsonFile, { force: true });
  const ran = spawnSync(
    path.join(root, 'node_modules/.bin/vitest'),
    [
      'run',
      '--root',
      copy,
      '--config',
      path.join(root, 'scripts/module-check/vitest.config.mjs'),
      '--reporter=default',
      '--reporter=json',
      `--outputFile.json=${jsonFile}`,
      ...vitestFiles,
    ],
    { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
  );
  process.stdout.write(ran.stdout);
  process.stderr.write(ran.stderr);
  if (ran.status !== 0) failed = true;
  let result;
  try {
    result = JSON.parse(readFileSync(jsonFile, 'utf8'));
  } catch {
    result = undefined;
  }
  const byFile = new Map();
  for (const one of result?.testResults ?? []) {
    const rel = path.relative(copy, one.name).split(path.sep).join('/');
    byFile.set(rel, one.assertionResults?.length ?? 0);
  }
  for (const file of vitestFiles) {
    const n = byFile.get(file) ?? 0;
    if (n === 0) {
      notRun.push([file, 'it holds no test that Vitest could run']);
    } else {
      vitestRan.push(file);
      vitestTests += n;
    }
  }
  vitestPassed = result?.numPassedTests ?? 0;
}

let nodeTests = 0;
let nodePassed = 0;
const nodeRan = [];
for (const file of nodeFiles) {
  const ran = spawnSync(process.execPath, ['--test', '--test-reporter=spec', file], {
    cwd: copy,
    encoding: 'utf8',
    // No colour codes in what is read (a caller may force colour).
    env: { ...process.env, FORCE_COLOR: '0', NO_COLOR: '1' },
  });
  process.stdout.write(ran.stdout);
  process.stderr.write(ran.stderr);
  const plain = ran.stdout;
  const count = (word) => Number(new RegExp(`ℹ ${word} (\\d+)`).exec(plain)?.[1] ?? 0);
  // Node's runner counts a file that declares no test as one test of its own, named by the file.
  const base = path.basename(file).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const asOneTest = new RegExp(`^[✔✖] (?:\\S*/)?${base}`, 'm').test(plain) && count('tests') === 1;
  const tests = asOneTest ? 0 : count('tests');
  if (ran.status !== 0) failed = true;
  if (tests === 0) {
    notRun.push([file, "it holds no test that Node's own runner could run"]);
    continue;
  }
  nodeRan.push(file);
  nodeTests += tests;
  nodePassed += count('pass');
}

const plural = (n, word) => `${String(n)} ${word}${n === 1 ? '' : 's'}`;
const ranFiles = vitestRan.length + nodeRan.length;
const ranTests = vitestTests + nodeTests;
const passed = vitestPassed + nodePassed;

const account = [];
const summary = `the module's tests: ${plural(ranFiles, 'file')}, ${plural(ranTests, 'test')}: Vitest ${plural(vitestRan.length, 'file')}, ${plural(vitestTests, 'test')}; Node's own runner ${plural(nodeRan.length, 'file')}, ${plural(nodeTests, 'test')}; ${String(passed)} passed`;
account.push(summary);
for (const [file, why] of notRun) account.push(`${file}: not run, ${why}`);

console.log('');
console.log(summary);
for (const [file, why] of notRun) console.log(`${file}: not run, ${why}`);

writeFileSync(accountFile, `${account.join('\n')}\n`);

let code = 0;
if (failed) code = 1;
if (notRun.length > 0) code = 1;
if (found.length === 0) {
  console.log(
    "the module has no check file (*.test.* or *.spec.*): the module's tests have nothing to run",
  );
  code = 1;
}
process.exit(code);
