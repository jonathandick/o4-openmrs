# Modules in O3: the planted faults, second round

25 Dec 2026, on `modules-in-o3` at `179d20d`, where the part "in O3" of `check:module` opens chart pieces, workspaces and menu links. Every fault there was, planted again; and seventeen new ones (G to W) in the code that is new. No built code and no check was changed. Synthetic data only. The first round: [modules-in-o3-planted-faults.md](modules-in-o3-planted-faults.md).

Nothing here is made or endorsed by OpenMRS.

> **Added on 25 Dec 2026, later the same day.** This page says that eleven faults slip every check. That was so when it was written. Since then a check has been written for each (`52i`, `53j` to `53s`; `e2e/o4-modules/README.md`, "What the part in O3 must not mistake"), and is being tried against its fault. The script now runs those checks for them. A twelfth check, `52j`, writes down the first thing under "Also noticed" as it stands. The rest of this page is as it was written.

## In short

- **The faults there were: all fourteen caught** (18 to 24, 23b, A to F), each by its own check, and each check that must stay green stayed green. A to E, which slipped every check in the first round, are now caught.
- **Seventeen new faults (G to W): six caught, eleven slipped.** With any one of the eleven in, the part "in O3" gives a wrong answer for some module (most often "opened" for a piece or workspace that was not drawn), and the checks nearest it stay green.
- **The code as built is right in all eleven.** The gap is in the checks. Most of it has one cause: every piece in the checks that fails either throws or has a failed call. None is just empty, none fails in one place only, and none has a good one after it.
- **With nothing planted** the whole of `check:o4-modules` passed, exit code 0.

## The faults there were

Fault B's patch no longer fitted and was made again. Before, `openPieces` called `failed` itself, and the patch wrote the line in the account without it. Now pages, pieces and workspaces share one function, `judged`. The new patch lets `judged` say what became of the piece, then puts the part's red back to what it was before. The fault is the same: a piece that failed is said in the account and not counted. Pages and workspaces are not touched.

F is new as a patch. Check 52h had only a stand-in that changed the command's output and was not kept. F plants it in the code: a page whose address has a changing part is said to be opened.

| Fault | Planted as                                                             | Caught by                                                    | Stayed green              | Result     |
| ----- | ---------------------------------------------------------------------- | ------------------------------------------------------------ | ------------------------- | ---------- |
| 18    | The converted `routes.json` leaves out the pages made from `o4Routes`. | 43, 44, 45, 46, 47, "52. check:module passes"; one unit test | 48, 49                    | **Caught** |
| 19    | No router around the module's page.                                    | 45                                                           | 43, 44, 46; unit          | **Caught** |
| 20    | The rules are not applied before the O3 version is made.               | All four of 50                                               | 47; unit                  | **Caught** |
| 21    | `--allow-mocked` is taken as given, always.                            | 51, the refusal                                              | The other two of 51; unit | **Caught** |
| 22    | The part "in O3" runs and its result is not counted.                   | 53                                                           | Both of 52                | **Caught** |
| 23    | `@o4/backend` is left for the site to supply.                          | 49, 43; one unit test                                        | 50                        | **Caught** |
| 23b   | The same, and the made `package.json` does not say so.                 | 43; one unit test                                            | 50, 49                    | **Caught** |
| 24    | O3's error words are not looked for.                                   | 53                                                           | Both of 52                | **Caught** |
| A     | A failed call to the backend is not counted.                           | 53g                                                          | 52g                       | **Caught** |
| B     | A piece that failed is said and not counted.                           | 53h                                                          | 52g                       | **Caught** |
| C     | O3's error words are looked for only in the page's own place.          | 53i                                                          | 52g                       | **Caught** |
| D     | The module's site settings are not given to O3.                        | 52f                                                          | 52g                       | **Caught** |
| E     | The O3 version has no translations.                                    | 52g                                                          | 52f                       | **Caught** |
| F     | A page whose address has a changing part is said to be opened.         | 52h                                                          | 52g                       | **Caught** |

## The new faults

Each was planted alone and run against the checks nearest it. The rest of the command group was not run with a slipped fault in, and the eleven were not tried together; that no other check would see them is read in the checks, not shown.

| Fault | Planted as                                                                                                       | Checks run                              | Result                                                                                                                |
| ----- | ---------------------------------------------------------------------------------------------------------------- | --------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| G     | A piece's place is taken to be its slot: when the slot is on the page and shows anything, the piece is "opened". | 52a, 52c, 53a (both), 53c               | **SLIPPED**                                                                                                           |
| H     | The chart opened is that of the first patient the backend lists, not the one named.                              | 52a, 52b, 52d                           | **SLIPPED**                                                                                                           |
| I     | A workspace O3 refuses to open is said to be opened.                                                             | 52b, 53b (both)                         | **SLIPPED**                                                                                                           |
| J     | "Not opened" no longer turns the part red.                                                                       | 53e, 53d                                | **Caught** by 53e (exit code 0). 53d stayed green, as it should: nothing at all was opened there.                     |
| K     | The reason is left out of a "not opened" line.                                                                   | 52e, 53e                                | **Caught** by 52e: "the account says why made-up-pieces/of/:someone was not opened". 53e stayed green.                |
| L     | A place with nothing in it counts as drawn.                                                                      | 53a (both), 53b (both), 53c, 53f (both) | **SLIPPED**                                                                                                           |
| M     | The help menu is not looked in; the app menu is.                                                                 | 52e, 53e                                | **Caught** by 52e. 53e stayed green.                                                                                  |
| N     | A script that does not load is not noticed, so its pieces are only "not opened" or not drawn.                    | 53f (both)                              | **Caught** by "53f. in that run, the account says that the module's script did not load". The other 53f stayed green. |
| O     | A piece that failed where it was found is looked for further on, and is "opened" when it draws there.            | 53a (both), 53c, 53h                    | **SLIPPED**                                                                                                           |
| P     | Each thing opened clears the red of what failed before it.                                                       | 53e, 53h                                | **Caught** by 53e (exit code 0). 53h stayed green.                                                                    |
| Q     | Nothing opened no longer turns the part red by itself.                                                           | 53d                                     | **SLIPPED**                                                                                                           |
| R     | A piece is looked for by the start of its name, so another's result is taken for its own.                        | 52e, 53e, 53a (both)                    | **SLIPPED**                                                                                                           |
| S     | A workspace's title bar counts as the workspace drawn.                                                           | 52b, 53b (both)                         | **SLIPPED**                                                                                                           |
| T     | The failed calls of one piece are not cleared before the next.                                                   | 52e, 53e, 53a (both)                    | **SLIPPED**                                                                                                           |
| U     | A workspace in O3's older form (`workspaces`) is passed over without a word.                                     | 52b, 52e, 53e                           | **SLIPPED**                                                                                                           |
| V     | The chart is not loaded again between two workspaces.                                                            | 52b, 53b (both)                         | **SLIPPED**                                                                                                           |
| W     | A piece that failed is looked for further on, and is "not opened" when it is not there.                          | 52a, 53a (both), 53c, 53h               | **Caught** by both 53a, 53c and 53h: the account does not say that the piece failed. 52a stayed green.                |

A slip could be a fault that does nothing. So for each one that slipped the part was also run on a copy of the made-up pieces that shows it (a probe; not a check), without the fault and with it. In all eleven the code as built is right.

| Fault | Probe                                                                                   | As built                                                                | Fault in                                                                 |
| ----- | --------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| G     | An app menu piece that draws nothing in O3                                              | Red: "failed, nothing of it is on the screen"                           | Passes: "opened"                                                         |
| H     | A chart piece that draws only for the patient the part names (`Joshua Johnson`)         | Passes: "opened"                                                        | Red: "nothing of it is on the screen"                                    |
| I     | A workspace whose window the module does not declare                                    | Red: "O3 would not open it: No workspace window found"                  | Passes: "opened"                                                         |
| L     | As G                                                                                    | Red, as G                                                               | Passes: "opened"                                                         |
| O     | A top bar piece that throws on the home page and draws on the module's own page         | Red: "O3 shows "An error has occurred. Please try reloading the page."" | Passes: "opened"                                                         |
| Q     | A module that declares nothing                                                          | Red: "nothing the module declares was opened, so nothing was checked"   | Passes, with no line at all                                              |
| R     | A piece for a slot no page has, and another whose name starts with the first one's name | Red: the first is "not opened"                                          | Passes: both "opened"                                                    |
| S     | A workspace with a title and nothing under it                                           | Red: "nothing of it is on the screen"                                   | Passes: "opened"                                                         |
| T     | An app menu piece whose call fails, then a good help menu piece                         | Red: the first "failed", the second "opened"                            | Red: both "failed", with the first one's call as the second one's reason |
| U     | A workspace under `workspaces`, O3's older form                                         | Red: "not opened", and why                                              | Passes; the account does not name it                                     |
| V     | A good workspace, then one with a title and nothing under it                            | Red: the second "failed, nothing of it is on the screen"                | Passes: both "opened"                                                    |

## What a check would have to see

Each needs a copy of the made-up pieces that is right in O4 and wrong in O3 (or wrong in neither, for H), so that the command's five other parts pass. The probes' patches show the pieces.

- **G and L, an empty place.** A piece that draws in O4 and draws nothing in O3, with no error: RED, and the account says that piece `failed`. For G it must stand in a slot where O3 draws things of its own, such as the app menu. Every failing piece in today's checks throws or has a failed call, so none is only empty.
- **H, another patient's chart.** The recorder already gives the patient of each call. `52a` asks only that the backend has that patient. It would have to compare them with the one the part names (`SMOKE_PATIENT`, else Joshua Johnson), looked up by the check itself.
- **I, a workspace O3 refuses.** One declared for a window that no entry of `workspaceWindows2` names: RED, and the account says `failed` and gives O3's words. The workspaces in today's checks are all opened by O3 and then fail.
- **O, a failure hidden by a later place.** A piece that throws where it is looked for first and draws where it is looked for later: RED, and `failed`. Today's failing pieces fail wherever they are.
- **Q, a module that declares nothing.** An empty `routes.json`: RED, and the account says that nothing was opened. `53d` declares one piece for a slot no page has, and that piece alone turns the part red.
- **R, one piece taken for another.** Two pieces, the name of the first being the start of the second's, only the second in a place that is there: the first is `not opened`, the second `opened`. The names in today's copies were chosen so that none starts another.
- **S, a workspace that is only its title.** As G, for a workspace: a title bar and nothing under it in O3: RED, and `failed`.
- **T, one piece's failed call put on another.** A piece whose call fails, declared before a good one in another place: the good one is `opened`. The part is red either way, so only the account shows it. In `53a` nothing good comes after the piece with the failed call.
- **U, a workspace in the older form.** One under `workspaces`: named, `not opened`, with the reason, and RED. No copy declares one.
- **V, one workspace's screen taken for the next one's.** A good workspace declared before one that draws nothing: the second `failed`. Both workspaces of `53b` fail, so neither can lend the other its screen.

## Also noticed

- **A piece that reads another patient's record is said to be opened.** Tried once, by hand, with nothing planted: a chart piece that always reads the record of one other patient of the test backend passed, "opened the piece made-up-other-patient", exit code 0. Nothing in the part compares the patient of a piece's calls with the chart's. This is not a fault that was planted: it is how the part is built. Neither the spec nor the design page asks for more.
- **The spec says in three places that amendment 3 is not built** (`specs/o4-modules.md`, lines 7, 209 and 299), and its section "Not yet" lists the amendment. Left as they are: the spec is not this page's to change.
- **The design page is behind in two places** (`docs/design/modules-in-o3.md`): "Not shown by any check" still lists a module's site settings, which `52f` now shows; and "What is not settled" says that a chart is not opened. Left as they are.

## Planting them again

```sh
harness/plant-modules-in-o3-fault.sh 18         # or 19 20 21 22 23 23b 24, or a letter A to W
harness/plant-modules-in-o3-fault.sh --probe G  # or A to E, H I L O Q R S T U V
harness/plant-modules-in-o3-fault.sh --applies  # does every patch still fit?
```

The script changed in its lists only: the letters F to W, the checks run for each, what must go red and stay green for those that were caught, and which made-up module a probe is a copy of. A new fault that slips ends with exit code 1 and "every test stayed green". For 18, 22 and 24 the pattern now names the tests the first page's table is about: scenarios 52 and 53 had gained twenty lettered tests since, and the old pattern ran them all.

## The runs

- **Three at a time.** To fit the time, the faults were run in this repository and in two scratch copies of it, against one Docker backend. In the copies only the ports and the names of the containers were changed. No two runs shared a work folder or a container. The machine was busy, so a run of the command took 80 to 180 seconds, against about 45 on a quiet one. The backend was reset before the first run and before the last.
- **No second run without the fault** (`AGAIN=0`), again for time. What shows that the checks are green with the fault out is the full run below.
- **Fault 18 was started twice.** The first start ran the old pattern, with every lettered check of scenario 52, and was stopped after a quarter of an hour, before it had finished. The second start is the one in the table.
- **Fault O was made twice.** The first patch forgot that a piece had been found when no later place had it, so the account said "not opened" where it should say "failed", and 53a, 53c and 53h went red for that. That is a fault too, and is kept as W. The patch now called O does what its line says, and slips.
  - **The last run,** with nothing planted, the backend reset first and nothing else running: `npm run check:o4-modules`, "every scenario passed", exit code 0, 3,510 seconds (build 79, site 7, planted 1, command 55, o3 8). That is nearly twice the 1,859 seconds of the first round; the command group alone took 2,952.
- `npm run test` (341 passed), `typecheck`, `lint` and `format:check` are clean.
