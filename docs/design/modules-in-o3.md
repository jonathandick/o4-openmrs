# A module works in O3 too: how

For amendment 3 of `specs/o4-modules.md` (rules 25 to 31, scenarios 43 to 55). Written on 25 Dec 2026 with the first slice. The first slice made 14 of the 19 pending checks pass; the part "in O3" of `check:module` (scenarios 52 to 54) was built the same day and makes the other five pass ("The part in O3", at the end).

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

- **How a page with a changing part is opened by that part.** `made-up-module/places/:place` has no address to open until something gives `:place` a value. Rule 30 says each page is opened; it does not say with what. Today such a page is not opened and the account says so (below). A decision for the project owner.
- **How a piece is "opened" in general.** A help menu entry is reached by a click; an entry in a patient's chart needs a patient. The checks ask only that the account names the piece. Today a chart is not opened (below).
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

## The part in O3, as built

`scripts/check-module.sh` runs `scripts/module-check/in-o3.mjs` as its last part, after the set-up, and counts its result. The script makes the O3 version (with `--allow-mocked` for a mocked module, for this check only), runs `openmrs assemble` on it, starts the frontend image `docker-compose.yml` pins (container `o4-module-check-o3-frontend`), joins the module's entries to its import map and routes registry, serves it and the Docker backend on one address (ports 4381 and 4382; `O4_MODULE_O3_PORT` moves them), logs in, opens what the module declares, and removes the container. A module's `o4Check.siteSettings` is given to O3 as one more settings address. The browser's console is never printed.

**Drawn** means: something of the page's, piece's or workspace's own is on the screen (text, a picture or a control, in the element O3 mounts it in; for a workspace, after the title bar O3 puts on it), O3's error words are nowhere on the page, and no call the page made to the backend failed or was answered with 400 or more.

**Where each is opened.**

- A page: at its address.
- A piece: in the app menu or the help menu when its slot is that menu's; on the page behind the module's own entry when its slot is that entry's (a patient chart's menu, or the home page's); else wherever it is found among the home page, its two menus, the module's pages and the patient's chart.
- A patient's chart: that of the test backend's patient the smoke test uses (`SMOKE_PATIENT`, else Joshua Johnson).
- A workspace (`workspaces2`): asked for by name on the chart, with the framework's `launchWorkspace2`; on the home page when its window's group is not `patient-chart`. O3 offers no address for a workspace, so the check adds a second small module to its own O3 frontend, `scripts/module-check/opener/`: a piece in the top bar that draws nothing and calls `launchWorkspace2` when asked. It is in no module's O3 version and in no site.

**A script that does not load.** O3 says nothing: it leaves the piece's place empty. The O3 version is therefore built so that a file that threw while it was loaded throws again when asked again (`output.strictModuleErrorHandling`), and the part, after O3 has asked for the module, asks its container once more. The account then says that the script did not load, with the first line of the error.

**The account** has a line starting `in O3:` for each page, piece and workspace the module declares: `opened`, `failed, <why>`, or `not opened, because <why>`. When the run stops early, what it did not come to is `not opened`. The part is RED when anything failed; when a piece or a workspace was not opened; when nothing at all was opened; or when the O3 version could not be made or added.

`o4Only` is read before anything is built. Not a sentence (not text, or only spaces): exit code 1 at once. A sentence: no part "in O3", and the account says `in O3: not run` with the sentence as written. Whether it is one grammatical sentence is not judged.

**Choices the spec leaves open.**

1. **A page whose address is not complete as written** (a changing part `:name`, or a pattern in place of a route) is not opened. The account says so, and the part can still pass when something else was opened. A piece or a workspace has no such exception.
2. **`modals`** are not opened and the account does not name them.
3. **Workspaces under `workspaces`** (O3's older form) are named and not opened, so such a module is RED.

**What the part cannot open,** so that a module with it is RED though it may work: a piece for a slot that is on none of the places above (a slot inside another of O3's chart pages, or one that shows only with a visit or a setting); a piece that draws nothing by design; a workspace that needs something handed to it by whoever opens it.

**Not shown by any check:** a module's site settings or set-up data reaching O3; a mocked module in this part beyond scenario 42's run; the container's removal on interrupt. The planted faults A to E slipped every check there was before the pieces' (`docs/trials/modules-in-o3-planted-faults.md`).

## Decided by the project owner, 24 December 2026

A page that the part "in O3" cannot open, because its address has a changing part or is a
pattern, is reported as "not opened" with the reason, and the part may still pass. The report
must show "not opened" plainly, so that a pass is never read as more than was checked.

Follow-up, not built: open such pages with a made-up patient (or another made-up value) from the
test backend, with a way for a module to say what value its changing part takes.

A run by the coordinating session on commit 32b96f9, backend reset first: `check:o4-modules`
printed every scenario passed (build 79, site 7, planted 1, command 35, o3 8), exit code 0, in
1,894 seconds; `npm run test` 341 passed.

Amended on 27 Dec 2026 by `docs/design/modules-in-o3-amendment-4.md`: what a panel is handed, what "opened" means for it, the wrong-patient rule, the module's own patient, and what a chart page must show.

Amended on 30 Dec 2026 by `docs/design/modules-in-o3-amendment-5.md`: a module's own browser scenarios run inside O3 too, when asked for.
