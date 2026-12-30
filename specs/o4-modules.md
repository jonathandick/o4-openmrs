# The O4 module contract (contract 1)

This is the reader's copy of the module contract: what a module may use from the O4 foundation, what it must not do, and how it is checked. It covers contract 1 and its three amendments:

1. a module's own `test-backend/` folder (built);
2. the one command runs every check a module has, and type-checks it; what "pure" means in `src/clinical/`; modules that make up their data (built);
3. a module works in O3 too (built; what is left out is under "Not yet", and see "Amendment 3" below).

Amendment 4 (what the part "in O3" hands a panel, what "opened" means, the wrong-patient rule, and the texts a chart page must show) is built too. It is recorded in `docs/design/modules-in-o3-amendment-4.md` and is not yet written into this spec's text.

The project owner approved the contract on 17 Dec 2026 and its amendments on 18, 19 and 24 Dec 2026. Rule 30 was amended, and rules 32 to 34 added, with the project owner's approval on 30 Dec 2026 (`docs/design/modules-in-o3-amendment-5.md`). It is written for someone building a module.

The authority is the code, not this page. The rules are applied by the foundation's build (`packages/assemble/src/o4-modules.ts`), and the same functions are given as a lint setting (`packages/assemble/o4-module-lint.config.mjs`). The checks of the contract itself are in `e2e/o4-modules/`. When the build refuses a module, its message ends "See the contract in specs/o4-modules.md": that is this file.

Synthetic data only, everywhere. A module's checks run against the Docker test backend in `openmrs/`, never against a public server.

## Words

- **Foundation:** this repository. It holds the build, the shell, the page switch, the checking tools and the test backend.
- **Module:** a feature as a package, in a folder of its own, anywhere on the computer: a `package.json`, a `src/routes.json` and a start file.
- **Site:** a list of modules and settings, compiled together into one application (`sites/reference-48` is one).
- **Screen:** a page of the module's own, at its own address.
- **Piece:** something a module adds to a page that is not its own: an entry in a menu, a button in the top bar, a panel. O3 calls these "extensions", and the place they go a "slot".
- **The contract:** the list below. It has a number. This foundation supports contract 1 only; no amendment changed the number.
- **Mocked module:** a module that shows made-up data because the backend lacks what it needs.
- **Rule numbers.** The checks and the build's comments cite the contract's rules by number. 1 to 9 are the contract's first rules (where a module lives, what it may use, what it must not do, `src/clinical/`, the contract number, the build's refusals, pieces, the one command, a site with no module). 10 to 15 are the `test-backend/` folder. 16 to 24 are amendment 2 and 25 to 31 amendment 3; 32 to 34 were added on 30 Dec 2026, with a change to 30; those are marked where they stand below.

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

When a site has at least one module, the build report (`o4-build-report.json` in the built folder) gains `o4Modules`, one entry for each module: `{ "name", "contract", "screens": [{ "path", "component" }], "pieces": [{ "name", "slots": [...], "component" }] }`. A mocked module's entry also has `mocked` (see "A module that makes up its data"). A site with no module has no such key.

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

**Clinical logic that is not pure** (rules 4 and 21). Clinical logic lives in `src/clinical/`, as pure functions with tests. The folder stands alone, and its functions give the same answer every time. Refused, in a file of `src/clinical/` that is not a test:

- an import of anything but another file of `src/clinical/`: no library, no React or framework, nothing else of the module, an import of a type only included. This is what lets a check load the clinical rules in plain Node with nothing installed;
- reading the clock: `Date.now`, `Date()`, or `new Date()` with nothing in the brackets. `new Date(text)`, with a time handed in, is allowed. The time is given by whoever calls the function;
- chance: `Math.random`;
- the browser's own things: `window`, `document`, `localStorage`, `sessionStorage`, `indexedDB`, `navigator`, `globalThis`. A name the file declares itself is its own, so a dosing window kept in a number called `window` is not refused; nor is a property of that name.

**Made-up data that is not declared.** See "A module that makes up its data".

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
- **Types, in a site's build.** `check:module` type-checks a module; the build does not. A module nobody ran the command on can reach a site with a type error.
- **The browser, reached through something handed in.** The rule for `src/clinical/` goes by what the file's own text says.
- **Made-up data kept somewhere else.** The declaration of a mocked module is the module's own word. The build can hold it against one folder name only, and it does not check that the module's screen says its data is made up.

## A module that makes up its data

Rules 22 and 23. A module that makes up data says so, in its `package.json`, and keeps the made-up data in `src/data/mock/`:

```json
"o4Mocked": "<one sentence: what is made up>"
```

- **The declaration and the folder go together.** The build refuses a module that has `src/data/mock/` and no `o4Mocked`, and one that has `o4Mocked` and no such folder. The lint setting does not look at this: it reads one file at a time.
- **A site decides whether to take one.** The build refuses a mocked module unless the site's module list (`modules.json`) says `"allowMocked": true`; the refusal gives the module's sentence and the line to add. The default is no, so that a page of made-up records cannot reach a real site because nobody noticed.
- **The build report shows it.** The module's entry under `o4Modules` has `mocked`, holding the sentence. A module that is not mocked has no such key.

`check:module` builds with mocked modules allowed, since it tries the module and deploys nothing, and says at the end that the module is mocked.

## A module's `test-backend/` folder

A module may have a folder named `test-backend/` directly in its own folder. It holds what the module needs from a test backend to be tried: a set-up script, and a site's settings for the module.

- **Its files may call the backend.** Every other rule still applies to them (a file there with `eval` is refused).
- **Only that place is exempt.** A folder of the same name anywhere else in the module (`src/screens/test-backend/`, say) is not.
- **Nothing in it reaches a site.** A file outside `test-backend/` that imports from it is refused, a file of `src/data/` included: "it imports <import>, a file of test-backend/, which is for checking the module and never reaches a site".

A module names what is in it for its checks, in its `package.json`:

```json
"o4Check": { "setUp": "test-backend/set-up.mjs", "siteSettings": "test-backend/site-settings.json" }
```

Both are optional. Both must name a file inside `test-backend/`. The build does not read `o4Check`; only `check:module` does. (`o4Check` may also name the module's own browser settings; that file may be anywhere in the module. See "Checking a module".)

- **The set-up script** is run by `check:module` as `node <module folder>/<setUp>`, on the computer that runs the command, against the Docker backend, after the build and before the module's browser scenarios. It is told the backend and the site in environment variables, the same ones every other check is given ("What every check is told", below). Exit code 0 is a pass. It must be safe to run twice: the command runs it once on every run, on the same backend.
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
6. **the type check**: only when the module has a TypeScript file among the files the rules read (rule 20);
7. **the module's browser scenarios**;
8. **in O3** (rule 30): the module's O3 version, added to the standard O3 frontend, and each page, piece and workspace it declares opened there; not for a module that declares `o4Only`. A page whose address has a changing part, or is a pattern, is not opened: the account says so with the reason, and the part may still pass;
9. **the scenarios in O3**: only with `--scenarios-in-o3`, and not for a module that declares `o4Only` (rules 30 and 32 to 34).

It ends with a table of the parts and exits 0 only when every part passed, 1 otherwise. When the build is red, the parts that need it (3, 4, and 7 to 9) are not run, and those the module would have had count as red. When the set-up is red, the browser scenarios and the parts in O3 are not run (`not run, because the set-up is red`) and count as red; the smoke test still runs. When `o4Check` names a file outside `test-backend/`, or a file that is not there, the command says so on its error output with the module's name and the file, and builds nothing; the build counts as red. When `o4Only` is declared and is not a sentence, the command is red before anything is built. A module with no `o4Check` and no TypeScript file gets six parts: the five it had before amendment 3 (rules 15 and 24), and "in O3". With `o4Only` declared it gets the five.

It starts the Docker backend if it is not running and stops it again at the end (unless `KEEP_BACKEND=1`). It serves the built site at `http://localhost:4380/openmrs/spa/`, and for parts 8 and 9 O3 at `http://localhost:4381/openmrs/spa/`; in part 9 `O4_MODULE_SITE_URL` (below) holds that second address. Its work is in `check-module-work/`.

**What every check is told** (rule 18). The set-up, the smoke test and the browser scenarios are given the same environment variables, and a module's checks read these names and none of their own:

| Name                  | What it holds                                                                                              |
| --------------------- | ---------------------------------------------------------------------------------------------------------- |
| `O4_MODULE_SITE_URL`  | The site, ending `/openmrs/spa/`: `http://localhost:4380/openmrs/spa/`.                                    |
| `O4_BACKEND_URL`      | OpenMRS's web application, ending `/openmrs`: `http://localhost:8080/openmrs` unless `OPENMRS_URL` is set. |
| `O4_BACKEND_USER`     | `admin` unless `OPENMRS_USER` is set.                                                                      |
| `O4_BACKEND_PASSWORD` | `Admin123` unless `OPENMRS_PASSWORD` is set.                                                               |

**A module's tests** (rule 16) are its files named `*.test.*` or `*.spec.*`, anywhere in its folder but `node_modules`. Each is run by the runner it is written for, which is read from the file: one that imports `vitest` goes to this repository's Vitest (`scripts/module-check/vitest.config.mjs`), one that imports `node:test` to Node's own runner. They run with no site and no backend, on a copy of the module's folder made inside this repository, so a module installs nothing. A module with no test file is red. A failing test is named. **A file that neither runner takes, or that holds no test, is not passed over:** the part is red, and the file is named with the words `not run` and the reason.

**The type check** (rule 20) runs this repository's TypeScript in strict mode over the module's TypeScript files (`scripts/module-check/typecheck.mjs`). Only errors in the module's own files make it red. Errors inside O3's packages or the foundation are not the module's; their number is given and not counted. The module's check files are not type-checked. A site's build does not type-check at all: a type error is a warning that a mistake is likely, and a build should not start to refuse a module because the type checker has a newer version.

**A module's browser scenarios** are files named `*.scenario.js` or `*.scenario.ts`, anywhere in its folder but `node_modules`. They import `test` and `expect` from `@playwright/test`, and run in this repository's Playwright (`scripts/module-check/playwright.config.mjs`) against the built site and the Docker backend. Each starts logged in as the test backend's admin, with a location chosen; `baseURL` is the site's address, so `page.goto('my-module')` opens the module's screen. One at a time, never retried. A module with no browser scenario is red.

**A module's own browser settings** (rule 17). `"o4Check": { "browserSettings": "<file>" }` names a Playwright settings file of the module. Its `use` (screen size, time zone, language), `timeout`, `expect` and `globalSetup` (its own way of logging in) win over the foundation's; what it leaves out stays as the foundation has it. A named file that is not there is red before anything is built.

**The account** (rule 19). After the table, the output ends with an account of the module: for each part, how many files and tests ran and passed; every check file that was not run, with the reason; each kind of check the module does not have; whose browser settings were used; for "in O3", each page, piece and workspace the module declares, as `opened`, `failed` or `not opened`, the last two with the reason; with `--scenarios-in-o3`, how many scenarios passed, failed and did not run in O3, and each that failed or did not run, with the reason; for a module that declares `o4Only`, that neither was run, with its sentence; and whether the module is mocked, with its sentence. A part is `passed` only when everything in it ran and passed. Nothing that was not run is called passed. For example:

```text
the module's tests: 2 files, 5 tests: Vitest 1 file, 3 tests; Node's own runner 1 file, 2 tests; 5 passed
the type check: not run, because the module has no TypeScript file
in O3: opened the page made-up-module
scenarios in O3: @o4-fixtures/made-up-module: 5 scenarios: 2 passed, 1 failed, 2 not run
mocked: no (the module declares no o4Mocked)
```

## Amendment 3: a module works in O3 too

**Agreed on 24 Dec 2026 and built on 25 Dec 2026.** `npm run module:for-o3` makes a module's O3 version (`packages/assemble/src/for-o3.ts`), and `check:module` has the part "in O3" (`scripts/module-check/in-o3.mjs`). The checks of scenarios 43 to 55 are run by `npm run check:o4-modules`; none is pending (`e2e/o4-modules/pending.json` is empty). What is not built is under "Not yet". How it is built is in `docs/design/modules-in-o3.md`.

The promise: a module written for this contract can be used by an O3 distribution, with no change to the module. O4 is not a fork, and a site should be able to take a module without deciding anything about O4. In a trial on 23 Dec 2026, with O3's framework and tools at 11.0.0, O3's own published frontend (3.8.0) and the Docker backend, all 15 modules then written ran in standard O3 after a small conversion made by a script; no module's own file was edited. What had to be converted: O3 does not know `o4Routes`, so a module's own page was blank there; and O3 gives a page no router, so a page that uses react-router's functions failed until the converted start file supplied one.

What O4 must do:

- **25. A module works in O3 with no change to its files,** unless it says why it cannot: `"o4Only": "<one sentence>"` in its `package.json`. It is a promise for every module, not something each one asks for.
- **26. One command makes a module's O3 version:** `npm run module:for-o3 -- <folder> --out <folder>`. It applies the contract's rules first and stops if any is broken. It writes a package file that O3's own `openmrs assemble` takes, and nothing in the module's folder.
- **27. The O3 version has everything the module declares:** its pages at the same addresses, its pieces, settings and translations. A page may use what a module may use, react-router included.
- **28. It stands alone and says what it is for.** It asks an O3 site for no package of the foundation (`@o4/backend` is compiled in), and names the framework version it was made for: 11, the version the foundation is pinned to. Versions 9 and 10 are untried and not promised; versions before 9 lack functions the modules use. Nothing from `test-backend/` and no check file is in it.
- **29. A mocked module gets no O3 version** unless the command is given `--allow-mocked`; then its version number ends in `-mocked`. O3 has nothing like `allowMocked`: once such a package exists, only its name and its screen say what it is.
- **30. The one command checks it.** `check:module` gains a part, "in O3": it makes the O3 version, adds it to standard O3 against the Docker backend, runs the module's set-up, and opens each page and piece, which must draw with no error and read their data. The module's own browser scenarios are not run a second time in O3, unless the option below is given. For a mocked module it makes the version for this check only. For a module that declares `o4Only` the part is not run, and the account gives the module's reason.
  - **The option, off unless it is given** (built): with `npm run check:module -- <folder> --scenarios-in-o3` the module's own browser scenarios, unedited, are also run inside the same unchanged O3 as the part "in O3" uses. This is a separate part, "the scenarios in O3", and it is red when any of them fails.
  - **With a second module:** `--with <other folder>`, given as well, adds that module to the same O3, and both modules' scenarios are run there.
  - **What it costs,** as measured on 29 Dec 2026: about a minute more for a module of 20 to 23 scenarios, and about nine minutes more for the largest, which has 85.
- **31. What the contract allows, O3 can do.** Anything added to the list of what a module may use says how it works in O3, or that a module using it must declare `o4Only`.
- **32. A scenario that cannot run in O3 is declared, with the reason** (built). In the module's `package.json`, by the scenario's title: `"o4Check": { "inO3": { "scenariosNotRun": { "<the scenario's title>": "<one sentence: why it cannot run in O3>" } } }`. Such a scenario is reported `not run` with the module's reason, and is never counted as passed. A reason is required: without one the part is red. No real module uses this yet; only the checks' made-up module has tried it.
- **33. `--with` goes only with `--scenarios-in-o3`** (built). Without that option the command refuses it, and runs nothing.
- **34. The option does not set `o4Only` aside** (built). When the module being checked declares `o4Only`, its scenarios are not run in O3, and the account says `not run` with the module's reason.

What it gives up: something only O4 can offer costs a module its O3 sites, or is left out; a button that works in O4 and fails only in O3 would not be caught, unless the command is given `--scenarios-in-o3` and one of the module's scenarios uses that button; and the rules are applied when the O3 version is made, not again by an O3 site's build. O4's own build does not change: it is still one build, with nothing loaded or joined at run time. The O3 version of a module is loaded at run time by O3, because that is how O3 works.

Not in it: publishing O3 versions to a package registry; O3 sites on other framework versions; O4's own forms engine in O3. Not known: whether a site's own O3 set-up differs from the reference one in a way that matters, and whether Carbon's styles hold inside a converted module (no module imported it when this was tried).

What a green of the part "the scenarios in O3" shows: in one O3 release (reference application 3.8.0, the one `docker-compose.yml` pins), with made-up data, the module's scenarios pass as they do in O4. A scenario looks, as a rule, at one patient, as the module sets it up, and is signed in as the administrator. The module is alone in that O3, beside O3's own modules, unless it is paired with `--with`. What it does not show: another O3 release, a site's own O3 set-up or data, a user with fewer privileges, or two modules writing to one chart. Pairs have been tried so far only where no scenario looks at a chart that both modules write to.

Nothing here is made or endorsed by OpenMRS.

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

Amendment 2, the command runs what the module has:

23. With a second test file, written for Node's own runner (`checks/age.test.mts`), the command passes and says that two files ran and how many tests each runner ran.
24. With that test made to fail, the command fails and names the test.
25. A check file that cannot be run is not passed over: with `checks/other.test.js` written for neither runner, with `checks/other.spec.js`, or with a file for Node's runner that holds no test, the command is red, names the file and says it was not run.
26. With a browser settings file that sets a time zone, and a scenario that passes only in that time zone and reaches the site by `O4_MODULE_SITE_URL`, the command passes. With `browserSettings` naming a file that is not there, it is red before anything is built, and names the file.
27. In that run, the set-up script and a browser scenario each reach the backend by joining `/ws/rest/v1/session` to `O4_BACKEND_URL` as given, and each is answered as the logged-in admin.
28. The output on the made-up module ends with the account: for each part the files and tests run; that there is no type check because the module has no TypeScript file; that it is not mocked. The lines that name the parts are what they were before.

The type check:

29. A TypeScript module with no error passes, and the output names the type check. Its screen uses O3's framework; the errors inside O3's own files do not turn the part red, and the account gives their number.
30. A module with no TypeScript file has no such part.
31. With a number handed to a function of the module's that takes text, the command fails, names the type check as the red part, and gives the file and the line.

The clinical folder stands alone:

32. A file in `src/clinical/` that imports a date library, and one that imports Carbon, are each refused.
33. One that imports a file of the module outside `src/clinical/`, and one that imports only a type from it, are each refused.
34. Files of `src/clinical/` that import each other and nothing else build. A test file there that imports a library builds.
35. A file that calls `Date.now()`, one that calls `new Date()` with nothing in the brackets, and one that calls `Math.random()` are each refused. One that calls `new Date(text)` builds.
36. A file that reads `window.sessionStorage`, one that reads `document`, and one that reads `localStorage` are each refused. A file with a number of its own called `window` builds.
37. The lint setting agrees with the build on 32 to 36.

A mocked module:

38. The mocked copy builds at a site that allows mocked modules, and its entry in the build report holds `mocked` with the sentence.
39. At a site that has not said yes it is refused; the message names the module, says it is mocked, and says what to add.
40. A module with `src/data/mock/` and no `o4Mocked` is refused, and so is one with `o4Mocked` and no such folder.
41. The made-up module as it stands builds at a site that does not allow mocked modules, and its entry in the build report is what it was.
42. The command on the mocked copy passes, and its account says the module is mocked and gives the sentence.

Amendment 3, a module works in O3 too (all built, and checked by `npm run check:o4-modules`; the checks lettered 52a to 52j and 53a to 53s, and those of amendment 4, look closer at the part "in O3": `e2e/o4-modules/README.md`; "in O3" means in the pinned standard O3 frontend, with the module's O3 version added, against the Docker backend):

43. In O3, logged in, the made-up module's address shows its heading and the logged-in user's name, read from the backend.
44. In O3, the help menu holds its entry, and choosing it opens the module's page.
45. A copy with a page at an address with a changing part, using react-router's functions, shows that part in O3; its link to another such address shows the other.
46. In O3, a value given in the site's settings file shows on the module's screen.
47. `openmrs assemble`, given the package file, puts the module in the import map and the routes registry it writes, and exits 0.
48. After the command, every file in the module's folder is as it was, and no file has been added.
49. The package file names no package of the foundation among what it needs, names the framework version, and holds no file from `test-backend/` and no check file.
50. A copy whose screen calls the backend gets no O3 version; the message names the file and the fault, as the build's does, and no package is written.
51. A copy that declares `o4Mocked` gets no O3 version, and the message says what to add. With `--allow-mocked` one is made, and its version number ends in `-mocked`.
52. `check:module` on the made-up module passes, and its output and account name the part "in O3" and what it opened.
53. With a copy whose page draws in O4 and fails in O3, the command fails and names the page.
54. With `o4Only` declared, the part is not run, the account gives the reason, and the other parts are as before. With `o4Only` declared and empty, the command is red.
55. The full site built with the made-up module has the same files as before amendment 3.

## The planted faults

A check that has never gone red proves little. For each fault below, the build or the command is made wrong on purpose, and the scenario named must go red. `harness/plant-o4-modules-build-fault.sh <number>` does it for faults 1 to 4 and 6 to 17; fault 5 is a faulty module, tried in every run. Each of these was shown red in Dec 2026. On 24 Dec 2026 the patches of faults 1, 4, 8, 9 and 12 no longer fit the code they change and have to be made again before those faults can be planted. Faults 18 to 24 belong to amendment 3; `harness/plant-modules-in-o3-fault.sh <number>` plants them. Each was shown red on 25 Dec 2026, by the scenario named here (`docs/trials/modules-in-o3-planted-faults.md`, and `-2.md`). The code has changed since; on 30 Dec 2026 their patches still fit it, and they were not planted again.

1. The rules are applied only to a module whose folder is inside this repository. (5 to 10)
2. Whether a file may call the backend is decided by its name, not its place. (6)
3. The contract number is read and any number accepted. (9)
4. The module's tests are run and their result not counted. (13)
5. A module's entry in the help menu is drawn on the home page only. (3)
6. A folder named `test-backend` is exempt wherever it is. (14)
7. An import from `test-backend/` is not refused. (15)
8. The set-up is run and how it ended is ignored. (20)
9. The module's site settings are built in and never loaded. (19)
10. The tests for Node's runner are run and how they ended is ignored. (24)
11. A check file no runner takes is left out without a word. (25)
12. The module's browser settings are read, and the foundation's used all the same. (26)
13. The type check runs and its result is not counted. (31)
14. The rule for `src/clinical/` goes by a list of libraries it knows, so another passes. (32)
15. The browser's things are refused by the word alone, so a number called `window` is refused. (36)
16. A site's setting on mocked modules is read and never applied. (39)
17. The build report leaves `mocked` out. (38)
18. The converted `routes.json` leaves the pages out. (43)
19. The converted start file supplies no router. (45)
20. The rules are not applied before the O3 version is made. (50)
21. `--allow-mocked` is taken as given whether or not it is. (51)
22. The "in O3" part runs and its result is not counted. (53)
23. `@o4/backend` is left as something the site must supply. (49)
24. The part calls a page drawn when O3 shows its own error message in the page's place. (53)

## Built, not yet ruled on

The command does these things today. The project owner has not ruled on them, so they are not rules, and any of them may change. The first seven belong to the part "the scenarios in O3" (rule 30).

- **Two modules whose settings disagree are refused.** With `--with`, when the two modules' site settings files give different values for the same key, the part is red, names the module and the key, and runs no scenario of either.
- **The same module named twice is refused.** It is judged by the name in `package.json`, not by the folder: two folders that hold modules of one name are refused too.
- **A second module that declares `o4Only` stops both.** The part is red, and the first module's scenarios are not run either.
- **A `failed:` line does not name the module.** It gives the scenario's title and file. With two modules, the reader knows whose it is only by the line with that module's counts, above it.
- **The part is red for more than a failed scenario.** It is also red when a scenario did not run and no reason is given, when no scenario passed, when one is marked to run alone (`test.only`), and when a declaration (rule 32) names no scenario of the module. Each of these is checked.
- **A scenario that skips itself with a reason of its own** (`test.skip`) is reported `not run` with that reason, and leaves the part green. That it is reported so is checked; that the part stays green is not.
- **A first module that declares `o4Only` stops the second too, without a word.** With `--with`, no scenario of the second module is run either, and the output does not say so.
- **The time budget of `check:o4-modules`.** The command prints a budget of 900 s and now takes about 4,200 s. The budget is printed, not enforced. On 27 Dec 2026 the project owner decided that it is not a gate for now; what it should be has not been decided.

## Not yet

- Of amendment 3: opening in O3 a page whose address has a changing part or is a pattern (it is reported `not opened`); opening a module's `modals` (the account does not name them); opening a workspace declared under O3's older key, `workspaces` (the account names it `not opened`, and the part is red); and an O3 version of a module that imports a stylesheet (`module:for-o3` compiles scripts and JSON only).
- A band, drawn by the foundation, on every screen of a mocked module; and a module that is partly mocked saying which screens.
- A module is named by its folder. Publishing modules or the foundation as packages with version numbers, and a site naming a module by version, is a later step. Until then a module's checks run from a checkout of this repository, beside the module.
- One contract number at a time.
- A module that replaces one of O3's own modules.
- The allowed list was drawn from very few modules. Each new module may show something missing from it; an addition is a change to the contract.
