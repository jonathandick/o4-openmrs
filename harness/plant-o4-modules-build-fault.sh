#!/bin/bash
# Plants planted fault 1, 2, 3, 4, 6, 7, 8, 9 or 10 to 17 of specs/o4-modules.md (6 to 9 are
# amendment 1's, 10 to 17 amendment 2's) in the real build or command, runs the tests that must
# catch it, takes the plant out again, and says whether it was caught.
#
#   harness/plant-o4-modules-build-fault.sh 1|2|3|4|6|7|8|9|10|11|12|13|14|15|16|17
#
# Faults 10 to 17: e2e/o4-modules/README.md, "For the planter of faults 10 to 17". Their patches
# change scripts/module-check/tests.mjs (10, 11), scripts/module-check/playwright.config.mjs (12),
# scripts/check-module.sh (13), packages/assemble/src/o4-modules.ts (14, 15) or
# packages/assemble/src/build.ts (16, 17). Faults 10 to 13 run the command group's scenarios 23 to
# 31 (the Docker backend up, left running); faults 14 to 17 the build group's 32 to 41, no backend.
#
# What each faulty build does, and which tests must go red and stay green, is in
# e2e/o4-modules/README.md, "For the planter" (faults 1 to 4) and "For the planter of faults 6 to
# 9". The plants are the patches in harness/fixtures/o4-modules-build-faults/, each a thin change to
# packages/assemble/src (faults 1 to 3, 6 and 7) or to scripts/check-module.sh (faults 4, 8 and 9);
# they are never merged. This script writes no check and changes none: it runs, as they are, every
# refusal of scenarios 5 to 10 of the build group (fault 1), scenario 6 of the build group (fault
# 2), scenarios 9 and 6 of the build group (fault 3; e2e/o4-modules/build/refusals.scenario.ts), the
# command group's scenarios 12 and 13 (fault 4; e2e/o4-modules/command/check-module.scenario.ts),
# scenario 6 and scenarios 14 to 17 of the build group (faults 6 and 7;
# e2e/o4-modules/build/test-backend.scenario.ts), or scenarios 18 to 22 of the command group (faults
# 8 and 9; e2e/o4-modules/command/test-backend.scenario.ts).
#
# The patch is applied to this checkout for the run and reversed on exit, whatever happens. The
# script refuses to start if the patched file's folder has changes of its own, so that reversing
# the patch cannot touch anyone's work.
#
# Needs: npm ci and npm run site-full:install; for faults 4, 8 and 9 also the Docker backend (left
# running: KEEP_BACKEND=1); fault 4 about 5 minutes, faults 8 and 9 longer (several check:module runs). Exit 0: caught as the README says; 1: not caught, or a test
# that must stay green went red; 2: could not run.
set -uo pipefail
cd "$(dirname "$0")/.."

fault="${1:-}"
case "$fault" in
  1) patch=harness/fixtures/o4-modules-build-faults/1-rules-only-inside-repo.patch ;;
  2) patch=harness/fixtures/o4-modules-build-faults/2-data-by-name.patch ;;
  3) patch=harness/fixtures/o4-modules-build-faults/3-contract-not-compared.patch ;;
  4) patch=harness/fixtures/o4-modules-build-faults/4-module-tests-not-counted.patch ;;
  6) patch=harness/fixtures/o4-modules-build-faults/6-test-backend-by-name.patch ;;
  7) patch=harness/fixtures/o4-modules-build-faults/7-test-backend-import-allowed.patch ;;
  8) patch=harness/fixtures/o4-modules-build-faults/8-set-up-end-ignored.patch ;;
  9) patch=harness/fixtures/o4-modules-build-faults/9-site-settings-not-loaded.patch ;;
  10) patch=harness/fixtures/o4-modules-build-faults/10-node-runner-end-ignored.patch ;;
  11) patch=harness/fixtures/o4-modules-build-faults/11-unrun-file-left-out.patch ;;
  12) patch=harness/fixtures/o4-modules-build-faults/12-browser-settings-read-not-used.patch ;;
  13) patch=harness/fixtures/o4-modules-build-faults/13-type-check-not-counted.patch ;;
  14) patch=harness/fixtures/o4-modules-build-faults/14-clinical-known-libraries-only.patch ;;
  15) patch=harness/fixtures/o4-modules-build-faults/15-browser-things-by-word.patch ;;
  16) patch=harness/fixtures/o4-modules-build-faults/16-allow-mocked-not-applied.patch ;;
  17) patch=harness/fixtures/o4-modules-build-faults/17-report-leaves-mocked-out.patch ;;
  *)
    echo "usage: $0 1|2|3|4|6|7|8|9|10|11|12|13|14|15|16|17" >&2
    exit 2
    ;;
esac

if [ ! -d sites/reference-48/node_modules ]; then
  echo "plant: the full site's packages are not installed (npm run site-full:install)." >&2
  exit 2
fi
guarded=packages/assemble
case "$fault" in
  4 | 8 | 9 | 13) guarded=scripts/check-module.sh ;;
  10 | 11) guarded=scripts/module-check/tests.mjs ;;
  12) guarded=scripts/module-check/playwright.config.mjs ;;
esac
if [ -n "$(git status --porcelain -- "$guarded")" ]; then
  echo "plant: ${guarded} has changes of its own; commit or put them away first." >&2
  exit 2
fi

git apply "$patch" || exit 2
restore() {
  git apply -R "$patch" && echo "plant: fault ${fault} taken out of the build again."
}
trap restore EXIT
echo "plant: fault ${fault} planted ($(basename "$patch"))."

results="$PWD/test-results/o4-modules-plant-${fault}.json"
mkdir -p test-results
case "$fault" in
  1) project=build grep='[0-9]+\. refused: ' ;;
  2) project=build grep='6\. A screen that calls the backend is refused' ;;
  3) project=build grep='9\. The contract number|6\. A screen that calls the backend is refused' ;;
  4) project=command grep='1[23]\. check:module ' ;;
  6 | 7) project=build grep='(^|\s)(6|1[4-7])\. (refused|builds|the lint setting|the same four)' ;;
  8 | 9) project=command grep='(^|\s)(1[89]|2[0-2])\. (check:module|in that same run|run a second time)' ;;
  10) project=command grep=' 2[34]\. ' ;;
  11) project=command grep=' 2[358]\. ' ;;
  12) project=command grep=' 2[67]\. ' ;;
  13) project=command grep=' (29|31)\. ' ;;
  14) project=build grep=' 3[247]\. ' ;;
  15) project=build grep=' 3[67]\. ' ;;
  16) project=build grep=' (3[89]|41)\. ' ;;
  17) project=build grep=' (3[89]|4[01])\. ' ;;
esac
case "$fault" in 4 | 8 | 9 | 1[0-3]) export KEEP_BACKEND=1 ;; esac
PLAYWRIGHT_JSON_OUTPUT_NAME="$results" npx playwright test -c e2e/o4-modules/playwright.config.ts \
  --project "$project" --trace off --reporter=list,json --grep "$grep"

# Judge: read each test's outcome and compare with the README's table.
node - "$fault" "$results" <<'EOF'
const fs = require('node:fs');
const [fault, file] = process.argv.slice(2);
const report = JSON.parse(fs.readFileSync(file, 'utf8'));
const outcome = new Map();
const why = new Map();
const walk = (suite) => {
  for (const spec of suite.specs ?? []) {
    const ok = spec.tests.every((t) => t.results.at(-1)?.status === 'passed');
    outcome.set(spec.title, ok ? 'green' : 'red');
    const error = spec.tests.map((t) => t.results.at(-1)?.error?.message).find(Boolean);
    if (error) {
      // eslint-disable-next-line no-control-regex
      const plain = error.replace(/\x1b\[[0-9;]*m/g, '');
      why.set(spec.title, plain.split('\n').slice(0, 3).join(' / '));
      why.set(`${spec.title}:full`, plain);
    }
  }
  for (const child of suite.suites ?? []) walk(child);
};
for (const suite of report.suites) walk(suite);

const refused = [...outcome.keys()].filter((t) => t.startsWith('6. refused: '));
// Every refusal of scenarios 5 to 10 (fault 1); all but one use a copy outside the repo.
const everyRefused = [...outcome.keys()].filter((t) => /^(5|6|7|8|9|10)\. refused: /.test(t));
const inside = refused.filter((t) => t.endsWith('in a copy of the module inside the repo'));
const problems0 = [];
const helper = refused.filter((t) => t.includes('planted fault 2: '));
// The README: "at least the five whose place has `data` in it; src/Data/call.js has it in capitals".
const helperLower = helper.filter((t) => !t.includes('src/Data/'));
const others = refused.filter((t) => !helper.includes(t));

const contract = [...outcome.keys()].filter((t) => t.startsWith('9. refused: '));
const unsupported = contract.filter((t) => t.includes('does not support (2)'));
const command = [...outcome.keys()].filter((t) => /^1[23]\. check:module /.test(t));
const ownTests = command.filter((t) => t.includes("one of the module's own tests made to fail"));

// Amendment 1 (faults 6 to 9): e2e/o4-modules/README.md, "For the planter of faults 6 to 9".
const amended = [...outcome.keys()].filter((t) => /^(1[4-9]|2[0-2])\. /.test(t));
const byStart = (start) => amended.filter((t) => t.startsWith(start));
const one = (start) => {
  const found = byStart(start);
  if (found.length !== 1) problems0.push(`expected one test starting "${start}", ran ${found.length}`);
  return found;
};
let notNamed = [];

let mustRed;
let mustGreen;
let atLeast = null;
if (fault === '6' || fault === '7') {
  // Fault 6: red "14. refused ... src/screens/test-backend/" and "17. the lint setting refuses";
  // fault 7: red both "15. refused" and "17. the lint setting refuses". Every other test of
  // scenarios 14 to 17 and of scenario 6 that ran stays green.
  mustRed =
    fault === '6'
      ? [...one('14. refused as scenario 6 says: the same set-up script moved to src/screens/test-backend/'), ...one('17. the lint setting refuses ')]
      : [...one('15. refused: a screen file '), ...one('15. refused: a file of src/data/ '), ...one('17. the lint setting refuses ')];
  const scenario6 = [...outcome.keys()].filter((t) => /^6\. /.test(t));
  mustGreen = [...amended.filter((t) => !mustRed.includes(t)), ...scenario6];
  for (const s of ['14. builds', '14. refused as scenario 6 says: the same set-up script moved to the module', '16. refused', '17. the lint setting passes']) one(s);
  if (scenario6.length === 0) problems0.push('no scenario 6 test ran');
} else if (fault === '8') {
  // Red "20. ..."; green "18. ..." and "19. ...". 21 and 22 ran too, and stay green.
  mustRed = one('20. ');
  mustGreen = amended.filter((t) => !mustRed.includes(t));
  if (byStart('18. ').length !== 2 || byStart('19. ').length !== 1) problems0.push('scenarios 18 and 19 did not run as three tests');
} else if (fault === '9') {
  // Red "19. ..." and "18. check:module passes ..." (one shared run); green 20, 21 and 22. The set-up
  // part of that run says `passed`. "18. run a second time" is not named by the README either way.
  mustRed = [...one('19. '), ...one('18. check:module passes ')];
  notNamed = one('18. run a second time');
  mustGreen = amended.filter((t) => !mustRed.includes(t) && !notNamed.includes(t));
  if (byStart('20. ').length !== 1 || byStart('21. ').length !== 4 || byStart('22. ').length !== 1) problems0.push('scenarios 20 to 22 did not run as six tests');
  const first = mustRed.find((t) => t.startsWith('18. '));
  const message = first && why.has(`${first}:full`) ? why.get(`${first}:full`) : '';
  if (!/check:module: the set-up: passed/.test(message)) problems0.push('the set-up part of 18 did not say passed (or 18 did not show its output)');
} else if (Number(fault) >= 10) {
  // Amendment 2 (faults 10 to 17): e2e/o4-modules/README.md, "For the planter of faults 10 to 17".
  // Each entry is the start of a title; each must name at least one test that ran.
  const table = {
    10: { red: ['24. '], green: ['23. '] },
    11: { red: ['25. '], green: ['23. ', '28. '], count: { '25. ': 3 } },
    12: { red: ['26. check:module passes ', '27. '], green: ['26. check:module is red before anything is built'] },
    13: { red: ['31. '], green: ['29. '] },
    14: { red: ["32. refused: a file in src/clinical/ that imports a library on nobody's list", '37. the lint setting refuses '], green: ['34. '] },
    15: { red: ['36. builds: ', '37. the lint setting passes ', '37. the lint setting refuses '], green: ['36. refused: '], count: { '36. refused: ': 3 } },
    16: { red: ['39. '], green: ['38. ', '41. '] },
    17: { red: ['38. '], green: ['39. ', '40. ', '41. '], count: { '40. ': 2 } },
  }[fault];
  const all = [...outcome.keys()];
  const pick = (start) => {
    const found = all.filter((t) => t.startsWith(start));
    if (found.length === 0) problems0.push(`no test starting "${start}" ran`);
    const n = table.count?.[start];
    if (n !== undefined && found.length !== n) problems0.push(`expected ${n} tests starting "${start}", ran ${found.length}`);
    return found;
  };
  mustRed = table.red.flatMap(pick);
  mustGreen = table.green.flatMap(pick);
  notNamed = all.filter((t) => !mustRed.includes(t) && !mustGreen.includes(t));
} else if (fault === '1') {
  // The README: red every "5." to "10. refused" test but the one inside the repo; that one green.
  mustRed = everyRefused.filter((t) => !inside.includes(t));
  mustGreen = inside;
  for (const n of ['5', '6', '7', '8', '9', '10']) {
    if (!everyRefused.some((t) => t.startsWith(`${n}. refused: `))) problems0.push(`no "${n}. refused" test ran`);
  }
  if (inside.length !== 1) problems0.push('the refusal inside the repo did not run');
} else if (fault === '3') {
  // The README: red "9. refused: ... does not support (2)"; green "9. refused: a module with no
  // o4Contract" and scenario 6's refusals.
  mustRed = unsupported;
  mustGreen = [...contract.filter((t) => !unsupported.includes(t)), ...refused];
  if (unsupported.length !== 1 || contract.length !== 2) problems0.push('scenario 9 did not run as two tests');
} else if (fault === '4') {
  // The README: red "13. ... own tests made to fail"; green 12 and the other two 13.
  mustRed = ownTests;
  mustGreen = command.filter((t) => !ownTests.includes(t));
  if (ownTests.length !== 1 || command.length !== 4) problems0.push('the command group did not run as four tests');
} else {
  mustRed = helperLower;
  mustGreen = others;
  atLeast = helper;
}
const problems = [...problems0];
if (['1', '2', '3', '6', '7'].includes(fault) && refused.length === 0) problems.push('no "6. refused" test ran');
for (const t of mustRed) if (outcome.get(t) !== 'red') problems.push(`stayed green, must go red: ${t}`);
for (const t of mustGreen) if (outcome.get(t) !== 'green') problems.push(`went red, must stay green: ${t}`);
const red = [...outcome].filter(([, o]) => o === 'red').length;
console.log(`\nplant: fault ${fault}: ${red} of ${outcome.size} tests red.`);
for (const t of notNamed) console.log(`  (the README does not name this one: ${outcome.get(t)}: ${t})`);
for (const [t, o] of outcome) {
  console.log(`  ${o === 'red' ? 'RED  ' : 'green'}  ${t}`);
  if (o === 'red' && why.has(t)) console.log(`           why: ${why.get(t).slice(0, 400)}`);
}
if (atLeast) {
  const extra = atLeast.filter((t) => !mustRed.includes(t));
  for (const t of extra) console.log(`  (the README asks this one only "at least": ${outcome.get(t)}: ${t})`);
}
if (problems.length > 0) {
  console.log(`\nplant: fault ${fault} NOT caught as the README says:`);
  for (const p of problems) console.log(`  - ${p}`);
  process.exit(1);
}
console.log(`\nplant: fault ${fault} CAUGHT as the README says (${mustRed.length} red, ${mustGreen.length} green).`);
EOF
