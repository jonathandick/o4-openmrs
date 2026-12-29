# O4

An idea for the next OpenMRS frontend, built far enough to look at and discuss. It is offered to the community for discussion. It is not a fork, and it has not been through OpenMRS governance.

Early and unfinished. **Not affiliated with or endorsed by OpenMRS.** Not for use with real patients: everything here runs on synthetic data only.

This repository is a snapshot of the code needed to build O4, run it on your own computer, and build and check a module for it. It is published from a private working repository from time to time; each commit here is one snapshot. Its tests and checks are part of it. The project's working specifications and notes are not; specifications come here only as reader's copies, in `specs/`, one at a time. The first is the module contract, [`specs/o4-modules.md`](specs/o4-modules.md).

## Why

O3 moved OpenMRS to a modern web application. It used single-spa so that the community did not have to agree on one web framework: each module could choose its own.

Three things prompted O4:

- **Agents now write the code.** Being neutral about frameworks matters much less when people are not writing the code by hand.
- **A foundation should not carry parts it no longer needs.** single-spa sits underneath everything in O3. If its job is no longer needed, it is better taken out than kept, more so if its long-term upkeep is uncertain.
- **Development can be agent-first from the start.** Features go from a written spec, to checks, to code written by agents, with a person approving the spec and judging the running app.

One thing must hold: how OpenMRS is used across its community of implementers today. The aim is that OpenMRS moves forward together.

## What O4 is today

O4 takes the modules of OpenMRS 3 (O3), unchanged, and compiles them with O4's own code into one application per site, before anything is deployed. Nothing is loaded or joined in the browser at runtime. The work is done by coding agents; a person approves the specs and judges the running app.

As of 17 Dec 2026:

- **single-spa is out of the built app.** O3 uses the single-spa library to decide which module's pages are on screen and to start and stop them. In O4 that job is done by O4's own page switch, inside one React app with O4's own shell. No single-spa code is in a site's build. O3's modules still ask for single-spa by name in a few places; two small O4 files (about 70 lines) answer those calls.
- **O4 owns the address bar.** O4's router decides what is shown at every address, for O3's pages and O4's own screens alike, and shows "There is no page at this address" where nothing belongs.
- **The rest of O3's framework is kept as it is.** Settings, backend calls, the logged-in user, translations, dates and the shared look are O3's framework code, compiled in unchanged. Where it leaned on single-spa, O4 stands in at two points only: one file (the one that draws extensions in their slots) is left out and replaced by O4's version, and four functions modules use to hand over their pages are answered by O4. The replaced file is pinned by a fingerprint and the whole arrangement by the framework's version, so the build stops if O3 publishes something different (`packages/seam/seam.json`).
- **O3's modules and framework are never edited.** They are used exactly as O3 publishes them (framework version 11).
- **It runs the reference application:** 46 of O3's 48 reference modules on one site, against OpenMRS's own published backend, with synthetic data only.
- **How it is checked** (the checks are in `e2e/` and beside the code they check; some suites need parts of the working repository and are not in this snapshot): fast checks and a smoke test on every change, browser checks of the page switch, and O3's own 122 browser tests run against O4 (121 pass; the one that fails also fails on standard O3). Checks run against a local Docker backend, never a public server.
- **Not yet:** deployment to a real site, support for modules written for older framework versions, and backend changes.

## Decisions made, with what each gains and costs

**One build per site.**
Gains: modules that do not fit together are caught when the site is built, not in a clinic's browser, and a site can be checked as a whole.
Costs: every site needs a build step, and adding or upgrading one module means building the site again. How much implementers rely today on changing modules without a rebuild has not been established.

**single-spa removed.**
Gains: one less foundational dependency, and a simpler base.
Costs: the code that replaces it belongs to this project alone. The freedom to mix web frameworks is given up.

**O3's modules kept and never edited.**
Gains: years of clinical screens carry over, moving a site from O3 should be easy, and there is no second set of modules to split the community.
Costs: O4 inherits those modules' design, and must go on answering to the names they call in O3's framework.

**Code written by agents and not reviewed line by line.**
Gains: speed, and it is the method this project sets out to show.
Costs: trust rests entirely on the specs and the checks. A fault the checks miss reaches a person. Whether a community can maintain and accept code on these terms is an open question.

**Checks run by the agents' own sessions, not on GitHub, for now.**
Gains: attention goes to the application.
Costs: a session that runs its own checks is marking its own work. The independent gate has to come back before anything is deployed to a real site.

## The open question

The hope behind O4 is that OpenMRS moves towards agent-driven development. How a community gets there is the question, and nobody has the answer yet: every software project is facing it at the same time. O4 does not claim to have it. It is one worked attempt, put forward so that the discussion has something real to look at and to disagree with.

Some of what would need working out together:

- How code written by agents is reviewed, accepted and maintained.
- How an implementer adds a module of their own, and what a build step asks of a site with few or no developers.
- How much of O3's framework needs to change, and in what order.
- Support for modules written for older framework versions.

## What is here

| Folder or file                                     | What it is                                                                                                                         |
| -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `packages/assemble`                                | The build tool: compiles a site's O3 modules and O4's code into one application.                                                   |
| `packages/shell`, `packages/seam`                  | O4's own shell, page switch and router, and the point where O3's framework meets them.                                             |
| `packages/core`, `clinical`, `forms`, ...          | Other O4 packages, some early.                                                                                                     |
| `sites/reference-48`                               | The site you see: the 48 modules of O3's reference application, at exact versions (46 built, 2 left out, named in `modules.json`). |
| `Dockerfile`, `docker-compose.yml`, `deploy/`      | Build the site and serve it, beside a standard O3 and the backend.                                                                 |
| `openmrs/`                                         | The OpenMRS backend and database, as two pre-filled images with synthetic data.                                                    |
| `scripts/local.sh`                                 | Starts it all on your own computer.                                                                                                |
| `harness/add-forms.sh`, `harness/data/`            | Adds one synthetic form the backend images do not hold; `local.sh` runs it.                                                        |
| `specs/o4-modules.md`                              | The module contract: what a module may use, what the build refuses, and how a module is checked.                                   |
| `e2e/`, `harness/fixtures/`                        | Checks: browser scenarios and build checks against the Docker backend, and the small made-up inputs they use.                      |
| `scripts/check-module.sh`, `scripts/module-check/` | `npm run check:module`, the one command that checks a module (see the contract).                                                   |

Some comments in the code and the checks name specification files and notes that are not in this snapshot.

## Modules

A feature can be built as a module in a folder of its own, outside this repository, and compiled into a site by the build. What a module may use, what it must not do, and the commands that check it are in the contract, [`specs/o4-modules.md`](specs/o4-modules.md). The build applies the contract to every module it compiles. Modules built so far are in [`o4-openmrs-modules`](https://github.com/jonathandick/o4-openmrs-modules).

### A module's own scenarios inside O3

`npm run check:module -- <folder>` builds a module into O4, runs its browser scenarios there, and then, in its part "in O3", opens each page and piece of it once in an unchanged O3. One more part, which runs only when asked for, runs the module's **own browser scenarios a second time, inside O3**, with none of its files edited:

```sh
npm run check:module -- <module folder> --scenarios-in-o3
npm run check:module -- <module folder> --scenarios-in-o3 --with <other module folder>
```

It is an option of the one command, and not a command of its own, because it needs what that command has already done: the backend started, the module's set-up run. It adds a little more than the time the module's browser scenarios take on O4: measured on 29 Dec 2026, about a minute for a module with 20 to 23 scenarios (a run of two and a half to three minutes became just under four or a little over), and nine minutes for one with 85 (a run of nine minutes became eighteen). Without the option the command does what it did before.

- **What it runs.** The frontend image `docker-compose.yml` pins, with the module's O3 version added to its list of modules and the module's test settings to its settings. The scenarios are run with the settings the command uses on O4 (the module's own browser settings included).
- **With `--with`,** one O3 holds both modules and both modules' settings. The second module's set-up is run, then the first module's scenarios, then the second's. No other part of the command looks at the second module.
- **What it reports.** Each scenario by name: `passed`, `failed` with the first line of the reason, or `not run` with the reason; and the three counts. The names of those that passed are in the part's own output; the account at the end has the counts, and each that failed or did not run.
- **When it is RED.** When a scenario failed; when one did not run and nobody says why; when none passed. A scenario that did not run is never counted as passed.
- **A scenario of a screen only O4 can show** may be declared, with one sentence, in the module's `package.json`: `"o4Check": { "inO3": { "scenariosNotRun": { "<the scenario's title>": "<why it cannot run in O3>" } } }`. It is then left out in O3 and named as `not run`. Whether the reason is a good one is for a reader to judge. None of the modules built so far needs this.

**What a pass shows:** that on this one O3 release (reference application 3.8.0) and this repository's test backend, the module's scenarios see in O3 what they see in O4. **What it does not show:** anything about another O3 release, or a site's own O3 configuration, modules or data. The scenarios use the few made-up patients they make or name; every user is the administrator, so privileges are not tried; the module is alone in that O3 beside O3's own modules, unless `--with` adds one more. The scenarios were written for O4 by the module's author and catch only what they look for. The results so far are in [`docs/trials/module-scenarios-in-o3.md`](docs/trials/module-scenarios-in-o3.md).

Nothing here is made or endorsed by OpenMRS.

## See it on your own computer

You need Docker Desktop (running) and git. No registry login is needed: the backend images are public. Node is not needed to build or serve it: the site is built inside Docker. The first `up` downloads about 1 GB (the backend) and builds the site, so it takes longer than later ones.

```bash
git clone https://github.com/jonathandick/o4-openmrs.git
cd o4-openmrs
scripts/local.sh up
```

When it has finished:

- O4, the full site of the reference application's modules: http://localhost:8040/openmrs/spa
- Standard O3 3.8.0, on the same data, for comparison: http://localhost:8030/openmrs/spa
- Which O4 build is running: http://localhost:8040/o4-version
- Log in as `admin` / `Admin123`. The data is synthetic.

| Command                   | What it does                                                           |
| ------------------------- | ---------------------------------------------------------------------- |
| `scripts/local.sh up`     | Builds O4 from your copy of the repo, starts everything, waits for it. |
| `scripts/local.sh down`   | Stops everything. The data is kept.                                    |
| `scripts/local.sh reset`  | Returns the data to its starting state.                                |
| `scripts/local.sh status` | Says what is running and which commit O4 was built from.               |

The addresses answer on your computer only, not on the network. One synthetic form is added to the backend after it starts; that step needs `node` and `curl` on your computer, and without them O4 still starts but says the form is missing.

To build the site without Docker (Node 22 or later):

```bash
npm ci
npm run site-full:install
npm run site-full:build      # the site is written to sites/reference-48/dist
```

## Licence

Mozilla Public License 2.0 with the OpenMRS Healthcare Disclaimer, as OpenMRS itself uses (`LICENSE`). The O3 modules and framework that the build downloads are OpenMRS's own, under their own licences.
