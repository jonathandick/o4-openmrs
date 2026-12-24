/* global process, console */
// The type check part of `npm run check:module` (specs/o4-modules.md, amendment 2, rule 20).
// Usage: node typecheck.mjs <copy of the module> <repo root> <work folder> <account file>
//
// The module's TypeScript files (among the files the rules read: not tests, not scenarios) are
// type-checked in strict mode with the repo's own TypeScript. Only errors in the module's own
// files count and turn the part red. An error inside O3's packages or the foundation (a file a
// module's file pulls in) is neither counted nor hidden: it is printed, and the account gives
// their number. Exit code 0 passed, 1 red.
import { spawnSync } from 'node:child_process';
import { readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const [copy, root, work, accountFile] = process.argv.slice(2);
if ([copy, root, work, accountFile].includes(undefined)) {
  console.error('usage: node typecheck.mjs <copy> <repo root> <work folder> <account file>');
  process.exit(2);
}

const tsFile = /\.[cm]?ts$|\.tsx$/;
const notRuleFile = /\.(?:test|spec|scenario)\.[^.]+$/;
const files = [];
const walk = (folder) => {
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
    const full = path.join(folder, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (tsFile.test(entry.name) && !notRuleFile.test(entry.name)) files.push(full);
  }
};
walk(copy);
files.sort();

const site = path.join(root, 'sites/reference-48/node_modules');
const config = path.join(work, 'typecheck.tsconfig.json');
writeFileSync(
  config,
  JSON.stringify(
    {
      compilerOptions: {
        strict: true,
        noEmit: true,
        target: 'ES2022',
        lib: ['ES2023', 'DOM', 'DOM.Iterable'],
        module: 'ESNext',
        moduleResolution: 'bundler',
        jsx: 'react-jsx',
        allowJs: true,
        checkJs: false,
        allowImportingTsExtensions: true,
        resolveJsonModule: true,
        esModuleInterop: true,
        skipLibCheck: false,
        types: ['node'],
        typeRoots: [path.join(root, 'node_modules/@types')],
        paths: {
          '@openmrs/esm-framework': [path.join(site, '@openmrs/esm-framework')],
          '@o4/backend': [path.join(root, 'packages/backend/src/index.ts')],
          // The two translation libraries a module's screens import are supplied by the build
          // (its shared libraries, packages/assemble/src/o4-config.ts) from the site's installed
          // packages; they are not in this repo's own install. So they are read from the site
          // too, as the framework above is.
          i18next: [path.join(site, 'i18next')],
          'react-i18next': [path.join(site, 'react-i18next')],
        },
      },
      files,
    },
    null,
    2,
  ),
);

const ran = spawnSync(
  path.join(root, 'node_modules/.bin/tsc'),
  ['-p', config, '--pretty', 'false'],
  {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 256 * 1024 * 1024,
  },
);
const lines = `${ran.stdout}${ran.stderr}`.split('\n');
const own = [];
let outside = 0;
const errorLine = /^(.+?)\((\d+),(\d+)\): error (TS\d+): /;
for (const line of lines) {
  const match = errorLine.exec(line);
  if (match?.[1] === undefined) {
    if (line.startsWith('error TS')) own.push(line);
    continue;
  }
  const file = path.resolve(root, match[1]);
  const inCopy = path.relative(copy, file);
  if (!inCopy.startsWith('..') && !inCopy.split(path.sep).includes('node_modules')) {
    own.push(
      `${inCopy.split(path.sep).join('/')}(${match[2]},${match[3]}): error ${match[4]}: ${line.slice(match[0].length)}`,
    );
  } else {
    outside += 1;
  }
}

console.log(
  `the type check read ${String(files.length)} TypeScript file${files.length === 1 ? '' : 's'} of the module, in strict mode`,
);
for (const line of own) console.log(line);
const account = [
  `the type check: ${String(files.length)} TypeScript file${files.length === 1 ? '' : 's'}, ${String(own.length)} error${own.length === 1 ? '' : 's'} in the module's own files`,
  `the type check: ${String(outside)} error${outside === 1 ? '' : 's'} inside O3's packages or the foundation, not counted`,
];
console.log(account[1]);
writeFileSync(accountFile, `${account.join('\n')}\n`);
process.exit(own.length > 0 ? 1 : 0);
