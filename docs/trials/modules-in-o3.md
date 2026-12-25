# Trial: the demonstration modules put through the O3 version

A measurement made on 25 Dec 2026. Nothing was fixed: not a module, not the command, not a check. Synthetic data only.

## In three figures

| Question                | Answer                                                                  |
| ----------------------- | ----------------------------------------------------------------------- |
| Made by `module:for-o3` | **15 of 15** modules (4 of them mocked, made with `--allow-mocked`)     |
| The part "in O3" passed | **15 of 15**                                                            |
| Every page opened       | **6 of 6** modules that declare a page. The other **9** declare no page |

**The passes say much less than they look.** Of the 32 pieces the modules declare, **none was opened**. For the 9 modules with no page, **nothing of the module was drawn at all**, and their part "in O3" still passed. So 6 of 15 modules have something shown to work in O3, and that is their one page each. No module has everything it declares shown to work.

## What was run

- Foundation: `modules-in-o3` at `f4eff01`. Modules: the public `o4-openmrs-modules` repository at `584d704`, read only.
- O3: the frontend image `docker-compose.yml` pins (reference application 3.8.0), against the Docker test backend, reset once (`harness/reset.sh`) before the first module. The modules then shared that backend.
- Modules in the order of the modules repository's README. Its table lists `billing` twice (one row says nothing is built); the folder is one module, with code, and is counted once.
- Step 1: `npm run module:for-o3 -- <folder> --out <scratch folder>`. It took 1.5 to 2.1 s for each module. No module was refused.
- Step 2: the part "in O3" alone, for each module: its set-up script (`o4Check.setUp`), where it names one, then `node scripts/module-check/in-o3.mjs <folder> <work folder> <account file>`, which is what `check:module` runs as that part. Every set-up exited 0. The longest module took about a minute; none hung.
- **Not run:** the other parts of `check:module` (the rules, the O4 build, the tests, the type check, the smoke test, the browser scenarios). The command applies the contract's rules itself. Nothing here says whether these modules are green on `check:module` as a whole.

## The modules

Size is the package file / its files unpacked, in kB; each package holds 5 files, 3 of them scripts. Every piece listed was reported **not opened**, with the reason "it is not on the home page, in the help menu or on the module's pages" and its slot. No page and no piece was reported as opened with an error. The last column counts the workspaces the module declares, which the check does not open and does not name. No module declares a modal.

| Module                             | Command                         | Size       | "in O3" | Page                                   | Pieces, all not opened (slot)                                                                                                                                                                            | Workspaces |
| ---------------------------------- | ------------------------------- | ---------- | ------- | -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| `labour-care-guide`                | made                            | 32.0 / 127 | passed  | none declared                          | `labour-care-chart-entry` (patient-chart-dashboard-slot)<br>`labour-care-record` (patient-chart-labour-care-dashboard-slot)                                                                              | 1          |
| `critical-care-chart`              | made                            | 23.6 / 89  | passed  | none declared                          | `critical-care-chart-entry` (patient-chart-dashboard-slot)<br>`critical-care-chart-record` (patient-chart-critical-care-chart-dashboard-slot)                                                            | 1          |
| `hiv-care-panel`                   | made                            | 17.3 / 66  | passed  | none declared                          | `hiv-care-panel-chart-entry` (patient-chart-dashboard-slot)<br>`hiv-care-panel-page` (patient-chart-hiv-care-dashboard-slot)                                                                             | 2          |
| `hiv-testing-services`             | made                            | 19.3 / 72  | passed  | none declared                          | `hiv-testing-services-chart-entry` (patient-chart-dashboard-slot)<br>`hiv-testing-services-page` (patient-chart-hiv-testing-dashboard-slot)                                                              | 2          |
| `nutrition-followup`               | made                            | 23.7 / 85  | passed  | none declared                          | `nutrition-followup-chart-entry` (patient-chart-dashboard-slot)<br>`nutrition-followup-page` (patient-chart-nutrition-dashboard-slot)                                                                    | 3          |
| `procedures-imaging-worklist`      | made (mocked, `--allow-mocked`) | 18.0 / 61  | passed  | `procedures-imaging`: opened and drew  | `procedures-imaging-worklist-app-menu-link` (app-menu-slot)                                                                                                                                              | -          |
| `mental-health-followup`           | made                            | 20.8 / 76  | passed  | none declared                          | `mental-health-followup-chart-entry` (patient-chart-dashboard-slot)<br>`mental-health-followup-page` (patient-chart-mental-health-followup-dashboard-slot)                                               | 2          |
| `family-and-contacts`              | made                            | 20.4 / 74  | passed  | none declared                          | `family-and-contacts-chart-entry` (patient-chart-dashboard-slot)<br>`family-and-contacts-page` (patient-chart-family-and-contacts-dashboard-slot)                                                        | 2          |
| `medication-administration-record` | made                            | 18.0 / 61  | passed  | none declared                          | `medication-administration-record-chart-entry` (patient-chart-dashboard-slot)<br>`medication-administration-record-page` (patient-chart-medication-administration-record-dashboard-slot)                 | 1          |
| `audit-trail`                      | made (mocked, `--allow-mocked`) | 19.3 / 64  | passed  | `audit-trail`: opened and drew         | `audit-trail-app-menu-link` (app-menu-slot)                                                                                                                                                              | -          |
| `oncology-status`                  | made                            | 22.2 / 79  | passed  | none declared                          | `oncology-status-chart-entry` (patient-chart-dashboard-slot)<br>`oncology-status-page` (patient-chart-oncology-status-dashboard-slot)                                                                    | 4          |
| `theatre-scheduling`               | made (mocked, `--allow-mocked`) | 25.5 / 91  | passed  | `theatre-list`: opened and drew        | `theatre-scheduling-app-menu-link` (app-menu-slot)<br>`theatre-scheduling-chart-entry` (patient-chart-dashboard-slot)<br>`theatre-scheduling-chart-page` (patient-chart-theatre-bookings-dashboard-slot) | -          |
| `morgue`                           | made (mocked, `--allow-mocked`) | 23.5 / 93  | passed  | `mortuary`: opened and drew            | `morgue-app-menu-link` (app-menu-slot)<br>`morgue-chart-entry` (patient-chart-dashboard-slot)<br>`morgue-chart-page` (patient-chart-mortuary-dashboard-slot)                                             | -          |
| `billing`                          | made                            | 23.9 / 97  | passed  | `cashier`: opened and drew             | `billing-app-menu-link` (app-menu-slot)<br>`billing-chart-entry` (patient-chart-dashboard-slot)<br>`billing-chart-page` (patient-chart-bills-dashboard-slot)                                             | -          |
| `pharmacy-dispensing`              | made                            | 24.6 / 102 | passed  | `pharmacy-dispensing`: opened and drew | `pharmacy-dispensing-app-menu-link` (app-menu-slot)<br>`pharmacy-dispensing-chart-entry` (patient-chart-dashboard-slot)<br>`pharmacy-dispensing-chart-page` (patient-chart-dispensing-dashboard-slot)    | -          |

## Failures, by cause

There were no failures: nothing was refused, no part was red, nothing opened showed an error. What stands between these results and "works in O3" is what was not opened, grouped here by cause, most common first. "Where the cause lies" is a reading of the check's code (`scripts/module-check/in-o3.mjs`), not of a fix that was tried.

| Cause                                                         | What it leaves unopened                                        | Modules                                                     | Where the cause lies                                                                  |
| ------------------------------------------------------------- | -------------------------------------------------------------- | ----------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| No patient's chart is opened                                  | 26 pieces (the chart's menu entries and the pages behind them) | 13: all but `audit-trail` and `procedures-imaging-worklist` | the check. The design note says so                                                    |
| Workspaces are not opened, and the account does not list them | 18 workspaces (the side panels, where recording is done)       | 9: those with a number in the last column                   | the check, by design                                                                  |
| The app menu is not opened                                    | 6 pieces (`app-menu-slot` links)                               | 6: those with a page                                        | the check: it looks on the home page, in the help menu and on the module's pages only |

None of these is shown to be a fault in a module, in the command or in O3. Equally, none of these pieces or workspaces is shown to work.

## What these results do not show

- Whether any chart page, chart menu entry, app menu link or workspace draws or saves in O3.
- For the 9 modules with no page: whether O3 ever loaded the module's script. The check waits for the module's name in the import map, then looks for pieces; its account says nothing about the script. A library the O3 app does not share could go unseen.
- Whether a page that drew is right. "Drawn" means something of the page's own is on the screen, none of O3's error words are, and no call to the backend failed. No page was used: no form filled, nothing saved.
- Whether a module's site settings took effect in O3, or what a module looks like there (styles, translations).
- Any O3 version other than the one pinned, or any backend other than the test backend.
- Stability: each module was run once.
