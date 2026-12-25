#!/bin/bash
# Plants one of the faults of amendment 3 of specs/o4-modules.md ("a module works in O3 too") in
# the real command, runs the checks that should catch it, takes the fault out, runs the same
# checks again, and says which test went red and with what words.
#
#   harness/plant-modules-in-o3-fault.sh 18|19|20|21|22|23|23b|24|A to X
#   harness/plant-modules-in-o3-fault.sh --applies      does every patch still fit the code? No run.
#   harness/plant-modules-in-o3-fault.sh --probe A to E, G to I, L, O, Q to V   the fault on a
#                                                       module that shows it
#
# 18 to 24 are the spec's ("The planted faults"); 23b is 23 with the package file not saying so
# (the two ways of e2e/o4-modules/README.md, "For the planter of faults 18 to 24", whose table of
# what must go red and what must stay green is the one used here). A to E are the planter's own,
# aimed at what docs/design/modules-in-o3.md says no check shows. What came of each when no check
# saw them: docs/trials/modules-in-o3-planted-faults.md. Since then a check has been written for
# each (52f, 52g, 53g to 53i; the README, "What the part in O3 sees"), and those are what is run
# for A to E: the one that must go red, and one that must stay green. F is 52h's: a page whose
# address has a changing part is said to be opened. G to W are a second planter's, in the code that
# opens pieces and workspaces: docs/trials/modules-in-o3-planted-faults-2.md. For those that
# slipped there (G to I, L, O, Q to V) a check has been written since (52i, 53j to 53s; the README,
# "What the part in O3 must not mistake"), and those are what is run: the one that must go red,
# and one that must stay green. X is not a fault: it makes the part notice a piece that reads another
# patient's record, which it does not do as built, to show that 52j can go red.
#
# The faults are the patches harness/fixtures/o4-modules-build-faults/{18..24,in-o3-A..X}-*.patch,
# each a thin change to packages/assemble/src/for-o3.ts, scripts/module-check/in-o3.mjs or
# scripts/check-module.sh. A patch that no longer fits the code stops this script with exit code 2
# before anything runs. This script changes no check. The patch is taken out on exit, whatever
# happens; it does not start if those files have changes of their own.
#
# --probe: when the checks had no module that shows faults A to E, a slip there could have been a
# fault that does nothing. The probe is a copy of the made-up module, outside the repository, with
# in-o3-probes/<letter>.patch on it. The part "in O3" alone is run on it, without the fault and with
# it, and both accounts are printed. For A to C the part is red without the fault; for D and E the
# page itself says when the setting or the translation did not come. Not a check. The probes from G
# on are copies of the made-up pieces (harness/fixtures/o4-module-made-up-pieces).
#
# Needs: npm ci and npm run site-full:install; the Docker backend up for all but 20, 21 and
# --applies (it is left running). AGAIN=0 leaves out the second run.
# Exit 0: caught, as the README's tables say; 1: slipped, or a test that must stay green
# went red, or red again without the fault; 2: could not run.
set -uo pipefail
cd "$(dirname "$0")/.."
faults=harness/fixtures/o4-modules-build-faults
all=(18 19 20 21 22 23 23b 24 A B C D E F G H I J K L M N O P Q R S T U V W X)

patch_of() {
  local found
  case "$1" in
    [A-X]) found=("$faults/in-o3-$1"-*.patch) ;;
    *) found=("$faults/$1"-*.patch) ;;
  esac
  [ -f "${found[0]}" ] && [ "${#found[@]}" = 1 ] && echo "${found[0]}"
}
fits() { # fits <fault>
  local patch
  patch="$(patch_of "$1")" || { echo "plant: fault $1 has no patch in $faults" >&2; return 1; }
  git apply --check "$patch" && return 0
  echo "plant: fault $1: $patch NO LONGER FITS the code it changes. Make it again; nothing was run." >&2
  return 1
}

touched=(packages/assemble scripts)
if [ -n "$(git status --porcelain -- "${touched[@]}")" ]; then
  echo "plant: ${touched[*]} have changes of their own; commit or put them away first." >&2
  exit 2
fi

probe=0
case "${1:-}" in
  --applies)
    bad=0
    for one in "${all[@]}"; do fits "$one" && echo "plant: fault $one fits." || bad=2; done
    exit "$bad"
    ;;
  --probe) probe=1; shift ;;
esac
fault="${1:-}"
if [[ " ${all[*]} " != *" $fault "* ]] || { [ "$probe" = 1 ] && [ ! -f "$faults/in-o3-probes/$fault.patch" ]; }; then
  echo "usage: $0 18|19|20|21|22|23|23b|24|A to X, or --applies, or --probe <a letter with a patch in $faults/in-o3-probes>" >&2
  exit 2
fi
fits "$fault" || exit 2
patch="$(patch_of "$fault")"
if [ ! -d sites/reference-48/node_modules ]; then
  echo "plant: the full site's packages are not installed (npm run site-full:install)." >&2
  exit 2
fi

planted=0
work=
plant() { git apply "$patch" || exit 2; planted=1; echo "plant: fault $fault planted ($(basename "$patch"))."; }
take_out() {
  [ "$planted" = 1 ] || return 0
  git apply -R "$patch" || { echo "plant: fault $fault could NOT be taken out; look at git diff." >&2; exit 2; }
  planted=0
  echo "plant: fault $fault taken out again."
}
trap 'take_out; [ -z "$work" ] || rm -rf "$work"' EXIT
trap 'exit 130' INT TERM

if [ "$probe" = 1 ]; then
  work="$(mktemp -d)"
  if [[ "$fault" == [A-E] ]]; then
    cp -R harness/fixtures/o4-module-made-up "$work/module"
    cp -R harness/fixtures/o4-module-made-up-test-backend/test-backend "$work/module/"
  else
    cp -R harness/fixtures/o4-module-made-up-pieces "$work/module"
  fi
  # git apply passes over files outside a repository's folder without a word, so not from here.
  (cd "$work/module" && GIT_CEILING_DIRECTORIES="$work" git apply "$OLDPWD/$faults/in-o3-probes/$fault.patch") || exit 2
  try() { # try <label>
    local out="$work/$1"
    mkdir -p "$out"
    O4_BACKEND_URL="${OPENMRS_URL:-http://localhost:8080/openmrs}" node scripts/module-check/in-o3.mjs "$work/module" "$out" "$out/account.txt"
    echo "the part's exit code: $?"
  }
  echo "== probe $fault, without the fault"
  try without
  plant
  echo "== probe $fault, with the fault"
  try with
  exit 0
fi

# What is run: unit (the converter's unit tests, part of `npm run test`), then the groups of
# e2e/o4-modules, each with the narrowest pattern that holds the README's red and green tests.
export KEEP_BACKEND=1
case "$fault" in
  18) runs=(unit "build: 4[789]\. " "o3: 4[3456]\. " "command: 52\. (check|in that)") ;;
  19) runs=(unit "o3: 4[3456]\. ") ;;
  20) runs=(unit "build: (47|50)\. ") ;;
  21) runs=(unit "build: 51\. ") ;;
  22 | 24) runs=("command: 5[23]\. (check|in that)") ;;
  23 | 23b) runs=(unit "build: (49|50)\. " "o3: 43\. ") ;;
  A) runs=("command: (53g|52g)\. ") ;;
  B) runs=("command: (53h|52g)\. ") ;;
  C) runs=("command: (53i|52g)\. ") ;;
  D) runs=("command: (52f|52g)\. ") ;;
  E) runs=("command: (52g|52f)\. ") ;;
  F) runs=("command: (52h|52g)\. ") ;;
  G) runs=("command: (53k|53l)\. ") ;;
  H) runs=("command: (52i|53j)\. ") ;;
  I) runs=("command: (53n|53r)\. ") ;;
  L) runs=("command: (53j|52j)\. ") ;;
  O) runs=("command: (53m|53r)\. ") ;;
  Q) runs=("command: (53r|53q)\. ") ;;
  R) runs=("command: (53p|53s)\. ") ;;
  S) runs=("command: (53l|53j)\. ") ;;
  T) runs=("command: (53s|53r)\. ") ;;
  U) runs=("command: (53q|53r)\. ") ;;
  V) runs=("command: (53o|53l)\. ") ;;
  X) runs=("command: (52j|53l)\. ") ;;
  J) runs=("command: (53d|53e)\. ") ;;
  K | M) runs=("command: (52e|53e)\. ") ;;
  N) runs=("command: 53f\. ") ;;
  W) runs=("command: (52a|53a|53c|53h)\. ") ;;
  P) runs=("command: (53e|53h)\. ") ;;
esac
# Not in test-results/: the browser runs inside `check:module` empty that folder.
work="$(mktemp -d)"
results="$work"
run_checks() { # run_checks <with|without>
  mkdir -p "$results/$1"
  local one group
  for one in "${runs[@]}"; do
    if [ "$one" = unit ]; then
      echo "plant: npx vitest run --project unit packages/assemble/src/for-o3.test.ts"
      npx vitest run --project unit packages/assemble/src/for-o3.test.ts --reporter=json --outputFile="$results/$1/unit.json" >/dev/null 2>&1
      continue
    fi
    group="${one%%:*}"
    echo "plant: npx playwright test -c e2e/o4-modules/playwright.config.ts --project $group -g \"${one#*:}\""
    PLAYWRIGHT_JSON_OUTPUT_NAME="$results/$1/$group.json" npx playwright test \
      -c e2e/o4-modules/playwright.config.ts --project "$group" --trace off --reporter=json \
      --grep "${one#*:}" >/dev/null
  done
}

plant
run_checks with
take_out
if [ "${AGAIN:-1}" = 1 ]; then run_checks without; fi

node - "$fault" "$results" <<'JS'
const fs = require('node:fs');
const path = require('node:path');
const [fault, dir] = process.argv.slice(2);
// The start of each title: e2e/o4-modules/README.md, "For the planter of faults 18 to 24".
const table = {
  18: { red: ['43. ', '44. ', '45. ', '46. ', '47. ', '52. check:module passes'], green: ['48. ', '49. '] },
  19: { red: ['45. '], green: ['43. ', '44. '] },
  20: { red: ['50. refused: ', '50. refused, by rule 26: '], green: ['47. '] },
  21: { red: ['51. refused: '], green: ['51. with ', '51. the made-up module as it stands'] },
  22: { red: ['53. '], green: ['52. '] },
  23: { red: ['49. '], green: ['50. '] },
  '23b': { red: ['43. '], green: ['50. '] },
  24: { red: ['53. '], green: ['52. '] },
  // README, "What the part in O3 sees".
  A: { red: ['53g. '], green: ['52g. '] },
  B: { red: ['53h. '], green: ['52g. '] },
  C: { red: ['53i. '], green: ['52g. '] },
  D: { red: ['52f. '], green: ['52g. '] },
  E: { red: ['52g. '], green: ['52f. '] },
  F: { red: ['52h. '], green: ['52g. '] },
  // README, "Pieces in O3".
  J: { red: ['53e. '], green: ['53d. '] },
  K: { red: ['52e. '], green: ['53e. '] },
  M: { red: ['52e. '], green: ['53e. '] },
  N: { red: ['53f. in that run'], green: ['53f. check:module fails'] },
  P: { red: ['53e. '], green: ['53h. '] },
  W: { red: ['53a. ', '53c. '], green: ['52a. '] },
  // README, "What the part in O3 must not mistake".
  G: { red: ['53k. '], green: ['53l. '] },
  H: { red: ['52i. '], green: ['53j. '] },
  I: { red: ['53n. '], green: ['53r. '] },
  L: { red: ['53j. '], green: ['52j. '] },
  O: { red: ['53m. '], green: ['53r. '] },
  Q: { red: ['53r. '], green: ['53q. '] },
  R: { red: ['53p. '], green: ['53s. '] },
  S: { red: ['53l. '], green: ['53j. '] },
  T: { red: ['53s. '], green: ['53r. '] },
  U: { red: ['53q. '], green: ['53r. '] },
  V: { red: ['53o. '], green: ['53l. '] },
  X: { red: ['52j. '], green: ['53l. '] },
}[fault];
function read(which) {
  const found = new Map();
  const folder = path.join(dir, which);
  if (!fs.existsSync(folder)) return found;
  const plain = (text) => String(text).replace(/\u001b\[[0-9;]*m/g, '');
  for (const file of fs.readdirSync(folder)) {
    const report = JSON.parse(fs.readFileSync(path.join(folder, file), 'utf8'));
    if (file === 'unit.json') {
      for (const one of report.testResults.flatMap((r) => r.assertionResults)) {
        found.set(`unit: ${one.title}`, { ok: one.status === 'passed', why: plain(one.failureMessages[0] ?? '') });
      }
      continue;
    }
    for (const error of report.errors ?? []) console.log(`plant: the runner said: ${plain(error.message).slice(0, 400)}`);
    const walk = (suite) => {
      for (const spec of suite.specs ?? []) {
        const last = spec.tests.map((t) => t.results.at(-1));
        found.set(spec.title, {
          ok: last.every((r) => r?.status === 'passed'),
          why: plain(last.find((r) => r?.error)?.error.message ?? ''),
        });
      }
      for (const child of suite.suites ?? []) walk(child);
    };
    report.suites.forEach(walk);
  }
  return found;
}
const withFault = read('with');
const without = read('without');
const problems = [];
console.log(`\nplant: fault ${fault}, with the fault in: ${[...withFault.values()].filter((o) => !o.ok).length} of ${withFault.size} tests red.`);
for (const [title, { ok, why }] of withFault) {
  console.log(`  ${ok ? 'green' : 'RED  '}  ${title}`);
  if (!ok) console.log(why.split('\n').slice(0, 14).map((l) => `           | ${l.slice(0, 220)}`).join('\n'));
}
if (withFault.size === 0) problems.push('no test ran');
if (table) {
  for (const [starts, wantOk] of [[table.red, false], [table.green, true]]) {
    for (const start of starts) {
      const titles = [...withFault.keys()].filter((t) => t.startsWith(start));
      if (titles.length === 0) problems.push(`no test starting "${start}" ran`);
      for (const t of titles) {
        if (withFault.get(t).ok !== wantOk) problems.push(`${wantOk ? 'went red, must stay green' : 'stayed green, must go red'}: ${t}`);
      }
    }
  }
} else if ([...withFault.values()].every((o) => o.ok)) problems.push('every test stayed green');
if (without.size > 0) {
  const red = [...without].filter(([, o]) => !o.ok);
  console.log(`plant: fault ${fault}, taken out: ${red.length} of ${without.size} tests red.`);
  for (const [t, o] of red) {
    console.log(`  RED    ${t}\n           | ${o.why.split('\n').slice(0, 14).join('\n           | ')}`);
    problems.push(`red without the fault: ${t}`);
  }
}
if (problems.length > 0) {
  console.log(`\nplant: fault ${fault} ${table ? "NOT caught as the README's table says" : 'SLIPPED, or red without it'}:`);
  for (const p of problems) console.log(`  - ${p}`);
  process.exit(1);
}
console.log(`\nplant: fault ${fault} CAUGHT.`);
JS
