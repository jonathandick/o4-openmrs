# The time `check:o4-modules` takes: where it goes, and three ways to cut it

A design note of 27 Dec 2026. Nothing in it is built. The command takes about an hour; its stated budget is 900 seconds.

One rule judges each way: **no scenario is dropped, skipped or made weaker, and a scenario's result must not depend on what runs beside it.**

Nothing here is made or endorsed by OpenMRS.

## In short

- The group `command` is 87 in 100 of the time: 42 whole runs of `check:module` at about 75 s each. More than a third of that is the same full site, built again each time.
- **Recommended: runs side by side, each in a copy of the repository with its own ports, container name and test backend.** It is the only one of the three that takes nothing out of any run. Measured on three at once: twice as fast.
- **No one of the three reaches 900 seconds on one machine with four processors.** The recommended one would bring the suite to about 2,100 s, from 3,624. To go under 900, the same lanes must run on machines of their own, or the budget must change. That is for the project owner.

## Where the time goes

Measured on 27 Dec 2026 on `7e37ab9` (four processors, 16 GB), the backend reset first and nothing heavy beside it. Every line of each `check:module` was given its time by a stand-in for `npm` that passes everything on; no file of the repository was changed.

| Group                    | Seconds | Tests | On 25 Dec 2026 |
| ------------------------ | ------- | ----- | -------------- |
| The full site, no module | 26      |       | 27             |
| `build`                  | 265     | 79    | 324            |
| `site`                   | 39      | 7     | 55             |
| `planted`                | 45      | 1     | 49             |
| `command`                | 3,163   | 67    | 3,320          |
| `o3`                     | 86      | 8     | 109            |
| **All**                  | 3,624   | 162   | 3,885          |

Every test passed. The `command` group was run by itself and the rest in a second run of the command, so the sum is of two runs.

**Inside the `command` group.** 67 tests, 49 runs of the command. Seven stop before anything is built (12 s in all). The other 42 build the full site:

| Part of the 42 runs                        | Seconds | Share | A run, on average                                                |
| ------------------------------------------ | ------- | ----- | ---------------------------------------------------------------- |
| The part "in O3" (40 runs)                 | 1,208   | 38 %  | 30; 17 of them are not about O3 and take 20 each                 |
| The build of the full site (42 runs)       | 1,116   | 35 %  | 27: about 2 to prepare, 21 to compile, 5 to check what was built |
| The smoke test (42 runs)                   | 528     | 17 %  | 13                                                               |
| The module's browser scenarios (41 runs)   | 146     | 5 %   | 4                                                                |
| Rules, tests, type check, set-up, the rest | 165     | 5 %   | 4                                                                |
| **All**                                    | 3,163   |       |                                                                  |

- The part "in O3" takes 16 s before it opens the first thing (it makes the O3 version, starts the container, logs in), and then about 5 s, or up to 104 s when things fail and it waits for them.
- The longest single run takes 187 s (`53j`, six checks on one run). No way of cutting goes below that.

## Way 1: runs side by side

Several lanes, each with some of the scenario files, one run at a time in each lane.

**What two runs share today,** so that they cannot run in one checkout:

| Shared thing                                                                   | What two runs at once do to each other                                                                                          | Can it be set today?                                         |
| ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| Port 4380 (`scripts/check-module.sh`)                                          | The second cannot serve its site, or a check opens the first one's                                                              | No                                                           |
| The container `o4-module-check-o3-frontend` (`scripts/module-check/in-o3.mjs`) | Each run removes the other's when it starts                                                                                     | No                                                           |
| Ports 4381 and 4382                                                            | As port 4380                                                                                                                    | Yes, `O4_MODULE_O3_PORT`                                     |
| `check-module-work/<module name>`                                              | Every copy of the made-up module has the same name, and each run empties the folder                                             | No; a copy of the repository has its own                     |
| `sites/reference-48/node_modules/.cache/o4-assemble`                           | Each build empties the folder with the module in it, while another may be compiling it                                          | No; a copy has its own                                       |
| The test backend                                                               | Scenario 18 deletes a made-up encounter type and then asks that there is exactly one; other runs with a set-up add the same one | Yes, by `OPENMRS_COMPOSE_FILE` and `OPENMRS_URL` (not tried) |

The README names the first two. The build's folder and the backend are the ones easily missed: both give a wrong result now and then, and no error.

- **What it saves, measured.** 23 runs that take 1,137 s one after another took 565 s in three lanes: **2.0 times as fast**, all 28 tests passed. The README's earlier figure was 2.7, on six other runs. The gain stops there because one build already uses all four processors: with three at once a build takes 47 s in place of 27, the smoke test 19 in place of 13, while "in O3" stays at about 20, since it mostly waits. The `command` group would take about 1,580 s, if its files are dealt out evenly.
- **What it costs to build.** Two settings (the port in `check-module.sh`, the container's name in `in-o3.mjs`), and a harness that makes the copies, deals out the files by their time, starts a backend for each, and joins the results into one exit code. A copy of the repository with its installed packages takes 1.7 s and 54 MB, when the packages are hard links. A backend takes about 1.9 GB of memory and a minute to start; with one backend, three lanes left 6.7 GB of 16 free, so three lanes with three backends should fit and four may not.
- **By the rule.** Nothing is dropped or weakened: each run is the whole command, as today. As to what runs beside it: with a copy, ports, a container and a backend of its own, a run shares nothing with another but the machine's speed. Speed can matter, since some checks wait a fixed time (5 s for an assertion, 10 s for a piece, 30 s for a side panel).
- **What could go wrong.** A slow machine makes a good scenario red. It did not in this trial, with twelve processes waiting for four processors at the worst; one trial is not a proof. Lanes on machines of their own have no such risk. And a lane that dies must turn the whole red: the harness must count the tests that ran against the tests there are.
- **What was not tried.** A backend for each lane. The trial used one, with every run that adds the made-up encounter type in one lane.

## Way 2: the part "in O3" left out of runs that are not about O3

- **What it saves.** 17 runs, 343 s, 11 % of the group (measured: the part's own time in those runs).
- **What it costs to build.** Little: one setting, a line in the account, and a change to those scenarios' calls.
- **By the rule: it fails.** 10 of the 17 runs (212 s) are scenarios that ask that `check:module` passes: exit code 0, everything passed. With a part left out, that is no longer the command a module's author runs. Either it exits 0 with a part missing, and those scenarios prove less than they do today; or it exits with another code, and what they ask must be changed. The other 7 (131 s) expect a RED from another part and would lose less, but each now also shows that the "in O3" part keeps to itself when another part is red.
- **What could go wrong.** A setting that skips a part, and still ends well, would be there for every author to use. A module could then be called checked with its O3 part never run.
- `o4Only` would leave the part out with nothing to build. It fails for the same reason: the scenario would be about another module.

## Way 3: the full site built once for many copies

Two forms.

**a. The build keeps what it made of O3's modules.** Tried in a scratch copy, with the bundler's own kept store (Rspack 1.7.9, `experiments.cache`, two lines in `o4-config.ts`), on the made-up module:

| Build                                             | Seconds | Files that differ from a build that keeps nothing |
| ------------------------------------------------- | ------- | ------------------------------------------------- |
| Nothing kept (two builds)                         | 28, 32  |                                                   |
| The first with the store, which it fills (293 MB) | 29      | 0 of 4,826                                        |
| The same module again                             | 16      | 0 of 4,826                                        |
| The module with one line added                    | 14      | 0 of 4,826                                        |

- **What it saves.** 12 to 18 s a build, so about 8 to 13 minutes of the group. The last 5 s of each build, in which it checks what it made, are not saved.
- **By the rule: not as it stands.** No scenario is dropped. But a result now depends on what an earlier run left behind. The store must be told of everything a build's result comes from: the foundation's own build code, the seam, the site's list. If it is not told of one, a planted fault in that place is not seen, and the check stays green.
- **What it costs to build.** Two lines, and then the work that matters: naming everything the store depends on, and showing with each of the build's planted faults that the store does not hide it.

**b. Many copies in one site.** At best 41 builds are saved, about 1,090 s. **By the rule it fails.** One copy that breaks the build breaks every other copy's; a copy's screen stands beside the others'; and the scenarios about the command (12, 13, 18 to 31) are about a run that builds.

## The three beside each other

| Way                               | The `command` group, now 3,163 s                                     | How sure                              | Weaker?                | Depends on another run?                                      |
| --------------------------------- | -------------------------------------------------------------------- | ------------------------------------- | ---------------------- | ------------------------------------------------------------ |
| 1. Three lanes, one machine       | about 1,580                                                          | Measured on 23 of 49 runs             | No                     | Only by the machine's speed                                  |
| 1. Lanes on machines of their own | 187 at the very least; about 630 with five, and each machine's start | An estimate, not run                  | No                     | No                                                           |
| 2. "In O3" left out of 17 runs    | about 2,820                                                          | Measured                              | **Yes**, 10 to 17 runs | No                                                           |
| 3a. The build keeps its work      | about 2,410 to 2,660                                                 | Measured on three builds              | No                     | **Yes**, on what earlier runs left, until that is shown safe |
| 3b. One site for many copies      | about 2,070 at best                                                  | An upper limit, from the builds' time | **Yes**                | **Yes**                                                      |

## Recommended: way 1

Three lanes, each with its own copy, ports, container and backend. One lane must stay possible and be what the command does today, so that a doubtful RED can be looked at alone.

The sum, from the figures above: 461 s for the other groups as they are, about 1,580 for the `command` group in three lanes, and about a minute to start the backends: **about 2,100 s**. If the other groups were dealt into the lanes too, and gained as much, it would be about 1,800. That was not tried.

Before it is trusted, three things should be shown: the whole suite green in lanes twice running; every planted fault of the module checks caught in lanes as it is alone; and a lane that is killed half way turning the command red.

Way 3a is the one to look at next. The lanes are slowed by the builds, so the two would help each other; how much was not measured.

## For the project owner

1. **Is 900 seconds still the budget?** One machine with four processors does not reach it by any of these. (a) Keep it, and run the lanes on several machines. (b) Raise it to what lanes on one machine reach. (c) Keep it for the scenarios nearest a change, and run the whole suite before a merge only. Recommended: (b) now, (a) when the suite is run by a service and not by hand.
