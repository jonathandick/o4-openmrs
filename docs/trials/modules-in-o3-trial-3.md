# Trial 3: the fifteen real modules through `check:module`, and their own scenarios inside O3

A measurement made on 28 and 29 Dec 2026 (UTC). No module was changed, and no check, scenario or built code. Made-up data only.

Nothing here is made or endorsed by OpenMRS.

## In short

- **15 of 15 modules pass the whole command. None is RED.** (Trial 2, on 27 Dec: 8 of 15.)
- **15 of 15 pass the part "in O3".** 6 pages, 32 pieces and 18 side panels were `opened`; nothing failed and nothing was `not opened`.
- **There is no RED to lay on a module, on the check or on a declaration.**
- **Each module's own browser scenarios, run inside O3: 433 of 433 passed, in all 15 modules.** None failed, was skipped or wavered. The repository has no command for this: it was done in a changed copy of the repository, kept outside it.
- **What can be said:** on this one O3 release, with made-up data, each of the fifteen modules, added alone and with none of its files edited, works inside O3 as far as its own scenarios look. It is not a promise about any other O3, or about a real site.

## What was run

- Foundation: `main` at `d0a08ad`. Modules: the public `o4-openmrs-modules` repository at `c5d5c99`, read only. O3: the frontend image `docker-compose.yml` pins (reference application 3.8.0). One run of each module.
- For each module, one after another: the test backend put back to its starting state (`harness/reset.sh`), then `npm run check:module -- <folder>`. No other build, browser or check ran beside it. The time is the command's alone, on a machine with four processors.
- "Unchanged O3" means this: O3's published frontend image, with the module's O3 version added to its list of modules. The O3 version is what `module:for-o3` builds from the module's own files. For a module with side panels the part also adds its own small helper, to ask O3 to open them. The gateway in front is a few lines of the check's own, not O3's gateway image.

### The module's scenarios inside O3: how

The part "in O3" starts O3, opens things and removes it; the module's scenarios are not run there (rule 30). The scenario runner takes the site's address from the environment, but nothing keeps O3 up for it. So, in a copy of the repository outside it, the part was changed to start the same O3 and then, in place of opening things, run the module's scenarios with the repository's runner and the module's own browser settings. Before each module: the backend reset, then the module's set-up. One at a time. None of that copy is committed.

One module needed two more things in the copy. `labour-care-guide`'s scenarios read the site's settings under the module's own file name (`labour-care.config.json`) and, before they start, look for the O4 build folder that `check:module` leaves beside them. O3 was therefore given the settings under that name, and a stand-in folder was put where the scenarios look. The other fourteen ran with no such change.

## The fifteen modules

"Panel" is a workspace, O3's side panel.

| Module                             | Exit code      | Time, s | "in O3", s | Pages opened | Pieces opened | Panels opened | Own scenarios passed in O3 |
| ---------------------------------- | -------------- | ------- | ---------- | ------------ | ------------- | ------------- | -------------------------- |
| `labour-care-guide`                | 0              | 521     | 39         | none         | 2             | 1             | 85 of 85                   |
| `critical-care-chart`              | 0              | 128     | 39         | none         | 2             | 1             | 20 of 20                   |
| `hiv-care-panel`                   | 0              | 134     | 42         | none         | 2             | 2             | 20 of 20                   |
| `hiv-testing-services`             | 0              | 153     | 42         | none         | 2             | 2             | 29 of 29                   |
| `nutrition-followup`               | 0              | 170     | 45         | none         | 2             | 3             | 40 of 40                   |
| `procedures-imaging-worklist`      | 0              | 85      | 13         | 1            | 1             | none          | 25 of 25                   |
| `mental-health-followup`           | 0              | 144     | 41         | none         | 2             | 2             | 28 of 28                   |
| `family-and-contacts`              | 0              | 123     | 41         | none         | 2             | 2             | 23 of 23                   |
| `medication-administration-record` | 0              | 196     | 39         | none         | 2             | 1             | 25 of 25                   |
| `audit-trail`                      | 0              | 80      | 12         | 1            | 1             | none          | 20 of 20                   |
| `oncology-status`                  | 0              | 144     | 47         | none         | 2             | 4             | 24 of 24                   |
| `theatre-scheduling`               | 0              | 125     | 43         | 1            | 3             | none          | 28 of 28                   |
| `morgue`                           | 0              | 117     | 42         | 1            | 3             | none          | 23 of 23                   |
| `billing`                          | 0              | 132     | 44         | 1            | 3             | none          | 21 of 21                   |
| `pharmacy-dispensing`              | 0              | 144     | 45         | 1            | 3             | none          | 22 of 22                   |
| **All**                            | 15 of 15 are 0 | 2,396   | 574        | 6            | 32            | 18            | 433 of 433                 |

## Every part, and every thing opened

Each part passed; the figure is seconds. "none" is a part the module does not have. In brackets: how many tests or scenarios ran; all passed. The scenarios in this table ran on O4, as the command runs them.

| Module                             | Rules | Build | Set-up | Smoke test | Tests    | Type check | Browser scenarios (on O4) | "in O3" |
| ---------------------------------- | ----- | ----- | ------ | ---------- | -------- | ---------- | ------------------------- | ------- |
| `labour-care-guide`                | 1     | 21    | 1      | 16         | 12 (176) | 5          | 425 (85)                  | 39      |
| `critical-care-chart`              | 0     | 21    | 4      | 11         | 1 (189)  | 5          | 45 (20)                   | 39      |
| `hiv-care-panel`                   | 1     | 24    | 3      | 15         | 0 (47)   | 5          | 42 (20)                   | 42      |
| `hiv-testing-services`             | 1     | 24    | 3      | 17         | 2 (94)   | 5          | 57 (29)                   | 42      |
| `nutrition-followup`               | 1     | 24    | 3      | 11         | 1 (164)  | 6          | 78 (40)                   | 45      |
| `procedures-imaging-worklist`      | 1     | 20    | none   | 14         | 0 (129)  | 5          | 30 (25)                   | 13      |
| `mental-health-followup`           | 1     | 22    | 4      | 9          | 1 (136)  | 5          | 59 (28)                   | 41      |
| `family-and-contacts`              | 1     | 19    | 1      | 9          | 1 (145)  | 5          | 44 (23)                   | 41      |
| `medication-administration-record` | 1     | 21    | 3      | 16         | 1 (214)  | 5          | 108 (25)                  | 39      |
| `audit-trail`                      | 1     | 21    | 1      | 9          | 1 (149)  | 5          | 29 (20)                   | 12      |
| `oncology-status`                  | 1     | 20    | 7      | 16         | 1 (252)  | 5          | 46 (24)                   | 47      |
| `theatre-scheduling`               | 1     | 19    | none   | 12         | 1 (357)  | 5          | 43 (28)                   | 43      |
| `morgue`                           | 1     | 19    | 1      | 10         | 2 (296)  | 5          | 36 (23)                   | 42      |
| `billing`                          | 1     | 23    | 2      | 11         | 1 (277)  | 6          | 42 (21)                   | 44      |
| `pharmacy-dispensing`              | 1     | 22    | 1      | 15         | 1 (388)  | 6          | 51 (22)                   | 45      |

What the account says of each page, piece and side panel, copied from the output:

**`labour-care-guide`**

```text
in O3: the patient whose chart is opened: Comfort Madeuplabour, because the module says: The labour care record is offered only for a patient recorded as female, and the set-up gives this made-up one a record.
in O3: opened the piece labour-care-chart-entry
in O3: opened the piece labour-care-record (it shows what the module declares: "Made-up risk factor for the in O3 check")
in O3: opened the workspace labour-care-entry-workspace (handed the patient only; it read the patient's record (GET /ws/rest/v1/visit?patient=9abcb6e5-b445-430d-b70f-75964220b333&includeInactive=false&v=custom:(uuid,startDatetime,location:(uuid))))
```

**`critical-care-chart`**

```text
in O3: the patient whose chart is opened: Rhoda Madeupcritical, because the module says: The set-up gives this made-up patient an admission and a chart holding a weight.
in O3: opened the piece critical-care-chart-entry
in O3: opened the piece critical-care-chart-record (it shows what the module declares: "83.7 kg")
in O3: opened the workspace critical-care-chart-entry-workspace (handed the patient only; it read the patient's record (GET /ws/rest/v1/visit?patient=3ebcabd7-cec4-4c47-805a-2c5e182dce40&includeInactive=false&v=custom:(uuid,startDatetime,location:(uuid))))
```

**`hiv-care-panel`**

```text
in O3: the patient whose chart is opened: Janet Madeuphivcare, because the module says: The set-up enrols this made-up patient in the HIV programme with a CD4 count.
in O3: opened the piece hiv-care-panel-chart-entry
in O3: opened the piece hiv-care-panel-page (it shows what the module declares: "437")
in O3: opened the workspace hiv-care-panel-enrol (handed the patient only; it read the patient's record (GET /ws/rest/v1/patient/47bcb75a-0167-43d4-9866-5b0f68e1724c?v=custom:(person:(birthdate))))
in O3: opened the workspace hiv-care-panel-discontinue (handed the patient and enrolmentId, enrolled; it shows what the module declares: "Date discontinued")
```

**`hiv-testing-services`**

```text
in O3: the patient whose chart is opened: Peris Madeuphivtest, because the module says: The set-up records one HIV test for this made-up patient.
in O3: opened the piece hiv-testing-services-chart-entry
in O3: opened the piece hiv-testing-services-page (it shows what the module declares: "Last test negative 4 Mar 2025.")
in O3: opened the workspace hiv-testing-services-record-test (handed the patient only; it read the patient's record (GET /ws/rest/v1/patient/08b22943-cba5-496e-b7f6-3650e7703f61?v=custom:(person:(birthdate))))
in O3: opened the workspace hiv-testing-services-record-linkage (handed the patient and encounterUuid, datetime, testingPointName; it shows what the module declares: "Made-up testing point")
```

**`nutrition-followup`**

```text
in O3: the patient whose chart is opened: Zuri Madeupnutrition, because the module says: The programme is for a young child, and the set-up admits this made-up one to it.
in O3: opened the piece nutrition-followup-chart-entry
in O3: opened the piece nutrition-followup-page (it shows what the module declares: "73.4 cm")
in O3: opened the workspace nutrition-followup-admit (handed the patient only; it read the patient's record (GET /ws/rest/v1/encounter?patient=90935baa-d5bd-4e3b-8a8d-c54d0b78737d&encounterType=c54e59d1-506f-49c6-9ea7-a91c21616cd0&limit=100&v=custom:(uuid,encounterDatetime,encounterType:(uuid),obs:(uuid,concept:(uuid),value,obsDatetime))))
in O3: opened the workspace nutrition-followup-visit (handed the patient only; it read the patient's record (GET /ws/rest/v1/encounter?patient=90935baa-d5bd-4e3b-8a8d-c54d0b78737d&encounterType=c54e59d1-506f-49c6-9ea7-a91c21616cd0&limit=100&v=custom:(uuid,encounterDatetime,encounterType:(uuid),obs:(uuid,concept:(uuid),value,obsDatetime))))
in O3: opened the workspace nutrition-followup-discharge (handed the patient only; it read the patient's record (GET /ws/rest/v1/encounter?patient=90935baa-d5bd-4e3b-8a8d-c54d0b78737d&encounterType=c54e59d1-506f-49c6-9ea7-a91c21616cd0&limit=100&v=custom:(uuid,encounterDatetime,encounterType:(uuid),obs:(uuid,concept:(uuid),value,obsDatetime))))
```

**`procedures-imaging-worklist`**

```text
in O3: opened the page procedures-imaging
in O3: opened the piece procedures-imaging-worklist-app-menu-link
```

**`mental-health-followup`**

```text
in O3: the patient whose chart is opened: Naomi Madeupmentalhealth, because the module says: The set-up records one session for this made-up patient.
in O3: opened the piece mental-health-followup-chart-entry
in O3: opened the piece mental-health-followup-page (it shows what the module declares: "Made-up plan for the in O3 check")
in O3: opened the workspace mental-health-followup-session (handed the patient and kind, notBefore; it shows what the module declares: "Record a session")
in O3: opened the workspace mental-health-followup-close (handed the patient and notBefore, start, sessions, baselineScore, latestScore, cgiS, cgiI; it shows what the module declares: "Episode started 5 Jan 2026, 2 sessions", "PHQ-9: baseline 15, latest 8")
```

**`family-and-contacts`**

```text
in O3: the patient whose chart is opened: Esther Madeupfamily, because the module says: The set-up records a made-up partner for this made-up patient.
in O3: opened the piece family-and-contacts-chart-entry
in O3: opened the piece family-and-contacts-page (it shows what the module declares: "Daudi Madeupcontact")
in O3: opened the workspace family-and-contacts-add (handed the patient and current; it shows what the module declares: "Search by name or identifier")
in O3: opened the workspace family-and-contacts-end (handed the patient and relationshipId, name, label, startDate; it shows what the module declares: "Made-up contact")
```

**`medication-administration-record`**

```text
in O3: the patient whose chart is opened: Joyce Madeupmedication, because the module says: The set-up gives this made-up patient an inpatient drug order.
in O3: opened the piece medication-administration-record-chart-entry
in O3: opened the piece medication-administration-record-page (it shows what the module declares: "Made-up instructions for the in O3 check")
in O3: opened the workspace medication-administration-record-dose (handed the patient and orderId, due, order, notGivenReasons, heldReasons; it shows what the module declares: "Made-up paracetamol", "500 mg")
```

**`audit-trail`**

```text
in O3: opened the page audit-trail
in O3: opened the piece audit-trail-app-menu-link
```

**`oncology-status`**

```text
in O3: the patient whose chart is opened: Miriam Madeuponcology, because the module says: The set-up enrols this made-up patient in the oncology programme and records a treatment plan.
in O3: opened the piece oncology-status-chart-entry
in O3: opened the piece oncology-status-page (it shows what the module declares: "Made-up plan for the in O3 check")
in O3: opened the workspace oncology-status-diagnosis (handed the patient and enrolmentId, recorded, recordedStatus, plan, course, diagnoses, deferralReasons, settings; it shows what the module declares: "Made-up diagnosis")
in O3: opened the workspace oncology-status-plan (handed the patient and enrolmentId, recorded, recordedStatus, plan, course, diagnoses, deferralReasons, settings; it shows what the module declares: "This replaces Made-up plan (2 of 6 cycles given).")
in O3: opened the workspace oncology-status-cycle (handed the patient and enrolmentId, recorded, recordedStatus, plan, course, diagnoses, deferralReasons, settings; it shows what the module declares: "Cycle 3 of 6 · Made-up plan")
in O3: opened the workspace oncology-status-status (handed the patient and enrolmentId, recorded, recordedStatus, plan, course, diagnoses, deferralReasons, settings; it shows what the module declares: "Recorded: On treatment since 5 Jan 2026")
```

**`theatre-scheduling`**

```text
in O3: opened the page theatre-list
in O3: opened the piece theatre-scheduling-app-menu-link
in O3: opened the piece theatre-scheduling-chart-entry
in O3: opened the piece theatre-scheduling-chart-page (it shows what the module declares: "No theatre booking for this patient.")
```

**`morgue`**

```text
in O3: the patient whose chart is opened: Naomi Madeupmorgue, because the module says: The set-up records the death of this made-up patient, with a made-up cause.
in O3: opened the page mortuary
in O3: opened the piece morgue-app-menu-link
in O3: opened the piece morgue-chart-entry
in O3: opened the piece morgue-chart-page (it shows what the module declares: "Made-up cause of death for the in O3 check")
```

**`billing`**

```text
in O3: the patient whose chart is opened: Stella Madeupbilling, because the module says: The set-up raises one bill for this made-up patient.
in O3: opened the page cashier
in O3: opened the piece billing-app-menu-link
in O3: opened the piece billing-chart-entry
in O3: opened the piece billing-chart-page (it shows what the module declares: "Wound dressing ×3")
```

**`pharmacy-dispensing`**

```text
in O3: the patient whose chart is opened: Lydia Madeupdispensing, because the module says: The set-up gives this made-up patient a drug order.
in O3: opened the page pharmacy-dispensing
in O3: opened the piece pharmacy-dispensing-app-menu-link
in O3: opened the piece pharmacy-dispensing-chart-entry
in O3: opened the piece pharmacy-dispensing-chart-page (it shows what the module declares: "Amoxicillin 500mg", "37 Tablet")
```

## The REDs

None. In trial 2 seven modules were RED, all in the part "in O3". Since then the part hands each panel the patient and what the module declares, opens the patient the module names, and wants a chart page to show a declared text (`docs/design/modules-in-o3-amendment-4.md`); and the modules declare these. So the two trials do not measure the same thing: more is asked now, and the modules say more about themselves. No module was wavering, so nothing was run three times.

## What the greens stand on

From the account and the modules' own declarations (`o4Check.inO3` in each `package.json`).

- **Panels: 7 of 18** were handed the patient only and are `opened` because the module's script read that patient's record. This says it asked for the right patient, not that everything it needs was drawn.
- **Panels: 11 of 18** are `opened` because a declared text is on them. What they are handed beyond the patient is made up in the declaration (where an id is wanted, one such as `made-up-enrolment`) and is in no backend, so none of these shows a record being read back or saved. Three of the texts are a panel's own wording, not a record: "Date discontinued" (`hiv-care-panel-discontinue`), "Record a session" (`mental-health-followup-session`) and "Search by name or identifier" (`family-and-contacts-add`).
- **Chart pages: 12 of 13** show a text of a record or of what was worked out from one. **One does not:** `theatre-scheduling`'s declared text is "No theatre booking for this patient.", its empty page. The check counts it green; it shows that the page drew, not that it shows a booking.
- Saving, and what a panel does after a click, is covered only by the module's own scenarios, which did run in O3.

## What this does and does not show

It shows that, on O3 reference application 3.8.0 and the test backend of this repository, each of the fifteen modules builds into an O3 version from its files as they are, that O3 opens every page, piece and panel it declares, and that the module's own 433 browser scenarios pass there as they do on O4.

It does not show more than that. Each module was run once, and alone: no two of the fifteen were put in one O3 together. O3 had its demonstration configuration and the module's own test settings; a site's own O3 configuration was never tried, nor another O3 or framework version, another backend, or a real site's other modules. Every user was the administrator, so privileges were not tried; the language was not varied; nobody judged how the screens look. The part "in O3" opens one made-up patient for each module, on a backend that already holds what the module's scenarios saved there. Four modules (`procedures-imaging-worklist`, `audit-trail`, `theatre-scheduling`, `morgue`) make up all or some of their records inside themselves, so for those records a green says nothing about a backend. The scenarios are the modules' own, were written for O4, and catch only what they look for.
