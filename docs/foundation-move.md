# Bringing O4's foundation into this repository: the plan and its first slices

24 Dec 2026. This page is on the branch `foundation-move`. Nothing is merged and `main` is untouched. Slices 0, 1 and 2 are done; the next is slice 3 ("What slice 3 needs", below). Sections 1 and 4 describe how things stood before slice 1 and are left as they were written.

## In short

Until now O4 was written in a private working repository, and this repository received a copy of part of it from time to time. The last copy was made on 18 Dec 2026. The project's owner decided on 24 Dec 2026 that the private repository is to be used no longer:

- what is general to O4 (the foundation) lives **here**;
- what belongs to the one distribution built so far (the AMPATH distribution, its forms engine, its reports) lives in the public repository `o4-ampath`, where the forms engine is already being moved on a branch named `engine-move`;
- the private repository stays as an archive of decisions and history;
- no further repository is made without the owner's word.

The method is the one the forms engine's move uses:

1. **Copy without history.** Files are copied as they stand at one commit of the private repository (`e73a357` for slice 0, `0e44a78` for slices 1 and 2, both of 24 Dec 2026). The private history does not come.
2. **Scrub by script before commit.** `scripts/scrub-for-publication.mjs` lists what it looks for and prints counts by kind. Nothing it refuses is committed.
3. **The test is the figure.** Before anything is changed in the new home, each check command must print here the figure it printed in the old home. No check is changed, skipped or loosened to reach a figure. A figure that differs is reported as it is.

## 1. What is here today, against what the foundation is now

The copy of 18 Dec holds 311 files. The private repository at `e73a357` holds 2,143. Most of the difference is not foundation: it is the forms engine, AMPATH's forms, and the working record.

| Part                                                                     | Here today (copy of 18 Dec)                         | The foundation now (private, 24 Dec)                                                                                         |
| ------------------------------------------------------------------------ | --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| The tool that builds a site (`packages/assemble`)                        | 37 files                                            | 37 files; 3 had changed. **Brought up to date in this branch (the first slice).**                                            |
| The seam, where single-spa is taken out (`packages/seam`)                | 10 files                                            | 10 files; 1 had changed. **Brought up to date in this branch.**                                                              |
| O4's shell, page switch and router (`packages/shell`)                    | 39 files                                            | The same 39, unchanged.                                                                                                      |
| The app's core and its data layer (`packages/core`)                      | 19 files                                            | 21 files; 2 changed, 2 new. All four changes serve the forms engine (see question 2).                                        |
| Backend calls, the demonstration site (`packages/backend`, `site-demo`)  | 7 files                                             | The same, unchanged.                                                                                                         |
| Early forms and clinical packages (`packages/forms`, `clinical`)         | 10 files, an early stub                             | 69 files with `packages/forms-ui`: the forms engine. It goes to `o4-ampath`, not here.                                       |
| The module contract (`specs/o4-modules.md`, a reader's copy)             | The contract before its amendments 2 and 3          | The working copy has amendments 2 and 3. No reader's copy of them exists yet; the build tool already applies amendment 2.    |
| The module contract's checks (`e2e/o4-modules`, `scripts/module-check`)  | 16 and 3 files                                      | 22 and 5 files; 3 changed.                                                                                                   |
| The command that checks a module (`scripts/check-module.sh`)             | Here                                                | Changed since.                                                                                                               |
| Checks of the seam, the shell and the routes                             | Not here (a file of each names a person)            | 62 files in three suites.                                                                                                    |
| Checks of the full reference site, and O3's own tests run against O4     | Not here                                            | 32 files, with the harness that fetches and runs O3's tests.                                                                 |
| Checks of the small site, of running it on your computer, of the backend | 55 files                                            | 58 files; the 3 missing were left out because each names a person.                                                           |
| The harness (backend start, reset, planted faults, fixtures)             | 8 files and 52 fixture files                        | About 40 files and some 300 fixture files that are not about forms.                                                          |
| The way of working (the pipeline: its commands and its own checks)       | Not here                                            | 34 files.                                                                                                                    |
| The Docker backend (`openmrs/`, `harness/backend-images`)                | The two compose files and the list of pinned images | The same, with 3 more files that describe how the images were made.                                                          |
| The two reference sites (`sites/reference`, `sites/reference-48`)        | 10 files                                            | The same, unchanged.                                                                                                         |
| Specifications                                                           | One reader's copy                                   | 14 working specifications of the foundation (and 33 files of forms and distribution specifications that are not foundation). |
| Instructions for coding agents, the status page, the purpose page        | None                                                | Private, in the owner's words.                                                                                               |
| Decisions, history, the work record, proposals, research                 | None                                                | About 270 files. They stay private.                                                                                          |

Two things found in the copy of 18 Dec itself, as it stands on `main`:

- **One unit test fails here.** `npm run test` prints 333 passed, 1 failed. The failing test (`e2e/backend/support/pins.unit.ts`) reads a specification that was not copied. It fails the same way before and after this branch's change.
- **The scrub refuses three lines** already on `main`: two that carry the name of a coding tool's settings folder (`.gitignore` line 15, `openmrs/docker-compose.from-empty.yml` line 7), and one that names a private document (`sites/reference-48/modules.json` line 937). Slice 1 mends them. (The script as committed refuses only the first two; it has no pattern for the third, which names the private status page.)

## 2. What goes where

**Moves here (the foundation):**

- the packages that are the app and its build: `assemble`, `seam`, `shell`, `core`, `backend`, `site-demo`;
- the module contract, the command that checks a module, and the contract's checks and planted faults;
- the checks of the seam, the shell, the routes, the small site, the full site, the local view and the backend, with the fixtures each needs;
- the harness: starting and resetting the Docker backend, the pinned images, the harness that runs O3's own tests against O4;
- the pipeline: the commands that decide which checks run at which moment, and their own checks;
- the two reference sites.

**Goes to `o4-ampath` instead:**

- the forms engine (`packages/forms`, `packages/forms-ui`, `packages/clinical`), its five suites, AMPATH's form files, the dictionary copy, the forms fixtures and planted faults: the `engine-move` branch has the first slice of this already;
- the distribution's specifications, mockups and checks;
- reports.

**Stays behind as archive (never copied, never rewritten for publication):**

- the record of decisions, the earlier status pages, the work record (one line per agent task, with its cost);
- proposals, reviews and research written in the owner's words or quoting them;
- the working specifications as they stand, where they record who approved what and in which words;
- the private history of commits and pull requests.

**Needed here fresh (written new for a public reader, not copied):**

- **A public `AGENTS.md`.** It would hold: what O4 is for, in the project's own plain words; the hard rules (synthetic data only; a specification before code; a check is never weakened to pass; O3's packages are read-only; one build per site; no executed strings; backend access through the data layer; the Docker backend decides pass or fail, never a public server; the backend is not changed); the rules of this public repository (no person's name, no quotation, no session link, no model's name; who commits as whom); which check to run at which moment; and the map of folders. It would not hold who the owner is, how questions are put to the owner, which model does which work, or what work costs.
- **A public status page.** It would hold: what is built, what each check last printed and on which commit, what is in flight, what is known to be broken, and what is unsure. It would not hold names, quoted answers, session addresses or costs. It starts from the figures on this page.
- **A public purpose page**, or a section of the README: the why, the claim being tested, and what is not yet done. The README's sentence that this repository is a copy published from a private one is rewritten when the move is complete.
- **Reader's copies of the specifications** the checks and the build's messages name, one for each slice that needs one. The module contract's amendments 2 and 3 come first.

## 3. The slices, in order, each with its measure

A slice is done when the check command named prints, here, the figure it printed in the old home at `e73a357`. Where the old figure was not found in the private status page or in the pull requests of 24 Dec, the table says so. A figure that is not on record must first be run in the old home, on `e73a357`, before the slice begins. Figures marked "this sitting" were run in this session in both homes.

| Slice | What moves                                                                                                                                                                   | Its measure: the command and the figure it must print here                                                                                                                                                                                                                                                                                                  |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0     | **Done on this branch.** The build tool and the seam, as they are on 24 Dec (4 files).                                                                                       | `npx vitest run --project unit packages/assemble packages/seam`: **114 passed in 11 files** (this sitting, both homes). `npm run typecheck`: exit 0 (both homes).                                                                                                                                                                                           |
| 1     | **Done on this branch.** What the copy of 18 Dec got wrong: the three lines; the specification the failing unit test reads, as a reader's copy.                              | `npm run test`: **334 passed, none failed** (before: 333 passed, 1 failed). The scrub: nothing that must go is left.                                                                                                                                                                                                                                        |
| 2     | **Done on this branch.** The module contract: a reader's copy with amendments 2 and 3, the command that checks a module, the contract's checks, planted faults and fixtures. | `npm run check:o4-modules`: **111 passed, 19 pending and not run, exit code 2** here; 111 passed, 19 pending and not run, exit code 2 in the old home. (The 102 first written here was an older count.)                                                                                                                                                     |
| 3     | The Docker backend's checks and the harness that starts and resets it.                                                                                                       | `npm run check:pins`, `npm run check:backend`, `npm run check:local`: **no figure found** for any of the three. To be run in the old home first.                                                                                                                                                                                                            |
| 4     | The checks of the seam, the shell and the routes, with their fixtures and reader's copies of their three specifications.                                                     | `npm run check:seam-site`: **5 of 5** (work record). `npm run check:seam-full`: passed, **count not found**. `npm run check:o4-shell`, `npm run check:o4-routes`: **no figure found**.                                                                                                                                                                      |
| 5     | The checks of the two reference sites, and the harness that runs O3's own tests against O4.                                                                                  | `CHECK_SITE_FULL_ONLY=browser,o3-tests npm run check:site-full`: browser **11 of 11**; O3's own tests **121 of 122** on O4 and on standard O3 alike, the same one failing on both (status page). `npm run check:site`: last on record **28 of 28**, from early December; today's figure not found.                                                          |
| 6     | The pipeline: the commands for each moment, and their own checks.                                                                                                            | `npm run check:quick`: exit 0 (pull request of 24 Dec; no count is printed in the record). `npm run check:fast`: its unit-test step printed **392 passed in 36 files** in the old home (this sitting). Here it must print 392 less the forms engine's 81, **311**, if question 2 is answered as recommended. `npm run check:pipeline`: **no figure found**. |
| 7     | The fresh public pages: `AGENTS.md`, the status page, the purpose page, the README rewritten.                                                                                | No check prints a figure for a page. The measure is the scrub: nothing that must go, and every "listed" line read by a person.                                                                                                                                                                                                                              |
| 8     | The switch: `o4-ampath`'s `foundation` points here (section 5). The private repository is made read-only by its owner.                                                       | In `o4-ampath`, its own check commands print what they printed with the private pin. Those figures are that repository's and were not collected here.                                                                                                                                                                                                       |

Slices 2 to 6 need the Docker backend. The session that did slice 0 had none; the one that did slices 1 and 2 had.

### The first slice, and why this one

**What:** the four files of the build tool and the seam that had changed since 18 Dec: `packages/assemble/src/build.ts`, `o4-modules.ts`, `site.ts`, and `packages/seam/src/render.tsx`. Copied as they stand at `e73a357`. 174 lines added, 17 removed.

**What the change is, in plain terms:** the build tool learned amendment 2 of the module contract (for example, a site must say so before it takes a module whose data is made up). The seam now loads a module's file before telling O3's settings code about the module's piece of screen, so that a site's settings for the module are no longer reported in the browser's console as unknown.

**Why this one:** these two packages are the heart of what the foundation is (the build, and the point where single-spa is taken out). They are the only part whose check needs neither a browser nor the Docker backend, so its figure could be shown in this session. And the slice is small enough to read: four files.

**The figures:**

| Command                                                         | Old home, `e73a357`  | Here, before the copy          | Here, after the copy           |
| --------------------------------------------------------------- | -------------------- | ------------------------------ | ------------------------------ |
| `npx vitest run --project unit packages/assemble packages/seam` | 114 passed, 11 files | 114 passed, 11 files           | 114 passed, 11 files           |
| `npm run test` (every unit test)                                | 392 passed, 36 files | 333 passed, 1 failed, 27 files | 333 passed, 1 failed, 27 files |
| `npm run typecheck`                                             | exit 0               | not run                        | exit 0                         |
| `npm run lint`, `npm run format:check`                          | not run              | not run                        | exit 0, exit 0                 |

Read these honestly:

- The first row is the slice's measure, and it holds. But the tests of these two packages did not change between 18 Dec and 24 Dec, and the figure was already 114 here before the copy. So the row shows that the newer code passes the same tests in the new home. It does not show that the new behaviour is tested here: the checks that test amendment 2 in the build are in slice 2, and need a site to be built.
- The second row differs between the homes, and is reported as it is. The old home's 392 is 114 (the build tool) plus 81 (the forms engine's packages, which go to `o4-ampath`) plus 197 (the rest of the foundation, some of it not here yet). Here the 333 include older, smaller versions of the forms and clinical tests. The one failure is the one named in section 1.
- The command in the first row is the project's own unit-test command with the two folders named after it. No check file was touched.

**What the scrub found in the slice** (five files read: the four, and the reader's copy of the contract, which turned out to be the same as the one already here):

| Kind                                                      | Count | What was done                                                       |
| --------------------------------------------------------- | ----- | ------------------------------------------------------------------- |
| Everything that must go (names, emails, links, and so on) | 0     | Nothing to do. Nothing was rewritten.                               |
| A document named by its path that is not here             | 7     | Left. They are comments that name specifications of slices 4 and 5. |
| Every other listed kind                                   | 0     |                                                                     |

### Slice 1: the copy of 18 Dec mended

**What moved:** `specs/prefilled-test-backend.md`, a reader's copy of the test backend's specification: its purpose, pins, manifest, commands, rules and scenarios. Left out: who approved what in which words, how it was planned and landed, and its open questions of 3 Dec. The pins table is the original's, row for row.

**Lines changed** (none is in a check):

| Where                                                                           | Before, in short                                                                         | Now                                              |
| ------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------ |
| `.gitignore`, the worktrees rule and its comment                                | named a coding tool's settings folder                                                    | `/.*/worktrees/`, which still covers that folder |
| `openmrs/docker-compose.from-empty.yml`, comment, lines 6 to 8                  | said a script in that folder sets `OPENMRS_COMPOSE_FILE` by itself, which is not so here | says to set `OPENMRS_COMPOSE_FILE` yourself      |
| `sites/reference-48/modules.json`, line 937, the `reason` of one pinned library | named the private status page                                                            | "Found on 4 Dec 2026."                           |

**The figures:**

| Command                                     | Old home, `0e44a78`  | Here, before                   | Here, after          |
| ------------------------------------------- | -------------------- | ------------------------------ | -------------------- |
| `npm run test`                              | 392 passed, 36 files | 333 passed, 1 failed, 27 files | 334 passed, 27 files |
| `npx vitest run --project unit e2e/backend` | 124 passed, 5 files  | not run on its own             | 124 passed, 5 files  |
| `npm run typecheck`, `lint`, `format:check` | not run              | not run                        | exit 0, each         |

The old home's 392 and the 334 here differ for the reason given under slice 0: the forms engine's tests are not here, and older stubs of them are.

### Slice 2: the module contract

**What moved:** 45 files, new here or changed since 18 Dec, copied from the old home at `0e44a78`, and the contract's reader's copy written up to amendment 3.

- `e2e/o4-modules/` whole (29 files, 17 of them new or changed), with the pending list (19 checks of amendment 3) and the README;
- `scripts/check-module.sh` and `scripts/module-check/` (`lint-module.sh` had not changed);
- the fixtures: the made-up module's additions for amendments 2 and 3, the hand-made O3 module, and the patches of planted faults 10 to 17;
- of the harness, the least the checks need: `harness/check-o4-modules.sh`, `harness/plant-o4-modules-build-fault.sh` and `harness/compare-module-build.sh`. **The backend's compose files, pins, wait and reset scripts were already here and did not have to change.** The old home's reset also loads test concepts for the forms engine; that step stays out, and no check of this slice needed it;
- `specs/o4-modules.md`: amendment 2 worked into the text, amendment 3 as a section marked agreed and not built, the rules' numbers, scenarios 23 to 55 and the list of planted faults.

**The figures.** The same command, run in both homes one after the other on the same computer, the backend reset before each run (`harness/reset.sh`, then `npm run check:o4-modules`):

| Group            | Old home, `0e44a78` | Here, `9afbdf7` |
| ---------------- | ------------------- | --------------- |
| build            | 69 passed           | 69 passed       |
| site             | 7 passed            | 7 passed        |
| planted          | 1 passed            | 1 passed        |
| command          | 30 passed           | 30 passed       |
| o3               | 4 passed            | 4 passed        |
| **All**          | **111 passed**      | **111 passed**  |
| Pending, not run | 19                  | 19              |
| Exit code        | 2                   | 2               |
| Time             | 1,103 s             | 1,028 s         |

The 111 checks that passed are the same ones, by file and title. Exit code 2 is the command's own way of saying that everything it ran passed and something is pending. Its time budget of 900 s is printed, not enforced, and both runs were over it.

A known trouble did not show: about one reset in seven leaves the backend with a broken list of languages. A concept search was tried before and after each run and answered properly.

**Lines reworded.** Seven, all comments or prose; no title, no assertion and no line that runs. The first run above in this home was made after the rewording, so the figure is that of the files as they stand.

| Where                                                       | Before, in short                       | Now                                          |
| ----------------------------------------------------------- | -------------------------------------- | -------------------------------------------- |
| `e2e/o4-modules/README.md`, line 3                          | approved by a person, by name          | approved by the project owner                |
| the same, line 83                                           | two sessions' ids                      | the ids taken out                            |
| the same, line 197                                          | for a person, by name, to overturn     | for the project owner to overturn            |
| the same, line 207                                          | the wording is that person's to settle | the wording is the project owner's to settle |
| the same, line 240                                          | the path of a private document         | "the decisions record" (by the script)       |
| `e2e/o4-modules/command/in-o3.scenario.ts`, line 9, comment | the same path                          | "the decisions record" (by the script)       |
| `e2e/o4-modules/support/test-backend.ts`, line 169, comment | the same path                          | "the decisions record" (by the script)       |

**What the scrub found in the 45 files as copied:**

| Kind                                      | Lines       | What was done                                                              |
| ----------------------------------------- | ----------- | -------------------------------------------------------------------------- |
| A personal name                           | 3           | Reworded by hand                                                           |
| A session's id                            | 1 (two ids) | Taken out by hand                                                          |
| A private working document                | 3           | Rewritten by the script                                                    |
| Every other kind that must go             | 0           |                                                                            |
| Listed: a role beside a date              | 4           | Left: they say that the project owner decided, and when                    |
| Listed: a pull request's number           | 5           | Left: numbers of the private repository, of no use to a reader and no harm |
| Listed: a sum of money                    | 6           | Left: they are shell variables (`$1`), not money                           |
| Listed: a document named that is not here | 1           | Left (`docs/misses.md`, in a comment)                                      |

**Found on the way.** The patches of planted faults 1, 4, 8, 9 and 12 no longer apply, in either home: the code they change has moved on. Those five faults cannot be planted until their patches are made again. Nothing was changed; the contract says so.

**What still leans on the old home.** Named in comments or prose, and not here: `harness/planted-bugs.md` (the record of planted faults), `harness/fixtures/README.md`, `harness/backend-images/build.sh`, `docs/misses.md`, and the specifications of slices 4 and 5. Nothing the command runs is missing.

### What slice 3 needs

- `npm run check:pins`, `npm run check:backend` and `npm run check:local` run in the old home first: no figure is on record for any of them. `check:backend` wipes and resets the backend, so the two homes are measured one after the other.
- From the old home: `harness/check-backend.sh`, `e2e/backend/backend.check.ts`, the three scripts in `harness/backend-images/`, and the two files of `e2e/local/` that were left out.
- `harness/reset.sh` differs between the homes by the forms engine's concepts. Decide that this home's shorter one stays; the figures above say nothing leans on the longer one so far.
- `specs/prefilled-test-backend.md` says that `check:backend` and `build.sh` are not here yet: two rows to correct.
- `specs/local-view.md`, as a reader's copy.

## 4. What cannot move as it is, and why

The scrub was also run, without writing, over the private parts that are still to come. Counts are lines.

| Part still to come                                      | Lines the scrub refuses                                                                               |
| ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| The checks not yet public (216 files)                   | 100: a personal name 94, a private document 3, an email address 1, a session's id 1, a made-by line 1 |
| The harness, forms left aside (358 files)               | 13: a personal name                                                                                   |
| Scripts (24 files)                                      | 13: a personal name 8, a model or its maker 2, a private document 2, an email address 1               |
| The foundation's 14 working specifications              | 132: a personal name 124, a model or its maker 5, a private document 3                                |
| The agents' instructions, the purpose page, the tickets | 77: a personal name 59, a private document 13, a model or its maker 4, a session's id 1               |
| Decisions, history, work record, proposals, research    | 1,422, among them 442 names, 604 mentions of a model or its maker, 278 session links or ids           |
| The workflows for GitHub Actions (6 files)              | 5: a personal name                                                                                    |

What follows from that:

- **Names and quoted words.** Almost every refused line in the checks is a comment that says who approved a rule, often with the words of the answer. A script can replace the name of a document with a plain phrase. It cannot rewrite a sentence that quotes someone. Those lines need a person or an agent to reword each one by hand, and each such edit is an edit inside a check's file (question 3).
- **Specifications** cannot be scrubbed into shape: they are the record of approvals. Each is written fresh as a reader's copy, as the module contract's was.
- **Session links, model names, working tiers, costs.** They are in the instructions, the status page and the work record. Those pages are not moved; public ones are written fresh (section 2).
- **Lines made by a tool.** The build tool writes `Generated by o4-assemble` at the top of files it makes, and one of its own tests holds those words. This repository's rules let that one header through, and the scrub here does too. Any other made-by or co-author line is refused.
- **Email addresses.** Refused outside a lockfile. The lockfiles of the sites carry the addresses of the authors of other people's packages; lockfiles are left as other people's text.
- **The account's name inside addresses.** The addresses of this repository, of the modules repository and of the two backend images contain the hosting account's name, which is a person's. Six lines on `main` today. They cannot be removed without breaking the address (question 1). The scrub counts them as their own kind and does not refuse them.
- **The name of the one distribution.** The old guard refused it anywhere, so that the foundation would not be tied to one organisation. It appears in 1,113 lines of the harness, nearly all in data for the forms checks that goes to `o4-ampath` anyway. The scrub lists it for a reader to judge; it should end near zero here.
- **O3's packages and how they are fetched.** O3's modules and framework are never copied into this repository. Each site's `modules.json` names them at exact versions and its lockfile pins every file by fingerprint; `npm ci` fetches them from the public npm registry. O3's own tests are fetched by the harness (`harness/o3-tests` in the old home); how it pins them was not read in this sitting. This all moves as it is. What must be kept: O3's packages stay read-only, and nothing here may suggest that OpenMRS has endorsed O4.
- **The Docker backend's pins.** The backend is two public images, named by fingerprint in `openmrs/docker-compose.yml` and in `harness/backend-images/manifest.json`, built from OpenMRS's own reference backend and filled with synthetic data. The pins move unchanged, and a check (`check:pins`) holds them to a table in a specification, which is why that specification's reader's copy is in slice 1. The images live under the same hosting account as the repositories; moving the repositories does not move the images. The backend itself is not changed.
- **The workflows for GitHub Actions** do not move. Checks run in sessions against the Docker backend. The one workflow already here is left as it is.
- **Synthetic data.** Nothing in this slice holds data about a person. The backend's sample patient is one of the reference backend's made-up patients. Every later slice looks again; anything that looks like a real patient's data stops the move.

## 5. How `o4-ampath`'s `foundation` then points here

Today `o4-ampath` has a folder `foundation`, which is a pinned copy (a git submodule) of the private repository at one commit (`0edecd5`). Its start script fetches that copy and builds the site from it, and tells the reader that a GitHub account allowed to read the private repository is needed.

After the move:

1. The foundation is whole on this repository's `main` (the owner merges; nobody else does).
2. In `o4-ampath`, on a branch: the submodule's address in `.gitmodules` becomes this repository's address; the pin becomes a commit of this repository's `main`.
3. The start script's and the README's sentences about a private repository and a signed-in account are removed: a stranger can then clone and start it with no account at all.
4. `o4-ampath`'s own check commands are run and must print what they printed with the private pin.

**One thing decides when this can happen.** Today `o4-ampath`'s site still takes the forms engine from inside the pinned foundation. The forms engine is not coming here. So the switch can be made only after the `engine-move` branch's last slice, when the site there is built from its own `engine/` folder. Before that, a foundation without the engine would break that site. The order is: engine move finished there; foundation whole here; then the switch.

## 6. The risks, and what would make me stop

- **A figure differs and nobody can say why.** Stop the slice; report both figures; change no check.
- **An old figure is not on record.** Six of the commands in section 3 have none. Running them in the old home first costs time (the full site's run is recorded at 35 to 39 minutes), but a slice without an old figure has no measure. Do not begin such a slice without one.
- **Rewording inside a check's file changes what it checks.** The engine's move renamed two constants and reworded two titles to get past the guard. Each such edit here is listed in the slice's report with the lines changed, and the suite's figure before and after.
- **Two copies of one thing.** The data layer (`packages/core/src/data`) is already copied into `o4-ampath`'s `engine/`, and is also the foundation's. Two copies drift apart (question 2).
- **The two moves depend on each other** (section 5). If the engine's move stalls, the switch waits, and the private repository cannot be retired.
- **The reader's copy of the contract is behind the build.** The build here now refuses things under amendment 2 and points the reader to a contract that does not yet describe them. Slice 2 mends this; until then it is a known gap on this branch.
- **Something slips through the scrub.** It searches by pattern. It cannot recognise a quotation without quotation marks or a name not on its list. The listed kinds are where a person should look, and the fresh pages are written new, not scrubbed.
- **Anything that looks like a real patient's data:** stop at once and say so.
- **Anything that would need O3's packages or an OpenMRS backend changed:** stop and report.

## 7. Three questions for the owner

Questions 1 and 3 were settled on 24 Dec 2026 as recommended: the account's name may stand inside the address of a repository or an image and nowhere else, and comments and check titles may be reworded only to take names and quoted words out, with every changed line listed. Question 2 is open.

**1. The hosting account's name inside addresses.** This repository's rule is that no person's name appears in any file. But the address of this repository, of the modules repository and of the backend images contains the account's name, and six lines on `main` carry it today.
Recommendation: let the account's name through only inside such an address, counted by the scrub each time, as the earlier guard did. The other way is to move the repositories and images to an account that is not a person's, which is a new home and needs your word.
Example: the README's line that tells a stranger how to clone this repository cannot be written without the address.

**2. One home for the data layer and for the clinical calculations.** The forms engine's move copied the data layer's calls (`packages/core/src/data`) into `o4-ampath`, and the clinical calculations (body mass index, growth tables, return dates) went there with the engine. Both are general: any distribution would want them.
Recommendation: the data layer lives here only, and `o4-ampath` reads it from the pinned foundation; the clinical calculations stay with the engine in `o4-ampath` for now, and the early stubs of forms and clinical code are taken out of this repository once nothing here reads them.
Example: if a call that lists a patient's visits is corrected here, a second copy in `o4-ampath` would stay wrong until someone remembered it.

**3. Rewording comments inside checks.** The suites left out of the copy of 18 Dec were left out because a file in each names a person, usually in a comment that records an approval. To bring them here, those lines must be reworded by hand.
Recommendation: allow it for comments and for the titles of tests only, never for a line that decides pass or fail; each slice lists every line it reworded, and the suite must print its old figure after. The other way, leaving such files out, keeps the seam's, the shell's and the routes' checks out of the public repository for good.
Example: a comment saying that a named person set the page's loading time limit on a certain day, with the words of the answer, becomes a comment saying that the limit is 600 ms by the owner's decision.

## Unsure

- Whether `check:o4-modules` always prints this figure: it was run once in each home.
- The reader's copies of the two specifications were written by hand from the working ones. No check compares them, apart from the pins table.
- The file counts in section 1 for the harness and its fixtures are rounded; the split between forms and foundation was made by folder name.
- The private parts were searched by pattern, not read through.
- The proposal on the engine's first slice is not in the private repository at `e73a357`; it was read at the commit after it.
