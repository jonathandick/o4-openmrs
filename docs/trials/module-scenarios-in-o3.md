# A module's own scenarios inside O3, by command

Made on 29 Dec 2026 (UTC). Made-up data only. The command: `npm run check:module -- <folder> --scenarios-in-o3 [--with <other folder>]` (the repository's `README.md`, "A module's own scenarios inside O3").

Nothing here is made or endorsed by OpenMRS.

## In short

- **The four modules tried pass in O3 with the counts of trial 3:** `labour-care-guide` 85 of 85, `hiv-care-panel` 20 of 20, `morgue` 23 of 23, `billing` 21 of 21. No module was changed.
- **Two modules in one O3: both pairs passed,** 43 of 43 and 68 of 68.
- **One whole run of the command was RED:** the first of `hiv-care-panel`, for one scenario on O4 that has passed every time since.
- **Fourteen faults were planted in the new part, and its checks saw all fourteen.** The part, its checks and the faults are the work of one session in one sitting.
- **`npm run check:o4-modules` was not green in one run:** 7 of its checks were red, by a mistake in how it was run here. Those seven passed when run again. No single run in which every check passed exists for this change.

**Note, added later on 29 Dec 2026 (UTC):** such a run exists now. In a fresh second run on `8749dd8`, `npm run check:o4-modules` as one command ended with exit code 0 after 4,142 s: 213 passed, 0 failed. The option was run then on two more modules, and both passed in O3: `critical-care-chart` 20 of 20 and `pharmacy-dispensing` 22 of 22. The rest of this page is as it was written.

## Why

`docs/trials/modules-in-o3-trial-3.md` ran the fifteen modules' own browser scenarios inside O3, 433 of 433 passing, in a changed copy of this repository that was not kept. Nobody else could repeat it. Now it is an option of the one command.

## What was run

- This repository at `c05ac1d` (the command as built; nothing under `scripts/` has changed since). Modules: the public `o4-openmrs-modules` repository at `c5d5c99`, read only, the same commit as trial 3's. O3: the frontend image `docker-compose.yml` pins (reference application 3.8.0).
- Before each run `harness/reset.sh`; then the whole command, every part of it. So the scenarios ran in O3 on a backend that already held what the same scenarios had saved there on O4. (Trial 3 ran them on a fresh backend.)
- **The machine was not quiet.** Beside these runs, `check:o4-modules` ran in a second copy of the repository with a backend of its own, to save time. In that copy only the ports and the containers' names were changed. By a mistake told below, the O4 sites of that copy read from the backend these runs used. The times are therefore longer than trial 3's.

## Four modules

"On O4" is the part "the module's browser scenarios", which was there before. "In O3" is the new part.

| Module              | Scenarios in O3: passed, failed, not run | Trial 3  | On O4     | New part, s | On O4, s | Whole command, s |
| ------------------- | ---------------------------------------- | -------- | --------- | ----------- | -------- | ---------------- |
| `labour-care-guide` | 85, 0, 0                                 | 85 of 85 | 85 passed | 543         | 447      | 1,098            |
| `hiv-care-panel`    | 20, 0, 0                                 | 20 of 20 | 19, 1 red | 61          | 64       | 226              |
| the same, again     | 20, 0, 0                                 |          | 20 passed | 61          | 47       | 221              |
| `morgue`            | 23, 0, 0                                 | 23 of 23 | 23 passed | 66          | 45       | 229              |
| `billing`           | 21, 0, 0                                 | 21 of 21 | 21 passed | 75          | 55       | 248              |

The counts in O3 are trial 3's, module by module. The first run of `hiv-care-panel` as a whole was **RED** (exit code 1), for one scenario on O4; the new part passed in it. See "Reds that came and went".

**The two extra things `labour-care-guide` needed in trial 3 are handled, with the module unchanged.** Its browser set-up looks, beside its copy, for the folder the site is served from, and there gives the settings file another name, in the file's own name and in the script that holds its address. The new part gives each module such a folder, with the settings file and a script file that holds its address, serves both in O3, and tells O3's page the address the script file holds. It holds nothing else of a site: a module whose set-up looked for more there would fail, and say so.

## Two modules in one O3

| First module         | Second module            | First's scenarios | Second's scenarios | The part |
| -------------------- | ------------------------ | ----------------- | ------------------ | -------- |
| `hiv-care-panel`     | `family-and-contacts`    | 20 of 20 passed   | 23 of 23 passed    | passed   |
| `nutrition-followup` | `mental-health-followup` | 40 of 40 passed   | 28 of 28 passed    | passed   |

Each pair was run once. Nothing failed or was left out, so there is no finding to report against a module.

What this shows is narrow. Both modules were loaded in the same O3 with both sets of settings, both had their entry in the same chart menu, and neither broke the other's scenarios. The scenarios ran one module after the other and each uses patients of its own, so no scenario looked at a chart where both modules have a record, or at one module's panel open over the other's page.

## The checks, and the faults planted in the part

Eleven checks, so3-1 to so3-11 (`e2e/o4-modules/README.md`, "The scenarios in O3"). **The session that built the part wrote its checks and planted the faults, in one sitting.** It marked its own work: what it did not think of, nothing here looks for.

| Fault | What was made wrong                                              | Seen by      |
| ----- | ---------------------------------------------------------------- | ------------ |
| A     | The part's result is not counted                                 | so3-1        |
| B     | The scenarios are run against the O4 site, and called O3's       | so3-1        |
| C     | A scenario passed over with no reason does not turn the part red | so3-4        |
| D     | A scenario passed over is counted as passed                      | so3-1, so3-4 |
| E     | A scenario marked as one that must fail is counted as passed     | so3-5        |
| F     | A `test.only` is allowed                                         | so3-6        |
| G     | Only the scenarios that ran are named                            | so3-7        |
| H     | A wrong declaration is said and not counted                      | so3-8, so3-9 |
| I     | A module none of whose scenarios ran passes                      | so3-10       |
| J     | The second module's failed set-up is passed over                 | so3-11       |
| K     | The part is run without the option                               | so3-2        |
| L     | The second module's scenarios are not run                        | so3-3        |
| M     | The new name a module gives its settings file does not reach O3  | so3-3        |
| N     | The second module's settings are left out                        | so3-3        |

Each check named went red with the fault in, at the line of its own that holds it. To plant one again: `harness/plant-scenarios-in-o3-fault.sh A` (to `N`).

**Without the option** the command is as it was: on the made-up module, `main`'s script and this one gave the same 133 lines and exit code 0, but for times and the order in which Vitest lists its own. so3-2 holds the same for the parts, their order and the exit code.

## Reds that came and went

- **`hiv-care-panel`, scenario 9 ("Undetectable"), on O4:** red once, in the first run: the page had not shown the viral load after 15 s. It is wavering, and is reported as that. It passed in the two later whole runs that had it on O4, and three times running, alone, on a quiet machine. While it was red a large folder was being copied and a second backend started on the same machine; that this was the cause is likely and not shown. In O3 it passed all three times it was run.
- **so3-3, and six older checks of `check:o4-modules`:** next section.

## The rest of the repository's checks

- `npm run test`: 341 passed. `typecheck`, `lint`, `format:check` and `check:pins`: clean.
- **`npm run check:o4-modules`: exit code 1.** It ran in the second copy, 91 minutes: build 79 passed, site 7, planted 1, command 111 passed and **7 failed**, o3 8 passed. The seven: 31; the first runs' C and "every part passed"; 18, 18 a second time, and 19; and so3-3, which had been red once before for the same reason.
- **Why:** the copy had a backend of its own at another address. That address was given in `OPENMRS_URL`, which the command and its checks read, and not in `OPENMRS_BACKEND`, which the small server of the O4 site reads (`packages/assemble/src/cli.ts`). So the O4 sites there read from the first copy's backend, where the made-up set-up had never been run. For six of the seven that is the whole story: they need what the set-up adds. 31 needs no set-up; it ran while that other backend was being reset, which is the likely reason and was not shown.
- **Run again** with both addresses given, the other backend stopped and nothing beside them: all seven passed, and so did A and B of the first runs, which ran with them (9 passed). The other 111 were not run again.
- **The command itself has this trap:** `check:module` with `OPENMRS_URL` naming another backend serves the O4 site from `http://localhost:8080` all the same. It was so before, and is not mended here.

## What this does not show

One O3 release, with its demonstration configuration; this repository's test backend; the administrator; English; made-up patients that the scenarios make or name. Modules were tried alone, but for the two pairs. Eleven of trial 3's fifteen modules were not run alone with this command (three of them ran in the pairs). The scenarios are the modules' own and catch only what they look for. A scenario that asks the site for something both apps have passes in both without showing that the module works.

Nothing in this repository had a scenario declared as one O3 cannot run, but the checks' made-up module: the declaration (`o4Check.inO3.scenariosNotRun`) is untried on a real one.

## Also noticed

- **Rule 30 of `specs/o4-modules.md` says that a module's own browser scenarios are not run a second time in O3.** That is still so without the option. The spec's text is left as it is; it is the project owner's to change.
- **Patches of earlier planted faults that no longer fit** were so on `main` before this work: B, H, I, O, P, S, U, V and W of `harness/plant-modules-in-o3-fault.sh`, and 4, 8, 9 and 12 of the older ones. None stopped fitting because of this change.
- **`npm run check:marks` cannot run in this repository:** the script it names is not in the snapshot. It was so before.
- **The part starts an O3 of its own,** after the part "in O3" has taken its own away, and the few lines that do it are written a second time in `scripts/module-check/scenarios-in-o3.mjs`. `in-o3.mjs` was left untouched on purpose. If the way O3 is started changes, both files must.
