# The O4 module contract (contract 1)

This is the reader's copy of the module contract: what a module may use from the O4 foundation, what it must not do, and how it is checked. It covers contract 1 and its one amendment so far (a module's own `test-backend/` folder). It is written for someone building a module.

The authority is the code, not this page. The rules are applied by the foundation's build (`packages/assemble/src/o4-modules.ts`), and the same functions are given as a lint setting (`packages/assemble/o4-module-lint.config.mjs`). The checks of the contract itself are in `e2e/o4-modules/`. When the build refuses a module, its message ends "See the contract in specs/o4-modules.md": that is this file.

Synthetic data only, everywhere. A module's checks run against the Docker test backend in `openmrs/`, never against a public server.

## Words

- **Foundation:** this repository. It holds the build, the shell, the page switch, the checking tools and the test backend.
- **Module:** a feature as a package, in a folder of its own, anywhere on the computer: a `package.json`, a `src/routes.json` and a start file.
- **Site:** a list of modules and settings, compiled together into one application (`sites/reference-48` is one).
- **Screen:** a page of the module's own, at its own address.
- **Piece:** something a module adds to a page that is not its own: an entry in a menu, a button in the top bar, a panel. O3 calls these "extensions", and the place they go a "slot".
- **The contract:** the list below. It has a number. This foundation supports contract 1 only.

## What a module is

- A folder with a `package.json` that names the contract it was written for: `"o4Contract": 1`.
- Its screens are declared in `src/routes.json` under `o4Routes`: `"o4Routes": [{ "path": "my-module", "component": "myScreen" }]`. The screen is at `/openmrs/spa/my-module`. A screen is an ordinary React component. It has the top bar; it has O3's left menu beside it only if it asks the framework for it (`useLeftNav`), as an O3 page does.
- Its pieces are declared in `src/routes.json` under `extensions`, exactly as an O3 module declares them: `{ "name": ..., "slot": ..., "component": ... }`. `component` names something the start file exports, made with the framework's `getSyncLifecycle` or `getAsyncLifecycle`. The help menu's slot (the "?" in the top bar) is `help-menu-slot`; O3's help menu shows only when someone is logged in.
- The start file exports each `component` that `routes.json` names. A module has no start function of its own.

## Naming a module in a site

A site names a module by its folder: under `o4Packages` in the site's module list (package name to folder), or on the command line:

```bash
node packages/assemble/bin/o4-assemble.js build --site sites/reference-48 --o4-package "<name>=<module folder>"
```

The folder may be anywhere on the computer. A site that names no module is built exactly as before: same files, same build report.

When a site has at least one module, the build report (`o4-build-report.json` in the built folder) gains `o4Modules`, one entry for each module: `{ "name", "contract", "screens": [{ "path", "component" }], "pieces": [{ "name", "slots": [...], "component" }] }`. A site with no module has no such key.

## What a module may use

1. React, and react-router's own functions for links, moves and the address.
2. O3's framework through its public entry, `@openmrs/esm-framework`: settings, translations, the logged-in user and location, the patient of the chart, and O3's shared parts of the screen.
3. Carbon, the design library O3 uses, so that a module looks like the rest of the app.
4. The foundation's one function for calling the backend, `callBackend` from `@o4/backend`, **from the files of its `src/data/` folder only** (and from `test-backend/`, below).
5. Ordinary libraries of its own, pinned.

### The backend function

```ts
import { callBackend } from '@o4/backend';

const session = await callBackend('/ws/rest/v1/session');
```

- `callBackend(path, call?)` returns a promise of what the backend answered, read as JSON (nothing, for an empty answer).
- `path` is the address below the backend's own, starting with one slash, such as `/ws/rest/v1/session`. Any other address is thrown as an error before anything is sent.
- `call` may hold `method` (`GET` when left out, `POST`, `PUT`, `DELETE`), `body` (sent as JSON) and `signal` (to give the call up).
- An answer that is not a success is thrown as an error.
- The call is O3's own (`openmrsFetch`) underneath, so it goes to the same backend, with the same login, as every O3 module's.
- A module names `@o4/backend` in its `package.json` under `peerDependencies` and installs nothing. The build supplies the package, and only to a site that has a module.

## What a module must not do

Each line below is refused by the build. A refusal is made before anything is compiled, names the module, the file (from the module's folder) and the fault, one line for each file and fault, after `o4-assemble: the build FAILED`; the command ends with exit code 1 and writes nothing.

**Call the backend from anywhere but `src/data/`** (or `test-backend/`). Every other file is held to this, whatever it is called and whether or not a screen uses it. The build refuses, in such a file:

- an import of `@o4/backend` (by `import`, `export ... from`, `import()` or `require()`): "it imports @o4/backend, the foundation's function for calling the backend";
- the name `openmrsFetch` or `openmrsObservableFetch` anywhere in the program: "it uses openmrsFetch, O3's function for calling the backend";
- `fetch` used as the browser's own (bare, or through `window`, `globalThis` or `self`): "it uses fetch, the browser's function for calling a server";
- `XMLHttpRequest`, likewise: "it uses XMLHttpRequest, the browser's way of calling a server".

Each of these refusals ends "In a module only the files of src/data/ may call the backend". A word in a comment or in a text is not a use; nor is a part of something else with the same name (`cache.fetch`). A thing of the module's own that it calls `fetch` is still refused: choose another name.

**Reach into the foundation, or into the inside of O3's framework.** Refused: an import by a relative path that leaves the module's own folder (`../`); an import of `@openmrs/esm-framework/...` (anything below the public entry) or of any other `@openmrs/esm-*` package.

**Run a string as code.** Refused: `eval`; `new Function(...)` and `Function(...)`; a string handed to `setTimeout` or `setInterval`.

**Use single-spa, a router of its own, or the browser's history.** Refused: an import of `single-spa`; drawing `BrowserRouter`, `HashRouter`, `MemoryRouter`, `RouterProvider` or `createBrowserRouter` imported from `react-router` or `react-router-dom`; any `.pushState` or `.replaceState`; exporting a function called `startupApp`.

**Clinical logic that is not pure.** Clinical logic lives in `src/clinical/`, as pure functions with tests. A file in `src/clinical/` that imports `react`, `react-dom`, `react-i18next`, `react-router` or `react-router-dom`, anything under `@openmrs/` or `@o4/`, or a file of `src/data/`, is refused.

**Import from `test-backend/`.** See below.

**Name no contract, or one this foundation does not support.** Every O4 package a site names must have `o4Contract` in its `package.json`, as a number this foundation supports. Otherwise the build refuses it with the file `package.json`: "it names no o4Contract (a number). The contract numbers supported are: 1", or "it names o4Contract N, which this foundation does not support. The contract numbers supported are: 1". A module whose contract is refused is not read further until that is put right.

The refusals of the other rules (all but the backend calls and the contract number) end "See the contract in specs/o4-modules.md".

### Which files the rules read

Every script file in the module's folder (`.js`, `.jsx`, `.ts`, `.tsx`, `.mjs`, `.cjs`, `.mts`, `.cts`), except:

- anything in `node_modules`, and in folders or files whose name starts with a dot;
- the module's own tests and browser scenarios: files named `*.test.*`, `*.spec.*` or `*.scenario.*`.

Each file is read as a program, with TypeScript's own parser. Nothing is run.

### What the rules do not check, said plainly

- **The allowed list as a whole.** The build refuses the faults named above; it does not compare every import with the allowed list. An import of some other library is not refused, and nothing checks that a module's libraries are pinned.
- **An import by an absolute path.** Only a relative path that climbs out of the module's folder is refused; an import written as an absolute path (`/...`) is not.
- **A call hidden inside a library.** The rule on backend calls reads the module's own files. It does not follow a call made inside a library the module installs.
- **Tests for each clinical function.** `check:module` is red when a module has no test file at all; it does not check that each function in `src/clinical/` has one.
- **Types.** No part of the checks type-checks a module.

## A module's `test-backend/` folder

A module may have a folder named `test-backend/` directly in its own folder. It holds what the module needs from a test backend to be tried: a set-up script, and a site's settings for the module.

- **Its files may call the backend.** Every other rule still applies to them (a file there with `eval` is refused).
- **Only that place is exempt.** A folder of the same name anywhere else in the module (`src/screens/test-backend/`, say) is not.
- **Nothing in it reaches a site.** A file outside `test-backend/` that imports from it is refused, a file of `src/data/` included: "it imports <import>, a file of test-backend/, which is for checking the module and never reaches a site".

A module names what is in it for its checks, in its `package.json`:

```json
"o4Check": { "setUp": "test-backend/set-up.mjs", "siteSettings": "test-backend/site-settings.json" }
```

Both are optional. Both must name a file inside `test-backend/`. The build does not read `o4Check`; only `check:module` does.

- **The set-up script** is run by `check:module` as `node <module folder>/<setUp>`, on the computer that runs the command, against the Docker backend, after the build and before the module's browser scenarios. It is told the backend in three environment variables: `O4_BACKEND_URL` (OpenMRS's web application, `http://localhost:8080/openmrs` unless `OPENMRS_URL` is set), `O4_BACKEND_USER` and `O4_BACKEND_PASSWORD` (`admin` and `Admin123` unless `OPENMRS_USER` and `OPENMRS_PASSWORD` are set). Exit code 0 is a pass. It must be safe to run twice: the command runs it once on every run, on the same backend.
- **The site settings file** is in O3's settings-file form, keyed by the module's name: `{ "<module name>": { "<setting>": <value> } }`. The site the command builds loads the site's own settings first and then this file, so the module's values win. The file is copied into the built folder and loaded from there; nothing of it is compiled into the site's files.

Checking someone else's module means running their code: their tests, and now their set-up script, run on the computer that runs the checks.

## Checking a module

All three commands are run from a checkout of this repository, with the module's folder named. They need this repository's packages and the reference site's (`npm ci`, then `npm run site-full:install`; `check:module` runs either itself when it is missing), Node (the version in `.nvmrc`) and Docker. From fastest to slowest:

| Command                                                                                                           | What it does                                                                                                                                                                                                                                                                                                     |
| ----------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run lint:module -- <module folder>`                                                                          | The contract's rules on the module's files, in its own folder, with no site and no build. It refuses what the build refuses, because it calls the build's own functions. Exit 0 when clean, 1 with one error for each file and fault. It does not read `package.json`, so it does not check the contract number. |
| `node packages/assemble/bin/o4-assemble.js build --site sites/reference-48 --o4-package "<name>=<module folder>"` | Builds the full reference site with the module. Refuses a module that breaks the rules, as above.                                                                                                                                                                                                                |
| `npm run check:module -- <module folder>`                                                                         | All of it, below.                                                                                                                                                                                                                                                                                                |

### `check:module`

It runs these parts, and prints for each `check:module: <part>: running`, then `passed` or `RED` with the seconds it took:

1. **the rules**: the lint setting, in the module's folder;
2. **the build**: the full reference site with the module added;
3. **the set-up**: only when `o4Check` names a set-up script; after the build;
4. **the smoke test**: the foundation's smoke test (`e2e/smoke`) on that build, against the Docker backend;
5. **the module's tests**;
6. **the module's browser scenarios**.

It ends with a table of the parts and exits 0 only when every part passed, 1 otherwise. When the build is red, the smoke test and the browser scenarios are not run and count as red. When the set-up is red, the browser scenarios are not run (`not run, because the set-up is red`) and count as red; the smoke test still runs. When `o4Check` names a file outside `test-backend/`, or a file that is not there, the command says so on its error output with the module's name and the file, and builds nothing; the build counts as red. A module that names no `o4Check` gets five parts.

It starts the Docker backend if it is not running and stops it again at the end (unless `KEEP_BACKEND=1`). It serves the built site at `http://localhost:4380/openmrs/spa/`. Its work is in `check-module-work/`.

**A module's tests** are files named `*.test.js`, `*.test.jsx`, `*.test.mjs`, `*.test.ts` or `*.test.tsx`, anywhere in its folder but `node_modules`. They import `describe`, `it` and `expect` from `vitest`, and the module's own files by relative path. They run in this repository's Vitest (`scripts/module-check/vitest.config.mjs`), in Node, with no site and no backend, on a copy of the module's folder made inside this repository, so a module installs nothing. A module with no test file is red. A failing test is named by its file and names.

**A module's browser scenarios** are files named `*.scenario.js` or `*.scenario.ts`, anywhere in its folder but `node_modules`. They import `test` and `expect` from `@playwright/test`, and run in this repository's Playwright (`scripts/module-check/playwright.config.mjs`) against the built site and the Docker backend. Each starts logged in as the test backend's admin, with a location chosen; `baseURL` is the site's address, so `page.goto('my-module')` opens the module's screen. One at a time, never retried. A module with no browser scenario is red.

## The scenarios

The contract is held by these scenarios, run on a small made-up module kept outside the foundation's own packages (`harness/fixtures/o4-module-made-up`: one screen, one piece in the help menu, one data file, one clinical function, one test, one browser scenario) and on faulty copies of it. Their checks are in `e2e/o4-modules/`; `npm run check:o4-modules` runs them.

A module from outside:

1. Built into the full site by being named by its folder, the module's screen is at its address after login, with the top bar and left menu around it (its screen asks for the menu). The build report lists the module, its contract number and its screen.
2. The full site built with no module has the same build report and the same files as before modules existed.
3. Logged in, on the home page and on a patient's chart, the help menu holds the module's entry, and choosing it opens what the module declared. Logged out, it is not there.
4. The module's screen shows the logged-in user's name, which its data file read from the backend through `callBackend`.

What the build refuses:

5. A file that imports from a foundation folder by path, and one that imports from the inside of O3's framework.
6. A screen file that uses `callBackend`, one that uses `openmrsFetch`, one that calls `fetch` and one that uses `XMLHttpRequest`. The same four in a file of `src/data/` build.
7. A file with `eval`, and one with `new Function`.
8. A file in `src/clinical/` that imports React, the framework or the data folder.
9. A module with no `o4Contract`, and one with a number not supported; the message gives the numbers supported.
10. single-spa, a router of its own, and `history.pushState`.

Checking a module:

11. The lint setting, in the module's own folder with no site and no build, refuses each file of scenarios 5 to 8 and 10, and passes the module as it stands.
12. `npm run check:module -- <folder>` on the module passes, and its output names each part it ran.
13. With one of the module's tests made to fail, the command fails and names that test. The same with one of its browser scenarios, and with a file from scenario 6 added.

The `test-backend/` folder:

14. The module, with a set-up script in `test-backend/` that calls `fetch`, builds. The same file in the module's top folder, or in `src/screens/test-backend/`, is refused.
15. A screen file that imports from `test-backend/` is refused, and so is a file of `src/data/` that does.
16. A file in `test-backend/` with `eval` is refused.
17. The lint setting agrees with the build on 14 to 16.
18. `check:module` on the module with a set-up script passes, names the set-up as a part it ran, and a browser scenario that needs what the set-up added passes. Run a second time on the same backend, it passes again.
19. In that run, a browser scenario finds on the module's screen the value given in its site settings file.
20. With the set-up made to fail, the command fails, names the set-up as the red part, and reports the browser scenarios as not run.
21. With `o4Check` naming a file that is not there, or one outside `test-backend/`, the command fails and names the file.
22. The module with no `o4Check` and no `test-backend/` gives the same parts from `check:module` as before the folder existed.

## Not yet

- A module is named by its folder. Publishing modules or the foundation as packages with version numbers, and a site naming a module by version, is a later step. Until then a module's checks run from a checkout of this repository, beside the module.
- One contract number at a time.
- A module that replaces one of O3's own modules.
- The allowed list was drawn from very few modules. Each new module may show something missing from it; an addition is a change to the contract.
