# The scenarios in O3: what the spec now says

An amendment to rule 30 of `specs/o4-modules.md`, with three new rules, 32 to 34. Written on 30 Dec 2026. It describes what was already built and on `main` (`scripts/check-module.sh`, `scripts/module-check/scenarios-in-o3.mjs`), and changes no code and no check.

Nothing here is made or endorsed by OpenMRS. Made-up data only.

## Why

Rule 30 said that a module's own browser scenarios are not run a second time in O3. Since 29 Dec 2026 the command has an option that does run them there (`docs/trials/module-scenarios-in-o3.md`), and the spec did not say so.

## Decided by the project owner, 30 December 2026

Recorded here in paraphrase.

1. The spec is amended to describe the option as it is built. Approved on the project's question board.
2. The option stays off unless it is given. That the scenarios run in O3 every time was not chosen.

## What changed in the spec

- **Rule 30:** what it said holds when the option is left off. With `--scenarios-in-o3` the scenarios are also run in O3, as a part of their own; `--with <other folder>` adds a second module. Its cost in time is given.
- **Rule 32, new:** how a module declares a scenario that cannot run in O3 (`o4Check.inO3.scenariosNotRun`), with a reason.
- **Rule 33, new:** `--with` without the option is refused.
- **Rule 34, new:** the scenarios of a module that declares `o4Only` are not run in O3, option or not.
- **After the rules:** what a green of this part shows, and what it does not.
- **A new section, "Built, not yet ruled on":** what the command does today that the project owner has not ruled on. Nothing in it is a rule.

`e2e/o4-modules/README.md` no longer says that the spec does not have the option or the declaration.

## Not changed

- The spec still says in several places that amendment 3 is not built. It is built, all but what `docs/design/modules-in-o3.md` names as not done. Those sentences were not part of this decision.
- What the account says of the scenarios in O3 for a module that declares `o4Only` (rule 34) is built, and no check reads that line; check so3-16 holds the rest of the rule.

## Added later on 30 December 2026: the spec's status corrected

Agreed by the project owner. **No rule was changed and none was added.** The spec said in several places that amendment 3 was not built; the first point under "Not changed" above was so when it was written, and is not so now.

- **Amendment 3** is said to be built and checked where the spec said it was not: in the list at the top, at the head of its section, over scenarios 43 to 55, at planted faults 18 to 24, and under "Not yet". What is still not built of it is named under "Not yet".
- **"Checking a module"** lists the parts "in O3" and "the scenarios in O3", and says what the account holds of each.
- **"What it gives up"** says when a button that fails only in O3 would be caught.
- **Amendment 4** has a line at the top: built, recorded in `docs/design/modules-in-o3-amendment-4.md`, and not yet written into the spec's text. Writing it in is separate work.
- **"Built, not yet ruled on"** has three more entries on the scenarios in O3: what else turns the part red, a scenario that skips itself, and a first module that declares `o4Only`.
