# The part "in O3": what a panel is handed, and what "opened" means

An amendment to `docs/design/modules-in-o3.md` ("The part in O3, as built") and to rule 30 of `specs/o4-modules.md`. Written on 27 Dec 2026, after `docs/trials/modules-in-o3-trial-2.md`. Built in `scripts/module-check/in-o3.mjs`.

Nothing here is made or endorsed by OpenMRS. Made-up data only.

**Where it stands.** Sections 1, 2 and 5 are built. Sections 3 and 4 are built thinly: the module's own patient, and the texts a chart page must show. No module's set-up yet makes a record, so no chart page was tried on one. The results are in `docs/trials/modules-in-o3-check-mend.md`. Of `check:o4-modules`, the 26 scenarios of pieces and workspaces were run on this change and passed; the rest was not run.

## Why

The trial of fifteen modules found no fault in any module, and two faults in the part:

- It opened each side panel (workspace) by name with nothing handed to it. Every panel of these modules is opened by its own page with at least the patient's identifier. So 10 panels failed, 7 modules were RED, and 8 of 18 panels were called `opened` though they showed nothing of their subject: a wrong green.
- It opened one patient's chart, that of a boy of five with no record these modules are about. All 13 chart pages were opened in their empty state, and a piece a module rightly hides for him was counted missing.

## Decided by the project owner, 27 December 2026

Recorded here in paraphrase.

1. A chart panel that reads a record other than the open patient's fails the check, unless the module declares that it does so on purpose. A module that declares nothing fails.
2. One made-up patient is opened.
3. Lanes side by side, each with its own copy and its own backend, are allowed for the suite (`docs/design/o4-modules-suite-time.md`). The 900 s budget is not a gate for now. Nothing of that is built here.
4. (28 December 2026, after the part was built.) A chart page whose module declares no `shows` fails, until the module declares it. **Not built yet:** the part still opens such a page, with the words `(drawn; nothing says it shows a record)`. The check of it, `a4-12-page-silent` in `e2e/o4-modules/command/handed-in-o3.scenario.ts`, is written from this decision.

## Words

- **Panel**: a workspace of the patient's chart, an entry of `workspaces2` whose window's group is `patient-chart` or is not named.
- **The open patient**: the one patient whose chart the part opens for this module.
- **The module's own call**: a call to the backend with a file of the module's O3 version in its stack. O3's own calls on the same screen are not the module's.

## 1. What a module declares

In the module's `package.json`, under `o4Check`, which only `check:module` reads:

```json
"o4Check": {
  "inO3": {
    "patient": { "name": "<a made-up patient's name>", "because": "<the module's rule, one sentence>" },
    "workspaces": {
      "<workspace name>": {
        "handed": { "<prop>": "<value>" },
        "shows": ["<a text the panel must show>"],
        "otherPatients": "<one sentence: whose records it reads besides the open patient's, and why>"
      }
    },
    "pieces": {
      "<piece name>": { "shows": ["<a text the chart page must show>"] }
    }
  }
}
```

Every key is optional.

- **A panel is always handed the patient**: `{ "patientUuid": "<the open patient's uuid>" }`, as each module's own page does. A panel that declares nothing is handed that and no more.
- **`handed`** is what else the module's own page hands the panel, as plain JSON: for example the treatment plan for a panel that records a cycle of it, or the order whose dose is recorded. It is joined to the patient. In any text of it, `{patient}` stands for the open patient's uuid, `{patient.name}` for the name and `{patient.identifier}` for the first identifier.
- **`shows`** is a list of texts, each of which must be on the panel once it has drawn. The same three stand-ins hold. A panel that declares `handed` must declare `shows`: a module that says what its panel is given says how to see that it arrived.
- **`otherPatients`** is the declaration of the owner's rule 1: one sentence.
- A name under `workspaces` that the module does not declare under `workspaces2` fails the part. So does a `handed` that is not an object, a `shows` that is not a list of texts, and an `otherPatients` that is not a sentence.

**Why in `o4Check` and not in `routes.json`.** `routes.json` goes to O3 as it is, and O3's tools may refuse a key they do not know. `o4Check` is already the place where a module tells the command what its checks need, and the build does not read it.

**What `handed` cannot carry, and what is not settled.** A value that exists only once a record does (the id of an enrolment the set-up has just made) cannot be written down beforehand. Two ways are open, and neither is built: the set-up makes its records with ids it chooses, where the backend takes them; or the panel is opened as a user opens it, by the button of the module's own page, named in the declaration (`"openedBy": { "button": "<its name>" }`), which hands over exactly what the page hands. The second is the truer and needs section 3 first, since a button shows only when there is a record. Recommended as the next slice after section 3.

## 2. What "opened" means for a panel

A panel is `opened` only when all of these hold. The first that does not is the reason the account gives.

1. O3 opened it, something of its own is on the screen under the title bar, O3's error words are nowhere, and no call to the backend failed (as before).
2. **No call to the backend had an empty patient identifier.** A call names a patient in its path (`/ws/rest/v1/patient/<id>`, `/ws/rest/v1/person/<id>`, `/ws/fhir2/R4/Patient/<id>`, `/ws/fhir2/R4/Person/<id>`) or in its query (`patient`, `patientUuid`, `person`, `personUuid`, `subject`, with or without a FHIR modifier such as `subject:Patient`). An identifier that has a place and is empty fails the panel, whatever the backend answered, and the account gives the method and the address with its query. Every call on the screen counts, not the module's alone. When a call failed and one had an empty identifier, the empty identifier is the reason given.
3. **It reads no other patient's record** (section 5).
4. **It shows its subject.** One of, in this order:
   - the module declares `shows`: every text of it is on the panel;
   - else the open patient's name, or one of the patient's identifiers, is on the panel;
   - else the module's own script read the open patient's record: one of its own calls names the open patient and was answered below 400.

   When none holds the panel fails: it drew, and nothing shows that it has its subject.

The account's line says what the panel was handed and which of the three it stands on:

```text
in O3: opened the workspace <name> (handed the patient only; it read the patient's record (GET /ws/rest/v1/visit?patient=...))
in O3: opened the workspace <name> (handed the patient and order, due; it shows what the module declares: "Paracetamol")
in O3: the workspace <name>: failed, it drew, and nothing shows that it has its subject: ...
```

**What this test is fooled by, said plainly.**

- The third kind of evidence is the weakest. A panel whose own page hands it more than the patient, and which declares nothing, is handed the patient only; if it then reads the patient it is `opened`, though a part of it may be empty. Two panels of the fifteen are so (`mental-health-followup-session` and `-close`). Only the module can say what else it needs. The account says `handed the patient only`, so the reader can see what the green stands on.
- A text of `shows` is the module's own choice. A module can declare a text that is on its empty shell.
- A call is known to be the module's by its stack. A call the module starts in a way that leaves no stack (none was seen) would count as O3's: it could then not be evidence, and could not break rule 5.
- What an answer holds is not read: only what a call asks for.

A workspace that is not a panel (its window's group is not the chart's) is opened on the home page with nothing handed, and judged by point 1 alone, as before. None of the fifteen modules has one.

## 3. Chart pages on a patient with a record (built thinly)

- The module's set-up (`o4Check.setUp`) makes the record, for a made-up patient it names in `o4Check.inO3.patient.name`. That patient is the open patient for every chart piece and panel of the module. A module that names none gets the test backend's patient the smoke test uses, as today.
- Each chart page declares `o4Check.inO3.pieces["<piece>"].shows`: texts of the record that must be on the page (a drug's name in a grid, a score, a date).
- A chart page is a piece in the place that the module's own entry in the chart's menu names (`meta.slot`).
- A chart page with `shows` whose texts are all there is `opened`, and the account says what it shows. One with a text missing fails.
- A chart page with no `shows` is still `opened` when it draws, and its line ends `(drawn; nothing says it shows a record)`. A last line counts them. **It is built as not failing. The project owner has since decided that such a page fails** (decision 4 above), which is not built. It will turn all 13 modules with a chart page RED until each declares, and today none of the fifteen set-ups makes a patient or a record (the modules' own scenarios make theirs).
- A menu entry in the chart (`...-chart-entry`) shows no record and needs no `shows`.

## 4. A piece the module hides for some patients (built)

One patient is opened (decision 2). So a module whose piece shows only for some patients names a patient its rule applies to, and says the rule: `o4Check.inO3.patient` with `name` and `because`. The part opens that patient everywhere, and the account's first line gives the name and the sentence, so a reader sees for whom the green holds. A name the test backend does not have fails the part. That the piece is hidden for other patients is for the module's own scenarios to show; the part does not try a second patient.

Only made-up patients: the part looks the name up in the Docker test backend, which holds made-up data only, and opens no other.

## 5. The wrong-patient rule

A panel fails when one of **the module's own calls** names a patient or a person (as in section 2, point 2) that is neither the open patient nor the logged-in user's own person, unless the module declares `otherPatients` for that panel. The reason names the call and the key to declare.

With `otherPatients` declared, the panel may still be `opened`, and its line ends with the module's sentence, so the reader sees that it was on purpose.

Limits: it sees what the panel reads while it opens and settles, not what it would read after a click or a search typed in; it does not read answers, so a list of a patient's relatives returned by a call that names the open patient is not another patient's record to it; O3's own calls are not judged.

## 6. What this does to the fifteen: the prediction, made before the slice was run

With sections 1, 2 and 5 built, and the modules as they are at `584d704`, which declare nothing:

| Module                                                                                                         | Trial 2 | Predicted | Why                                                                                                                       |
| -------------------------------------------------------------------------------------------------------------- | ------- | --------- | ------------------------------------------------------------------------------------------------------------------------- |
| `procedures-imaging-worklist`, `audit-trail`, `theatre-scheduling`, `morgue`, `billing`, `pharmacy-dispensing` | passed  | green     | No panel. Nothing changes for them.                                                                                       |
| `critical-care-chart`                                                                                          | RED     | green     | Its one panel needs the patient only.                                                                                     |
| `nutrition-followup`                                                                                           | RED     | green     | Its three panels need the patient only.                                                                                   |
| `mental-health-followup`                                                                                       | RED     | green     | Both panels read the patient. Their page hands them more; nothing declares it (the weak evidence of section 2).           |
| `hiv-care-panel`                                                                                               | RED     | RED       | `-enrol` opens. `-discontinue` is handed no enrolment and shows nothing of its subject: it was a wrong green.             |
| `hiv-testing-services`                                                                                         | RED     | RED       | `-record-test` opens. `-record-linkage` is handed no test: it was a wrong green.                                          |
| `medication-administration-record`                                                                             | passed  | RED       | `-dose` is handed no order: it was a wrong green.                                                                         |
| `family-and-contacts`                                                                                          | passed  | RED       | `-add` and `-end` are handed no contact: wrong greens. Less sure than the others: either may read the patient on opening. |
| `oncology-status`                                                                                              | RED     | RED       | `-cycle` needs a treatment plan and throws without; the other three are handed no enrolment.                              |
| `labour-care-guide`                                                                                            | RED     | RED       | Its panel opens. Its menu entry is hidden for a boy of five (section 4, not built when this was predicted).               |

**Predicted: 9 of 15 green, 6 RED** (trial 2: 8 green, 7 RED). No RED would be a fault in a module: each is a panel whose module has not yet said what it is handed, or section 4.

Once each module declares what its panels are handed and show, and sections 3 and 4 are built: 15 of 15 can be green. For `hiv-care-panel-discontinue`, `hiv-testing-services-record-linkage` and the four panels of `oncology-status`, the page hands over the id of a record, so they wait on the open question of section 1 unless the panel draws its subject from what it is handed without reading the record back.

The results are in `docs/trials/modules-in-o3-check-mend.md`.

## The interface, for whoever writes the checks

Everything a check needs is here; the code need not be read.

- **Input.** `package.json` of the module: `o4Check.inO3.workspaces`, an object keyed by workspace name, each value an object with optional `handed` (object), `shows` (list of one or more non-empty texts), `otherPatients` (non-empty text). Stand-ins in any text of `handed` and `shows`: `{patient}`, `{patient.name}`, `{patient.identifier}`.
- **What a panel receives.** O3's `launchWorkspace2(<name>, { patientUuid, ...handed })`, on the chart of the open patient. A panel's component reads it as `workspaceProps`. The open patient is the one named by `SMOKE_PATIENT`, else Joshua Johnson.
- **Output.** One line of the account per workspace, starting `in O3:`:
  - `opened the workspace <name> (handed the patient only; <evidence>)` or `(handed the patient and <keys of handed, joined by ", ">; <evidence>)`;
  - `<evidence>` is one of `it shows what the module declares: "<text>", "<text>"`, `it shows the patient's name or identifier`, `it read the patient's record (<METHOD> <address with query>)`; followed, when it applies, by `; it read other patients' records, as declared: <the sentence>`;
  - `the workspace <name>: failed, <reason>`, where the new reasons start: `a call to the backend had an empty patient identifier: <METHOD> <address with query>`; `it read a record that is not the open patient's (<METHOD> <address>), and the module does not declare that it does`; `it does not show what the module declares it shows: "<text>"`; `it drew, and nothing shows that it has its subject`; `o4Check.inO3.workspaces["<name>"] <what is wrong with the declaration>`;
  - a name under `o4Check.inO3.workspaces` that is no workspace of the module: a line `failed, o4Check.inO3.workspaces names "<name>", ...`.
  - A line of an opened workspace still has the word `opened` and the workspace's whole name, and none of the words `failed`, `not opened`, `error`.
- **The patient.** `o4Check.inO3.patient` = `{ "name", "because" }`, both non-empty texts. The account then has a line `in O3: the patient whose chart is opened: <name as the backend gives it>, because the module says: <because>`. Without both texts, or with a name the test backend does not have, the part stops: one line `in O3: failed, ...` that names `o4Check.inO3.patient`, and everything declared is `not opened`.
- **Chart pages.** `o4Check.inO3.pieces["<piece>"].shows`, a list of texts. Lines: `opened the piece <name> (it shows what the module declares: "<text>")`; `the piece <name>: failed, it does not show what the module declares it shows: "<text>"`; with no `shows`, for a chart page only, `opened the piece <name> (drawn; nothing says it shows a record)`, and a last line `in O3: <n> chart page(s) drawn with nothing that says a record is shown (...)`, which names no piece and does not turn the part red.
- **Exit code.** As before: 1 when anything failed.
- **Checks worth writing** (each a made-up module, or a copy of the made-up pieces):
  1. A panel that draws a form and reads nothing, with nothing declared: `failed`, "nothing shows that it has its subject".
  2. The same panel with `shows` naming a text it draws: `opened`, and the line gives the text.
  3. A panel that calls `visit?patient=` with what it is handed: `opened` (it is handed the patient); and a copy that calls it with an empty identifier which the backend answers with 200: `failed`, empty patient identifier, with the query in the line.
  4. A panel that shows a text of `handed` (handed `{ "thing": "Made-up thing" }`, shows `["Made-up thing"]`): `opened`; with the `shows` text not drawn: `failed`.
  5. `handed` without `shows`: `failed`, and the declaration is named.
  6. A panel that reads `patient/<another made-up patient's uuid>`: `failed`; with `otherPatients` declared: `opened`, and the sentence is in the line.
  7. A panel that reads the logged-in user's own person: not a failure by rule 5.
  8. O3's own call on the chart that names the patient, with a panel that reads nothing: still `failed` (O3's call is not the module's evidence).
  9. `{patient}` in `handed` arrives as the open patient's uuid; `{patient.name}` in `shows` is the open patient's name.
  10. A name under `o4Check.inO3.workspaces` that is no workspace: RED.
  11. A piece hidden for the default patient: RED with nothing declared; green with `patient` naming one it shows for, and the account's line gives the name and the sentence. A `patient` with no `because`, or a name the backend lacks: RED.
  12. A chart page with `shows` naming a text it draws: `opened`, with the text; a text it does not draw: `failed`. With no `shows`: as built, `opened`, `(drawn; nothing says it shows a record)`, and the counting line; by decision 4, `failed`.

## Existing scenarios this changes

No scenario and no fixture was changed. **Run on the change as pushed: the 26 scenarios of `command/pieces-in-o3.scenario.ts` and `command/mistaken-in-o3.scenario.ts`, the two files that open pieces and workspaces: 26 passed, in 19.4 minutes.** The rest of `check:o4-modules` was not run; what follows for it is from reading.

- **None is expected to turn red.** The workspaces of the made-up pieces and of the "mistaken" copies that the checks expect `opened` (`52b-workspace`, `52e-names-all`, `53o-title-only-after-good`'s good panel, `52i-whose-chart`) read the open patient's name with the module's own call and show it, so they stand on the second or third kind of evidence. Those expected `failed` fail earlier, at point 1.
- **New since the first push, also to watch:** a chart page that declares no `shows` now has `(drawn; nothing says it shows a record)` after its name, and the account may end with a counting line that names nothing. `stateOf` reads the first as `opened`. A check that expects every `in O3:` line to name a page, piece or workspace, or that counts the lines, would turn red; none was found by reading.
- **Three to watch**, because they read the account's words: `52e-names-all` and `stateOf`/`givesReason` in `e2e/o4-modules/support/amendment-3-pieces.ts` take a line with `opened` and no `failed`, `error`, `not opened` as opened; the new line keeps to that, and the brackets after the name give `givesReason` a reason where before there was none. A check that asks that an opened line gives _no_ reason would turn red; none was found.
- **`52i-whose-chart`** holds that a piece and a workspace read one patient only. Rule 5 now also fails a workspace that reads another; the scenario's workspace reads the open patient, so it stays green, and it is the natural place for check 6 above.
- If a fixture's "good" workspace were found to read only the user's name, it would now fail ("nothing shows that it has its subject") and its scenario would go red; the fix would be the owner's choice between declaring `shows` in the fixture and changing the scenario.

## Not done

- No record is made for any chart page: that is each module's set-up to do, with a patient it names. Until then section 3 can only show that a declared text of the empty state is found.
- `openedBy`, the button of the module's own page.
- Chart pieces are judged as before but for `shows`: the empty-identifier and wrong-patient tests are for panels only.
- The spec's text (`specs/o4-modules.md`, rule 30 and "Checking a module") is not changed: it is the owner's.
- Lanes side by side.
