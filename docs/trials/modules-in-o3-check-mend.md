# The mended part "in O3", tried: the prediction beside the result

Run on 27 Dec 2026, on the branch `modules-in-o3-check-mend`, for `docs/design/modules-in-o3-amendment-4.md`. Made-up data only. No module was changed: the modules are the public `o4-openmrs-modules` repository at `584d704`, read only.

Nothing here is made or endorsed by OpenMRS.

## In short

- **The prediction held for all ten modules run: 10 of 10.** With the modules as they are, 3 of the 7 that were RED go green, 2 that were green go RED (they were wrong greens), and 4 stay RED. With the five modules with no panel that were not run, which the change does not touch, that is **9 of 15 green, 6 RED**, as predicted.
- **No RED is a fault in a module.** Five are panels whose module has not yet said what its page hands them. One is the piece hidden for a boy.
- **Green is reachable by declaring.** Copies of three modules with a declaration added, and no other change, went green: `medication-administration-record`, `hiv-testing-services`, `labour-care-guide`.
- **The wrong-patient rule works both ways** on a copy handed another made-up patient: RED with nothing declared, green with the module's sentence.

## What was run, and what was not

- **Only the part "in O3"**: for each module its set-up script, then `scripts/module-check/in-o3.mjs`. Not the whole of `check:module`: the other parts are not changed by this work, and all passed for all fifteen in trial 2.
- One run each. The backend was reset once at the start, not between modules; the modules' set-ups add concepts and settings only.
- `procedures-imaging-worklist`, `theatre-scheduling`, `morgue`, `billing` and `pharmacy-dispensing` were not run: they have no panel. `audit-trail`, which has none either, was run to see that nothing moved.
- **Of the existing scenarios, 26 were run on the change and all passed** (19.4 minutes): those of `e2e/o4-modules/command/pieces-in-o3.scenario.ts` and `mistaken-in-o3.scenario.ts`, the two files that open pieces and workspaces through the whole of `check:module`. The rest of `check:o4-modules`, and `npm run test`, were not run.
- The first ten runs were made before the module's own patient and the chart pages' texts were built. Since then a chart page that declares nothing has `(drawn; nothing says it shows a record)` after its name; its result is the same.

## The modules as they are

| Module                             | Trial 2 | Predicted | Result    | What the account said of its panels                                                              |
| ---------------------------------- | ------- | --------- | --------- | ------------------------------------------------------------------------------------------------ |
| `critical-care-chart`              | RED     | green     | **green** | `-entry-workspace` opened: it read the patient's visits.                                         |
| `nutrition-followup`               | RED     | green     | **green** | `-admit`, `-visit`, `-discharge` opened: each read the patient's encounters.                     |
| `mental-health-followup`           | RED     | green     | **green** | `-session`, `-close` opened: each read the patient. Their page hands them more; nothing says so. |
| `audit-trail`                      | passed  | green     | **green** | No panel.                                                                                        |
| `hiv-care-panel`                   | RED     | RED       | **RED**   | `-enrol` opened. `-discontinue` failed: nothing shows that it has its subject.                   |
| `hiv-testing-services`             | RED     | RED       | **RED**   | `-record-test` opened. `-record-linkage` failed: nothing shows that it has its subject.          |
| `medication-administration-record` | passed  | RED       | **RED**   | `-dose` failed: nothing shows that it has its subject.                                           |
| `family-and-contacts`              | passed  | RED       | **RED**   | `-add` and `-end` failed: nothing shows that they have their subject.                            |
| `oncology-status`                  | RED     | RED       | **RED**   | `-diagnosis`, `-plan`, `-status` failed: no subject. `-cycle` failed: O3 shows its error.        |
| `labour-care-guide`                | RED     | RED       | **RED**   | Its panel opened: it read the patient's visits. Its menu entry is not on the screen for a boy.   |

Of the 18 panels: 9 opened, each on a call of the module's own that read the open patient; 9 failed. The 8 that trial 2 found wrongly `opened` all fail now, with the reason and the key to declare. The 9 that failed in trial 2 for an empty patient identifier all open. `oncology-status-cycle` fails as before.

No call with an empty patient identifier was seen, since every panel is now handed the patient. That test was therefore not seen to fire here.

A line of the account, as it now reads:

```text
in O3: opened the workspace critical-care-chart-entry-workspace (handed the patient only; it read the patient's record (GET /ws/rest/v1/visit?patient=<uuid>&includeInactive=false&v=custom:(uuid,startDatetime,location:(uuid))))
in O3: the workspace medication-administration-record-dose: failed, it drew, and nothing shows that it has its subject: neither the patient's name nor identifier is on it, the module's own script read nothing of the patient, and the module declares no text it must show (o4Check.inO3.workspaces["medication-administration-record-dose"].shows)
```

## Copies with a declaration added

Each is a copy of the module in a scratch folder with `o4Check.inO3` added to its `package.json` and nothing else changed. The copies are kept nowhere: the declarations are here in full.

| Copy                                                    | What was declared                                                                                                                                                                     | Result                                                                                                            |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `medication-administration-record`                      | For `-dose`: `handed` a made-up order (`"name": "Made-up paracetamol"`, 500 mg, twice daily), its id, `due`, two empty lists of reasons; `shows` `["Made-up paracetamol", "500 mg"]`. | **green**. The panel shows both texts.                                                                            |
| `hiv-testing-services`                                  | For `-record-linkage`: `handed` `encounterUuid`, `datetime`, `"testingPointName": "Made-up testing point"`; `shows` `["Made-up testing point"]`.                                      | **green**.                                                                                                        |
| The same, and a text for the chart page                 | `pieces["hiv-testing-services-page"].shows` `["No HIV test"]`.                                                                                                                        | **green**; the page's line gives the text. It is a text of the empty state: it shows the mechanism, not a record. |
| The same, `-record-test` handed another made-up patient | `handed` `{ "patientUuid": "<another patient of the test backend>" }`, `shows` `["Save"]`, no `otherPatients`.                                                                        | **RED**: it read a record that is not the open patient's, and the line names the call and the key to declare.     |
| The same, with `otherPatients` declared                 | A sentence.                                                                                                                                                                           | **green**, and the line ends with the sentence.                                                                   |
| `labour-care-guide`                                     | `patient`: `{ "name": "Mary Smith", "because": "The entry in the chart menu is hidden for male patients." }`, a made-up woman of 44 in the test backend.                              | **green**: the menu entry and the panel opened, and the account's first line gives the name and the sentence.     |

The order handed to the dose panel is made up in the declaration and is in no backend. The panel draws from what it is handed, as its own page intends, so this shows the form complete; it does not show a dose saved.

## What these results do not show

- Whether they hold a second time: one run each.
- The whole of `check:module` on a real module with this change, or the existing scenarios other than the 26 named above.
- A chart page on a record: no module's set-up makes one.
- A panel that is handed the id of a record it then reads back: none was tried with a real record.
- Any other version of O3, or another backend.

## What a module's author does now, in place of points 6 and 9 of trial 2

- Nothing, for a panel that needs the patient only: it is handed the patient, as the module's own page hands it.
- For a panel whose page hands it more: declare `handed` and `shows` (the amendment, section 1).
- For a panel that reads someone else's record on purpose: declare `otherPatients`, one sentence.
- For a piece shown only for some patients: name a made-up patient it shows for, with the rule in a sentence.
- A panel no longer has to draw when handed an empty object: it never is.
