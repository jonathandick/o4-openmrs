# Trial 2: the fifteen real modules through `check:module`, with the part "in O3" as it now is

A measurement made on 27 Dec 2026. No module was changed, and no check, scenario or built code. Synthetic data only.

Nothing here is made or endorsed by OpenMRS.

## In short

- **8 of 15 modules pass, 7 are RED.** All 15 pass every other part of the command (the rules, the build, the set-up, the smoke test, the tests, the type check, the browser scenarios). Every RED is in the part "in O3" alone.
- **None of the REDs is a fault in a module.** 11 things failed, and all 11 fail because of how the check opens them. For six of the seven red modules, all of the module's own browser scenarios were then run inside O3, and all passed; for the seventh (`labour-care-guide`), 7 of 85 were run, and passed.
- **One limit makes 10 of the 11.** The check opens a side panel by its name only. Each of these modules' own pages hands its panel at least the patient. Handing over the patient alone would open 9 of the 10, and turn 5 of the 7 red modules green.
- **There is one fault in the check itself, and it is a wrong green, not a wrong RED.** Of the 18 side panels, 8 are said to be `opened` though they were given nothing to work on. Two modules pass partly on that.
- **A green says little about the chart pages.** Each of the 13 was opened for one patient who has nothing for it to show.

## What was run

- Foundation: `modules-in-o3` at `7e37ab9`. Modules: the public `o4-openmrs-modules` repository at `584d704`, read only. O3: the frontend image `docker-compose.yml` pins (reference application 3.8.0). One run of each module.
- For each module, one after another: the test backend put back to its starting state (`harness/reset.sh`), then `npm run check:module -- <folder>`. No other build, browser or check ran beside it. The time is the command's alone, on a machine with four processors.
- The earlier trial is `docs/trials/modules-in-o3.md` on the branch `modules-in-o3-trial` (25 Dec 2026, foundation at `f4eff01`). It ran the part "in O3" alone, when that part opened pages only.
- To find the cause of each RED, the part was run again in a scratch copy of the repository, changed to take a picture of each thing it opened, to open each panel a second time with the patient handed over, and to run the module's own browser scenarios on the O3 it had started. **Those runs explain results; no result in the table comes from them.** They ran three at a time.

## The fifteen modules

Every part of the command that is not "in O3" passed for every module, so the table leaves them out. No page, piece or workspace was `not opened`. "Panel" is a workspace, O3's side panel.

| Module                             | Exit code | Time, s | "in O3", s | Pages opened | Pieces opened | Panels `opened` | What failed                                              | Earlier trial, "in O3"                                        |
| ---------------------------------- | --------- | ------- | ---------- | ------------ | ------------- | --------------- | -------------------------------------------------------- | ------------------------------------------------------------- |
| `labour-care-guide`                | 1         | 611     | 52, RED    | none         | 1 of 2        | 0 of 1          | `labour-care-chart-entry`, `labour-care-entry-workspace` | passed; 0 of 2 pieces opened, 1 panel not named               |
| `critical-care-chart`              | 1         | 158     | 41, RED    | none         | 2 of 2        | 0 of 1          | `critical-care-chart-entry-workspace`                    | passed; 0 of 2 pieces opened, 1 panel not named               |
| `hiv-care-panel`                   | 1         | 155     | 45, RED    | none         | 2 of 2        | 1 of 2          | `hiv-care-panel-enrol`                                   | passed; 0 of 2 pieces opened, 2 panels not named              |
| `hiv-testing-services`             | 1         | 167     | 47, RED    | none         | 2 of 2        | 1 of 2          | `hiv-testing-services-record-test`                       | passed; 0 of 2 pieces opened, 2 panels not named              |
| `nutrition-followup`               | 1         | 199     | 49, RED    | none         | 2 of 2        | 0 of 3          | `nutrition-followup-admit`, `-visit`, `-discharge`       | passed; 0 of 2 pieces opened, 3 panels not named              |
| `procedures-imaging-worklist`      | 0         | 111     | 15, passed | 1 of 1       | 1 of 1        | none            |                                                          | passed; the page opened, 0 of 1 pieces                        |
| `mental-health-followup`           | 1         | 191     | 45, RED    | none         | 2 of 2        | 0 of 2          | `mental-health-followup-session`, `-close`               | passed; 0 of 2 pieces opened, 2 panels not named              |
| `family-and-contacts`              | 0         | 168     | 45, passed | none         | 2 of 2        | 2 of 2          |                                                          | passed; 0 of 2 pieces opened, 2 panels not named              |
| `medication-administration-record` | 0         | 240     | 42, passed | none         | 2 of 2        | 1 of 1          |                                                          | passed; 0 of 2 pieces opened, 1 panel not named               |
| `audit-trail`                      | 0         | 113     | 15, passed | 1 of 1       | 1 of 1        | none            |                                                          | passed; the page opened, 0 of 1 pieces                        |
| `oncology-status`                  | 1         | 174     | 50, RED    | none         | 2 of 2        | 3 of 4          | `oncology-status-cycle`                                  | passed; 0 of 2 pieces opened, 4 panels not named              |
| `theatre-scheduling`               | 0         | 160     | 44, passed | 1 of 1       | 3 of 3        | none            |                                                          | passed; the page opened, 0 of 3 pieces                        |
| `morgue`                           | 0         | 151     | 47, passed | 1 of 1       | 3 of 3        | none            |                                                          | passed; the page opened, 0 of 3 pieces                        |
| `billing`                          | 0         | 157     | 45, passed | 1 of 1       | 3 of 3        | none            |                                                          | passed; the page opened, 0 of 3 pieces                        |
| `pharmacy-dispensing`              | 0         | 148     | 46, passed | 1 of 1       | 3 of 3        | none            |                                                          | passed; the page opened, 0 of 3 pieces                        |
| **All**                            | 8 of 15   | 2,903   | 628        | **6 of 6**   | **31 of 32**  | **8 of 18**     | **11 things in 7 modules**                               | 15 of 15 passed; 6 of 6 pages, 0 of 32 pieces, 0 of 18 panels |

**What changed since the earlier trial, and why.** The modules are the same commit. The part now opens a patient's chart, the app menu and the side panels, and is RED when one of them fails or is not opened. So the seven modules that went from passed to RED did not get worse: those things were not looked at before. The eight that stayed green now have every piece opened, where before none was.

No module declares a changing address, a pattern, an older `workspaces` entry, a modal or `o4Only`, so nothing here tries those.

## Every part, and every thing opened

Each part passed unless it says RED; the figure is seconds. "none" is a part the module does not have.

| Module                             | Rules | Build | Set-up | Smoke test | Tests    | Type check | Browser scenarios | "in O3" |
| ---------------------------------- | ----- | ----- | ------ | ---------- | -------- | ---------- | ----------------- | ------- |
| `labour-care-guide`                | 1     | 29    | 2      | 13         | 16 (176) | 7          | 489 (85)          | RED, 52 |
| `critical-care-chart`              | 1     | 26    | 5      | 18         | 1 (189)  | 5          | 60 (20)           | RED, 41 |
| `hiv-care-panel`                   | 1     | 28    | 4      | 21         | 1 (47)   | 5          | 47 (20)           | RED, 45 |
| `hiv-testing-services`             | 1     | 25    | 4      | 14         | 1 (94)   | 6          | 67 (29)           | RED, 47 |
| `nutrition-followup`               | 1     | 26    | 3      | 12         | 1 (164)  | 6          | 99 (40)           | RED, 49 |
| `procedures-imaging-worklist`      | 1     | 28    | none   | 21         | 1 (129)  | 5          | 39 (25)           | 15      |
| `mental-health-followup`           | 2     | 30    | 4      | 21         | 2 (136)  | 7          | 79 (28)           | RED, 45 |
| `family-and-contacts`              | 1     | 28    | 2      | 19         | 1 (145)  | 6          | 64 (23)           | 45      |
| `medication-administration-record` | 1     | 32    | 4      | 17         | 1 (214)  | 8          | 134 (25)          | 42      |
| `audit-trail`                      | 1     | 29    | 1      | 22         | 1 (149)  | 6          | 37 (20)           | 15      |
| `oncology-status`                  | 1     | 27    | 9      | 11         | 1 (252)  | 6          | 67 (24)           | RED, 50 |
| `theatre-scheduling`               | 1     | 26    | none   | 20         | 2 (357)  | 6          | 59 (28)           | 44      |
| `morgue`                           | 1     | 25    | none   | 20         | 3 (296)  | 6          | 47 (23)           | 47      |
| `billing`                          | 1     | 25    | 2      | 21         | 1 (277)  | 6          | 53 (21)           | 45      |
| `pharmacy-dispensing`              | 1     | 22    | none   | 12         | 2 (388)  | 5          | 58 (22)           | 46      |

In brackets: how many tests or scenarios ran; all passed.

What the account says of each page, piece and side panel, in its order. Nothing was `not opened`.

| Module                             | `opened`                                                                                                                                                                   | `failed`, and the reason                                                                                                                                                                                                                                                                                     |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `labour-care-guide`                | piece `labour-care-record`                                                                                                                                                 | piece `labour-care-chart-entry`: nothing of it is on the screen<br>panel `labour-care-entry-workspace`: a call to the backend failed: 404 /openmrs/ws/rest/v1/visit                                                                                                                                          |
| `critical-care-chart`              | piece `critical-care-chart-entry`<br>piece `critical-care-chart-record`                                                                                                    | panel `critical-care-chart-entry-workspace`: a call to the backend failed: 404 /openmrs/ws/rest/v1/visit                                                                                                                                                                                                     |
| `hiv-care-panel`                   | piece `hiv-care-panel-chart-entry`<br>piece `hiv-care-panel-page`<br>panel `hiv-care-panel-discontinue`                                                                    | panel `hiv-care-panel-enrol`: a call to the backend failed: 400 /openmrs/ws/rest/v1/patient/                                                                                                                                                                                                                 |
| `hiv-testing-services`             | piece `hiv-testing-services-chart-entry`<br>piece `hiv-testing-services-page`<br>panel `hiv-testing-services-record-linkage`                                               | panel `hiv-testing-services-record-test`: a call to the backend failed: 400 /openmrs/ws/rest/v1/patient/                                                                                                                                                                                                     |
| `nutrition-followup`               | piece `nutrition-followup-chart-entry`<br>piece `nutrition-followup-page`                                                                                                  | panel `nutrition-followup-admit`: a call to the backend failed: 400 /openmrs/ws/rest/v1/patient/<br>panel `nutrition-followup-visit`: a call to the backend failed: 400 /openmrs/ws/rest/v1/patient/<br>panel `nutrition-followup-discharge`: a call to the backend failed: 400 /openmrs/ws/rest/v1/patient/ |
| `procedures-imaging-worklist`      | page `procedures-imaging`<br>piece `procedures-imaging-worklist-app-menu-link`                                                                                             |                                                                                                                                                                                                                                                                                                              |
| `mental-health-followup`           | piece `mental-health-followup-chart-entry`<br>piece `mental-health-followup-page`                                                                                          | panel `mental-health-followup-session`: a call to the backend failed: 400 /openmrs/ws/rest/v1/patient/<br>panel `mental-health-followup-close`: a call to the backend failed: 400 /openmrs/ws/rest/v1/patient/                                                                                               |
| `family-and-contacts`              | piece `family-and-contacts-chart-entry`<br>piece `family-and-contacts-page`<br>panel `family-and-contacts-add`<br>panel `family-and-contacts-end`                          |                                                                                                                                                                                                                                                                                                              |
| `medication-administration-record` | piece `medication-administration-record-chart-entry`<br>piece `medication-administration-record-page`<br>panel `medication-administration-record-dose`                     |                                                                                                                                                                                                                                                                                                              |
| `audit-trail`                      | page `audit-trail`<br>piece `audit-trail-app-menu-link`                                                                                                                    |                                                                                                                                                                                                                                                                                                              |
| `oncology-status`                  | piece `oncology-status-chart-entry`<br>piece `oncology-status-page`<br>panel `oncology-status-diagnosis`<br>panel `oncology-status-plan`<br>panel `oncology-status-status` | panel `oncology-status-cycle`: O3 shows "An error has occurred. Please try reloading the page."                                                                                                                                                                                                              |
| `theatre-scheduling`               | page `theatre-list`<br>piece `theatre-scheduling-app-menu-link`<br>piece `theatre-scheduling-chart-entry`<br>piece `theatre-scheduling-chart-page`                         |                                                                                                                                                                                                                                                                                                              |
| `morgue`                           | page `mortuary`<br>piece `morgue-app-menu-link`<br>piece `morgue-chart-entry`<br>piece `morgue-chart-page`                                                                 |                                                                                                                                                                                                                                                                                                              |
| `billing`                          | page `cashier`<br>piece `billing-app-menu-link`<br>piece `billing-chart-entry`<br>piece `billing-chart-page`                                                               |                                                                                                                                                                                                                                                                                                              |
| `pharmacy-dispensing`              | page `pharmacy-dispensing`<br>piece `pharmacy-dispensing-app-menu-link`<br>piece `pharmacy-dispensing-chart-entry`<br>piece `pharmacy-dispensing-chart-page`               |                                                                                                                                                                                                                                                                                                              |

## The REDs, by cause

### 1. A real fault in the module: none

How that was tried: each red module's own browser scenarios, written for O4, were run on the O3 the check had started. They click the module's own buttons, so each panel gets what its page hands it, and they fill in and save.

| Red module               | Its own scenarios, run in O3 |
| ------------------------ | ---------------------------- |
| `critical-care-chart`    | 20 of 20 passed              |
| `hiv-care-panel`         | 20 of 20 passed              |
| `hiv-testing-services`   | 29 of 29 passed              |
| `nutrition-followup`     | 40 of 40 passed              |
| `mental-health-followup` | 28 of 28 passed              |
| `oncology-status`        | 24 of 24 passed              |
| `labour-care-guide`      | 7 run of 85, all passed      |

The eight green modules' own scenarios were run the same way, and all passed: `procedures-imaging-worklist` 25, `family-and-contacts` 23, `medication-administration-record` 25, `audit-trail` 20, `theatre-scheduling` 28, `morgue` 23, `billing` 21, `pharmacy-dispensing` 22. With the seven above, that is 355 scenarios run in O3 and none failed.

For `labour-care-guide` the seven are the entry in the menu, starting a record, recording in the side panel, answers saved as codes, and a missing setting. The other 78 were left out for time, so a fault in O3 that only they would show is not ruled out.

So a user of O3 would see none of the 11 failures. One thing is worth knowing all the same: the modules' code expects a panel handed nothing to be handed `null`, and O3 hands an empty object when it is handed nothing (`props: workspaceProps ?? {}` in its framework). That is why `oncology-status-cycle` throws. No button in any module opens a panel that way.

### 2. A limit of the check: 11 things in 7 modules

| Limit                                                                | Things RED | Modules RED by it          | Modules it touches                                                                                                     |
| -------------------------------------------------------------------- | ---------- | -------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| **A. A panel is opened with nothing handed to it**, by its name only | 10 panels  | **7**: every red module    | **9**: every module that has a panel (18 panels)                                                                       |
| **B. One patient's chart**, that of a boy of five                    | 1 piece    | **1**: `labour-care-guide` | 13 have a chart page; for `labour-care-guide` and `oncology-status` the page says only that it is not for this patient |
| **C. That patient has no active visit**                              | 0          | 0                          | **3** say so on the page: `critical-care-chart`, `billing`, and `labour-care-guide` once the patient is a woman        |
| D. A piece in a place the check does not look                        | 0          | 0                          | 0                                                                                                                      |
| E. A setting that must be on for a piece to show                     | 0          | 0                          | 0: each module's site settings reached O3                                                                              |

**A, thing by thing.** "With the patient" is the scratch copy's second try, with the patient's identifier handed over and nothing else.

| Panel                                                                | What the check said                                                      | What stood on the screen                                         | With the patient |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------ | ---------------------------------------------------------------- | ---------------- |
| `labour-care-entry-workspace`, `critical-care-chart-entry-workspace` | failed, `404 /openmrs/ws/rest/v1/visit`                                  | The record could not be read                                     | opened           |
| `hiv-care-panel-enrol`, `hiv-testing-services-record-test`           | failed, `400 /openmrs/ws/rest/v1/patient/`                               | The form, its lists empty                                        | opened           |
| `nutrition-followup-admit`, `-visit`, `-discharge`                   | failed, the same                                                         | The form                                                         | opened           |
| `mental-health-followup-session`, `-close`                           | failed, the same                                                         | The form; for `-close`, an episode with no start and no sessions | opened           |
| `oncology-status-cycle`                                              | failed, O3 shows "An error has occurred. Please try reloading the page." | O3's error                                                       | failed, the same |

The calls failed because the patient's identifier in them was empty (`visit?patient=`, `patient/?v=`). The account leaves out what follows the `?`, so its line reads as a backend fault, and an author cannot see from it that the patient was missing.

Handing over the patient would turn five modules green: `critical-care-chart`, `hiv-care-panel`, `hiv-testing-services`, `nutrition-followup`, `mental-health-followup`. `labour-care-guide` also needs a woman's chart (tried in the scratch copy with `SMOKE_PATIENT` naming a made-up woman of the test backend: the menu entry opened). `oncology-status` also needs a treatment plan.

The patient is all that the page itself hands over for 7 of the 18 panels. The other 11 get more: the enrolment to end, the test to link, the order whose dose is given. For those, opened with the patient alone would still be the wrong green of the next section. Only the module can say what else its panel needs, or the check can open the panel as a user does, by the module's own button.

**B and C, what the greens stand on.** The patient has none of what these modules are about: no active visit, no drug order, no enrolment they look for. So all 13 chart pages were opened in their empty state ("No HIV test recorded", "No inpatient medication orders", "This patient is not in the oncology programme"). That is a page drawn with its data read, as rule 30 asks. It does not show a grid, a list or a score drawn in O3.

### 3. A fault in the check itself: one, a wrong green

**The part says `opened` of a panel that has nothing in it to work on.** It is limit A seen from the other side: a panel that calls the backend for its patient fails, and one that waits quietly for what its page hands it passes.

- **Evidence.** `medication-administration-record` passes with `opened the workspace medication-administration-record-dose`. On the screen stood: Record a dose; Outcome, with only "Given" to choose; Recorded by Super User; Cancel; and Save, greyed. No drug, no dose, no time due.
- **How many.** 8 of the 18 panels, in 5 modules: `hiv-care-panel-discontinue`, `hiv-testing-services-record-linkage` (it reads "Positive test ," with no date and no place), `family-and-contacts-add` and `-end`, `medication-administration-record-dose`, `oncology-status-diagnosis`, `-plan` and `-status`. Two of the five modules are green: `family-and-contacts` and `medication-administration-record`.
- **Why it matters.** Rule 30 says that a piece must draw with no error and read its data. These drew, and had no data to read. A panel that breaks in O3 only when it has a real order in it would pass.
- **Where.** `openWorkspaces` in `scripts/module-check/in-o3.mjs`, and the opener, which calls `launchWorkspace2(name)`. The design note (`docs/design/modules-in-o3.md`) says that a module with a panel that needs something handed to it is RED though it may work. It may also be green though the panel was not really tried.
- **Not a harm seen.** Both green modules' own scenarios pass in O3.

Nothing else the account said was found to be untrue. The scratch copy's pictures agree with it on every page and piece, and its second run gave the same result for every one of the 56 things.

## Which limits are worth lifting

By the number of modules each hits:

1. **A, the panel that is handed nothing: 7 modules RED, 9 touched, 2 wrongly green.** Handing over the patient is the small step and turns 5 green. It does not mend the wrong green for the 11 panels that need more.
2. **B, the one patient: 1 module RED, 13 opened empty.** `labour-care-guide` cannot pass today, whatever its author does, but by moving the whole command to another patient with `SMOKE_PATIENT`, which also moves the smoke test and was not tried on the command.
3. **C, no visit: none RED.** It would make three greens say more.
4. **D and E: none.** No reason to build for them yet.

## What these results do not show

- Whether the results hold a second time: each module had one run of the real command. The part "in O3" ran again for each in the scratch copy, with the same results.
- What the modules look like in O3. "Drawn" is not "looks right". One picture shows a module's menu entry in the chart with no icon, and out of line with O3's own entries. Whether it is so in O4 too was not looked at.
- Any other version of O3, or another backend.

## What a module's author must do today to pass

1. Follow the contract: `npm run lint:module -- <folder>` must be clean before anything else is worth running.
2. Have at least one test file and one browser scenario, no type error, and no check file that neither runner can run.
3. Name in `o4Check` the set-up script and site settings the module needs, and make the script safe to run twice.
4. Give each page a whole address: one with a changing part is not opened, and something else must be.
5. Put each piece on the home page, in the app or help menu, on the module's own page, on the patient's chart, or behind the module's own menu entry (`meta.slot` and `meta.path`).
6. Make each piece draw something for Joshua Johnson, a boy of five with no visit and no orders: a sentence that says why there is nothing is enough, an empty place is RED.
7. Let no call to the backend answer 400 or more on any of those screens, even one the page can do without.
8. Declare side panels under `workspaces2`, each with its window in `workspaceWindows2`, and none under `workspaces`.
9. Make each side panel draw when it is handed an empty object: call nothing until there is a patient, and read no field of a thing that may be missing. This serves the check, not a user; it is what the check asks today.
10. If the module cannot work in O3, say so in `o4Only`, in one sentence; and never read a green as more than "it was drawn once, for one patient, with nothing in it".
