# A module works in O3 too: how

For amendment 3 of `specs/o4-modules.md` (rules 25 to 31, scenarios 43 to 55). Written on 25 Dec 2026 with the first slice. The slice makes 14 of the 19 pending checks pass; the part "in O3" of `check:module` (scenarios 52 to 54) is not built, and the brief at the end is for whoever builds it.

Nothing here is made or endorsed by OpenMRS.

## In short

One command turns one O4 module's folder into one package file that a running O3 loads as it loads any of its own modules:

```sh
npm run module:for-o3 -- <module folder> --out <folder> [--allow-mocked]
```

It applies the contract's rules, writes a small start file and a `routes.json` in O3's form in a work folder, compiles them with the module's own files into the kind of script O3 loads, and packs the result. The module's author writes nothing for O3 and the module's folder is not touched.

## Where the line runs

- **In O4:** one build for a site, and nothing loaded or joined at run time. This does not change. The site build (`build.ts`) does not import the new file (`packages/assemble/src/for-o3.ts`), and nothing the command makes goes into an O4 site. Scenario 55 holds that the full site's files are the same.
- **In O3:** the package the command makes is joined at run time, by O3. The O3 app reads its import map, loads the module's script, hands it the libraries the app shares, and asks it for its start file. That is O3's own way of loading every module, and it is the point of the amendment: an O3 site takes the module without deciding anything about O4.

So "nothing joined at run time" is a rule about O4 sites. The O3 version of a module is a second thing made from the same source, for another kind of site.

## What O3 loads, as read in O3's own tools

Read on 25 Dec 2026 in the packages the full site installs (version 11.0.0 of O3's tools and framework), not from memory:

- **A module is a Module Federation container.** O3's module build settings (`@openmrs/rspack-config`) give the container the module's name with `@`, `/` and `-` turned into `_`, as a variable on the page, in the file the package's `browser` field names. It exposes one thing, `./start`: the module's start file. The libraries the module lists as peer dependencies are shared with the app.
- **A `routes.json` beside that script** names pages (`component`, and `route` or `routeRegex`) and pieces (`extensions`). A `route` is a start of an address; it may hold a changing part (`:name`).
- **`openmrs assemble`** takes a packed npm package (`.tgz`, everything under `package/`), reads `browser` (else `module`, else `main`) to find the script, copies that file's folder, and reads the `routes.json` in it. It writes the import map and the routes registry. It refuses a version that is not a valid version number.
- **A page gets no router.** O3 mounts a page's component when the address starts with its route, and that is all.

## What is built, from what

| Made                              | From                                                                                                                                                                         |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The start file of the O3 version  | Written by the command. It exports everything the module's own start file exports, and one page for each entry of `o4Routes`.                                                |
| Each page                         | The module's own component, inside a router of react-router that knows the page's one address, handed to O3 by the framework's `getSyncLifecycle` under the module's name.   |
| `dist/routes.json`                | The module's `src/routes.json` without `o4Routes`, with those pages under `pages`, each `route` the same address.                                                            |
| `dist/<name>.js` and its parts    | The start file and the module's files, compiled as a Module Federation container named as O3 names it. `@o4/backend` is compiled in.                                         |
| `package.json`                    | The module's name; its version (ending in `-mocked` for a mocked module); `browser`; what the O3 site must supply; `o4`, which records the contract and the framework major. |
| `<name>-<version>.tgz` in `--out` | `npm pack` of the above.                                                                                                                                                     |

The work folder is a temporary one outside the module and outside the repository, and is removed.

## What the module's author writes

Nothing for O3. A module that follows the contract already has what is needed: `o4Routes` and `extensions` in `src/routes.json`, a start file that exports what those name, its settings declared when the start file is loaded, `importTranslation`, and peer dependencies that say what the site supplies.

Two things an author may do: declare `"o4Only": "<one sentence>"` when the module cannot work in O3, and name `react-router-dom` among the peer dependencies when a page uses it (as the contract already asks).

## What it leans on in O3

- The app loading modules by the container's two functions (`init`, `get`) from its import map. This has been O3's way for years; the container the command makes carries its own small loading code and asks the app for nothing else.
- The app sharing `react`, `react-router-dom`, `@openmrs/esm-framework` and whatever else the module lists as supplied by the site (`react-i18next`, for the made-up module).
- From the framework: `getSyncLifecycle`, `openmrsFetch` (inside `@o4/backend`), `window.getOpenmrsSpaBase()`, and whatever the module itself uses. Versions before 9 lack functions the modules use; 9 and 10 are untried.
- A site's settings file in O3's own form, keyed by the module's name: `{ "<module name>": { "<setting>": <value> } }`. It is the form the O4 site build already takes.

## The choices, with their reasons

1. **A written start file, not a changed module.** The two things O3 lacks (it does not know `o4Routes`; it gives a page no router) are supplied around the module. The module's files are compiled as they are, so rule 25 holds by construction, and scenario 48 checks it.
2. **One page per `o4Routes` entry, each with its own router and its one address.** O3 mounts a page whenever the address starts with its route, so the page of `made-up-module` is also mounted at `made-up-module/places/first-place`. Its router knows only its own address and draws nothing there, which is what O4's shell does with the same table. The alternative, one page with all the addresses, would have hidden which page is which from O3's routes registry.
3. **The Rspack the full site installs, with its plain Module Federation plugin** (`container.ModuleFederationPluginV1`). It is the bundler O3's own tools pin and the O4 build already drives, so no new tool is added. O3's own build settings were not used whole, for three reasons: they need a module laid out and installed as an O3 module; they include a type checker, which must not turn this red (the type check is its own part of `check:module`); and at version 11 they make a container that needs the app to publish Module Federation's run-time code on the page, which ties the package to recent O3 apps. The plain plugin makes a container that stands alone.
4. **Shared libraries are not compiled in** (`import: false`). O3's own settings compile a spare copy of each shared library into every module, for an app that does not share it. Left out here: the package stays small (three script files for the made-up module, made in about a second), and a library the O3 app does not share fails loudly when the module loads, where the "in O3" part will see it. The price: a module that lists a library O3 does not share does not load in O3.
5. **Libraries are looked up in the full site's installed packages only,** never in the folders above the module, as the site build does. A module needs nothing installed.
6. **The rules are applied by the site build's own functions** (`contractProblems`, `backendCallProblems`, `ruleProblems`, `mockedProblems`), so a refusal reads as the build's does. They are applied when the O3 version is made, and not again by an O3 site's build (the amendment says so).
7. **`npm pack` makes the package file,** so it is what npm itself would make. `files` holds `dist` only: nothing of `test-backend/`, no check file and no source file is in it. No source map is made.
8. **The framework version is written as `11.x`,** from the major of the framework the full site pins, whatever the module's own package.json says. It takes 11.0.0 and takes neither 10 nor 12.
9. **A module that declares `o4Only` is refused by the command,** with its sentence. No scenario asks this; refusing seemed the plain reading of rule 25.

## What is not settled

- **The part "in O3" of `check:module`** (rule 30): not built. See the brief.
- **How a page with a changing part is opened by that part.** `made-up-module/places/:place` has no address to open until something gives `:place` a value. Rule 30 says each page is opened; it does not say with what. A decision for the project owner.
- **How a piece is "opened" in general.** A help menu entry is reached by a click; an entry in a patient's chart needs a patient. The checks ask only that the account names the piece.
- **Styles.** The command compiles scripts and JSON only. A module that imports a `.css` or `.scss` file gets a compile error, which the command reports. Whether Carbon's styles hold inside a converted module is the amendment's own open question; no module tried imports them.
- **Translations** are carried (the start file exports `importTranslation`), and no check shows it: the made-up module's English texts are its defaults.
- **Spare copies of shared libraries** (choice 4) may be wanted for O3 sites that share less than the reference one.
- **A module with O3 pages of its own** (`pages` in its `routes.json`) keeps them, before the made ones. Untried.
- **Source maps** for the O3 version: none today.
- **The spec's text** still says the amendment is not built; it is the project owner's to change.

## The builder's interface, as built

1. `npm run module:for-o3 -- <folder> --out <folder> [--allow-mocked]` is `o4-assemble for-o3`. Exit code 0 and one line naming the package file; else exit code 1, with one line for each problem, in the build's form (`<module name>: <file>: <what is wrong>`). `--site <dir>` names another site whose installed tools are used; the default is `sites/reference-48`, which must be installed (`npm run site-full:install`).
2. The package file is `<out>/<name>-<version>.tgz`. A refused module leaves none: the rules are applied before anything is written.
3. Mocked: without `--allow-mocked` the line says the module is mocked, gives its sentence and names the option. With it, the version ends in `-mocked`, and `description` and `o4.mocked` carry the sentence.
4. The pages' names in the start file are `o4PageInO3_0`, `o4PageInO3_1` and so on, in the order of `o4Routes`.

## Brief for the rest: the five pending checks

All five are in `e2e/o4-modules/command/in-o3.scenario.ts` and need the Docker backend. Run one with `npx playwright test -c e2e/o4-modules/playwright.config.ts --trace off --project command -g " 52\. "`. What the checks read is in the checks' README, "For the builder of amendment 3", points 7 to 10.

What must exist, in this order:

1. **A script that opens a module in O3** (new: `scripts/module-check/in-o3.mjs`, with Playwright, which `check:module` already uses). Given a module folder it: makes the O3 version (with `--allow-mocked` for a mocked module, for this check only); runs O3's `openmrs assemble` on it; starts the frontend image that `docker-compose.yml` pins, on a port of its own (not 4374 or 4375, which the checks use); joins the two entries to the image's import map and routes registry, and removes the packed copies of those two files (`.br`, `.gz`), which the image would serve first; serves the frontend and the backend on one address, since the gateway image does not start where there is no IPv6; logs in; opens each page and looks for each piece; and removes the container at the end, also when interrupted. It must not import the checks' support files; `e2e/o4-modules/support/o3.ts` shows one way that works.
2. **What "drawn" means,** in that script: the page's own content is on the screen, O3's own error words are not (an error has occurred; something went wrong; page not found), and the browser reports no failed call to the backend from the page. A page whose place holds only O3's error message is not drawn (planted fault 24).
3. **The part in `scripts/check-module.sh`:** `check:module: in O3: running`, then `passed` or `RED`; it needs the build part green and runs after the set-up. Its result counts toward the exit code (planted fault 22). It prints no `Unknown config key` line and does not go red for a type error.
4. **The account:** a line with `in O3` and each page's address, and a line with `in O3` and each piece's name. For a failed page, a line with its address and `failed`.
5. **`o4Only`:** read before anything is built. Empty or not a sentence: exit code 1, with `o4Only` in the output. A sentence: the part is not run, no `running`, `passed` or `RED` line for it, and the account says `in O3: not run` and gives the sentence word for word.

In order: `52-runs-it` and `52-names-the-piece` (steps 1 to 4), `53-goes-red` (step 2 is what it tests), then `54-o4-only` and `54-o4-only-empty` (step 5; these two can be built first if step 1 stalls, since they need no O3).

After that: scenario 55's comparison once (`harness/compare-module-build.sh <commit before the work>`), then the planted faults 18 to 24, which are a planter's work and not the builder's.

**Budget:** one sitting of two hours. Steps 1 and 2: 60 minutes. Steps 3 and 4: 20 minutes. Step 5: 15 minutes. The whole `check:o4-modules` once at the end: 25 minutes (each `check:module` run in the command group builds the full site, so three more of them add about five minutes).

**Stop, and report, if:** the frontend container cannot be started from a shell script in the session; a page with a changing part must be opened and no decision says with what value (the made-up module has none, so the five checks do not need the answer); any earlier check of the command group changes its result (`first-runs-settings-known` and scenario 31's check are the two most at risk); or the budget is spent with `52-runs-it` not green.
