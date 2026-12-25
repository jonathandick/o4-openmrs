# Modules in O3: the planted faults

25 Dec 2026, on `modules-in-o3` at `f4eff01`. Faults 18 to 24 of amendment 3 of `specs/o4-modules.md`, each planted in the built command, and five more of the planter's own, aimed at what `docs/design/modules-in-o3.md` says no check shows. Nothing was changed in the built code or in any check. Synthetic data only.

Nothing here is made or endorsed by OpenMRS.

> **Added on 25 Dec 2026, later the same day.** This page says that A to E slip every check. That was so at `f4eff01`. Since then a check has been written for each (`53g`, `53h`, `53i`, `52f`, `52g`), and at `179d20d` all five are caught. Fault B's patch was made again, because the code it changes had changed. The second round, with seventeen new faults for the new code: [modules-in-o3-planted-faults-2.md](modules-in-o3-planted-faults-2.md). The rest of this page is as it was written.

## In short

- **Faults 18 to 24: all seven caught,** each by the check the spec names, and each gone when the fault was taken out.
- **The planter's own five, A to E: all five slipped.** Every check of the module command, the O3 version and O3 itself stays green with any one of them in, and with all five in at once.
- **The built code does what the five faults take away.** On a made-up module that shows each one, the code as built gives the right answer and the code with the fault in gives the wrong one. So the gap is in the checks, not in what was built: today nothing would notice if one of the five were lost.

## Faults 18 to 24

"Unit" is `packages/assemble/src/for-o3.test.ts`, part of `npm run test`. Its words and the others' are shortened. The other checks are in `e2e/o4-modules/`. "Stayed green" are the tests that must not go red for this fault.

| Fault | Planted as                                                                                                       | Result     | Caught by, in its words                                                                                                                                                                                                                                                                                        | Stayed green     |
| ----- | ---------------------------------------------------------------------------------------------------------------- | ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- |
| 18    | The converted `routes.json` holds only pages the module had in O3's own form, so none of `o4Routes`.             | **Caught** | 43: "the module's address shows its heading: element(s) not found". 44: "the module's screen is shown: element(s) not found". 45 and 46, their marks not found. 47: "the routes registry holds its one page. Expected length: 1, Received length: 0". 52: "check:module passes" (exit code 1). Unit: one test. | 48, 49           |
| 19    | The start file hands O3 the module's component with no router around it.                                         | **Caught** | 45: "the page shows the changing part of its address. Expected: "first-place". element(s) not found".                                                                                                                                                                                                          | 43, 44, 46, unit |
| 20    | The contract number, the rules on files and the rule on the mock folder are not applied.                         | **Caught** | All four tests of 50: "the command fails: exit code 0. Expected: not 0" (a package was made each time).                                                                                                                                                                                                        | 47, unit         |
| 21    | The converter is told that `--allow-mocked` was given, always.                                                   | **Caught** | 51, the refusal: "the command fails: exit code 0. Expected: not 0" (a package ending in `-mocked` was made).                                                                                                                                                                                                   | the other two 51 |
| 22    | `check:module` runs the part "in O3" and passes over how it ended.                                               | **Caught** | 53: "check:module fails with exit code 1: exit code 0".                                                                                                                                                                                                                                                        | 52 (both)        |
| 23    | `@o4/backend` is not compiled in, and is listed among what the site supplies.                                    | **Caught** | 49: "what the package needs, of the foundation: Expected [], Received ["@o4/backend"]". 43: "the module's address shows its heading: element(s) not found". Unit: one test.                                                                                                                                    | 50               |
| 23b   | The same, and the made `package.json` does not say so (the second way the checks' README gives for this fault).  | **Caught** | 43, in the same words. 49 stays green, as that README expects. Unit: one test.                                                                                                                                                                                                                                 | 50               |
| 24    | O3's error words are not looked for, so its error message in the page's place counts as something on the screen. | **Caught** | 53: "check:module fails with exit code 1: exit code 0".                                                                                                                                                                                                                                                        | 52 (both)        |

The commands, each the narrowest that holds the tests above (`npx playwright test -c e2e/o4-modules/playwright.config.ts --trace off ...`, and `npx vitest run --project unit packages/assemble/src/for-o3.test.ts` for 18 to 21 and 23):

| Fault   | Groups and patterns                                                                                 |
| ------- | --------------------------------------------------------------------------------------------------- |
| 18      | `--project build -g " 4[789]\. "`, `--project o3 -g " 4[3456]\. "`, `--project command -g " 52\. "` |
| 19      | `--project o3 -g " 4[3456]\. "`                                                                     |
| 20      | `--project build -g " (47\|50)\. "`                                                                 |
| 21      | `--project build -g " 51\. "`                                                                       |
| 22, 24  | `--project command -g " 5[23]\. "`                                                                  |
| 23, 23b | `--project build -g " (49\|50)\. "`, `--project o3 -g " 43\. "`                                     |

## The planter's own faults

The design page says that no check shows a failed backend call turning the part red, a piece that fails doing so, a module's site settings reaching O3, or translations being carried. Its meaning of "drawn" also has O3's error words nowhere on the page, so an error box of another O3 module counts too.

Checks run on A to D one at a time: `--project command -g " (18|19|42|5[234])\. "` (nine tests: the module as it stands, with set-up and site settings, mocked, failing in O3, and for O4 only). On E: the unit tests and `--project build -g " 4[789]\. "`, `--project o3 -g " 4[3456]\. "`. Then all five at once: the whole build, command and o3 groups (`CHECK_O4_MODULES_ONLY=build,command,o3 npm run check:o4-modules`), 122 tests, every one green (79, 35 and 8; 1,779 seconds).

"Probe" is the part "in O3" run on a copy of the made-up module that shows the fault. It is not a check.

| Fault                                                                              | Result      | Probe, code as built                                                                      | Probe, fault in                                                  |
| ---------------------------------------------------------------------------------- | ----------- | ----------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| A. A call to the backend that failed is not counted.                               | **SLIPPED** | Red: "a call to the backend failed: 404 /openmrs/ws/rest/v1/no-such-thing"                | Passes: "opened the page made-up-module"                         |
| B. A piece that failed is said in the account and not counted.                     | **SLIPPED** | Red: the piece "failed, O3 shows "An error has occurred. Please try reloading the page."" | The same line, and the part passes                               |
| C. O3's error words are looked for only inside the module's own place on the page. | **SLIPPED** | Red: "O3 shows "An error has occurred"" (a stand-in box, outside the page's place)        | Passes: "opened the page made-up-module"                         |
| D. The module's site settings (`o4Check.siteSettings`) are not given to O3.        | **SLIPPED** | Passes: the page has the site's value                                                     | Red: the page itself says that the site gave no setting          |
| E. The O3 version answers O3 with no translations.                                 | **SLIPPED** | Passes: the page has the words of the translation file, not the ones in its code          | Red: the page itself says that the translation file did not come |

## What a check would have to see

- **A, a failed call.** `check:module` on a copy whose page draws in O4 and in O3 while one call it makes is answered 404: the command must be red, "in O3" the only red part, with a line that names the page and the call. The made-up module's own browser scenario has to pass on that copy, or another part goes red first.
- **B, a failing piece.** `check:module` on a copy whose help menu entry throws in O3 and draws in O4 (the way scenario 53's page tells the two apart): red, with a line that names the piece. Scenario 53 fails a page only.
- **C, another module's error box.** `check:module` on a copy whose page draws well while O3's error words stand elsewhere on the screen: red. This also fixes what is wanted, because the spec says only that a page must draw "with no error"; that an error elsewhere counts is the design page's reading.
- **D, site settings.** `check:module` on a copy with a site settings file, whose page does not draw in O3 unless it has the site's value. Scenario 46 shows that a setting reaches a converted module in the checks' own O3; no check shows that the command passes one on. Scenarios 18 and 19 run the part on such a module, but its page draws with or without the setting.
- **E, translations.** A copy whose translation file has other words than its code, in the checks' own O3 (as scenario 43): the page must show the file's words. In the made-up module the two are the same words, so a missing file cannot be seen. Rule 27 promises translations.

## Also noticed, not planted

- No check runs `check:module` on a module with a page whose address has a changing part (scenario 45's copy goes only through the checks' own O3). So nothing would notice if the account called such a page "opened". Read in the checks, not tried.
- Set-up data reaching O3, a mocked module's account beyond scenario 42, and the container's removal on an interrupt are also on the design page's list. They were not planted.
- The probe of C uses a stand-in for another module's error box: O3's words in a plain element outside the page's place. A real failing O3 module beside this one was not tried.

## Planting them again

```sh
harness/plant-modules-in-o3-fault.sh 18            # or 19 20 21 22 23 23b 24 A B C D E
harness/plant-modules-in-o3-fault.sh --probe A     # or B C D E
harness/plant-modules-in-o3-fault.sh --applies     # does every patch still fit?
```

The first plants the fault, runs the checks above, takes the fault out, runs them again and prints each test with the words of those that went red. The faults are patches in `harness/fixtures/o4-modules-build-faults/` (`18-` to `24-`, `in-o3-A-` to `in-o3-E-`), the probes in `in-o3-probes/` there. A patch that no longer fits the code stops the script with exit code 2 and "NO LONGER FITS" before any check runs. The script is separate from `harness/plant-o4-modules-build-fault.sh`, which is as it was.

## The runs

- The Docker backend was reset before the first run, before the run with A to E all in, and before the last. The broken language list that a reset sometimes leaves was not seen (a concept search answered 200 after each).
- Every fault but A to D was followed by the same tests with the fault out, all green. A to D left no test red to turn green; the last run below covers them.
- Faults 18, 22 and 24 were run twice. In the first runs the results with the fault in were lost: the browser run inside `check:module` empties `test-results/`, where the planting script then kept them. The script was changed to keep them elsewhere. The green runs of 22 and 24 with the fault out are from those first runs.
- The last run, with nothing planted: `npm run check:o4-modules`, every scenario passed, exit code 0, 1,859 seconds. `npm run test` (341 passed), `typecheck`, `lint` and `format:check` are clean.
