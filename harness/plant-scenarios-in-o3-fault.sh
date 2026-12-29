#!/bin/bash
# Plants one fault in the part "the scenarios in O3" of `npm run check:module -- <folder>
# --scenarios-in-o3`, runs the checks that must see it (e2e/o4-modules/command/
# scenarios-in-o3.scenario.ts), and takes the fault out again.
#
#   harness/plant-scenarios-in-o3-fault.sh A to W    one fault
#   harness/plant-scenarios-in-o3-fault.sh --applies   does every patch still fit the code? No run.
#
# The faults are the patches of harness/fixtures/o4-module-scenarios-in-o3-faults/. A check of the
# table below that is still green with its fault in is a fault that slipped. A fault is seen only
# when the one failure the runner names is the check of the table: another's failure is not counted.
# The patch is taken out on exit, whatever happens; nothing starts if the files it changes have
# changes of their own.
# Needs what the checks need: npm ci, npm run site-full:install, the Docker backend up.
# Exit 0: every check named for the fault went red; 1: one stayed green; 2: could not run.
set -uo pipefail
cd "$(dirname "$0")/.."
faults=harness/fixtures/o4-module-scenarios-in-o3-faults

if [ "${1:-}" = --applies ]; then
  bad=0
  for patch in "$faults"/*.patch; do
    if git apply --check "$patch"; then echo "plant: $(basename "$patch") fits."; else bad=2; fi
  done
  exit "$bad"
fi
case "${1:-}" in
  A | B) checks=(1) ;;
  C) checks=(4) ;;
  D) checks=(1 4) ;;
  E) checks=(5) ;;
  F | O) checks=(6) ;;
  G) checks=(7) ;;
  H) checks=(8 9) ;;
  V) checks=(8) ;;
  I) checks=(10) ;;
  J | W) checks=(11) ;;
  K) checks=(2) ;;
  L | M | N) checks=(3) ;;
  P | Q) checks=(12) ;;
  R) checks=(13) ;;
  S) checks=(14) ;;
  T) checks=(15) ;;
  U) checks=(16) ;;
  *) echo "usage: $0 A to W, or --applies" >&2; exit 2 ;;
esac
patch="$(ls "$faults/$1"-*.patch)"
if [ -n "$(git status --porcelain -- scripts)" ]; then
  echo "plant: scripts has changes of its own; commit or put them away first." >&2
  exit 2
fi
git apply "$patch" || exit 2
trap 'git apply -R "$patch" && echo "plant: fault taken out again."' EXIT
trap 'exit 130' INT TERM
echo "plant: $(basename "$patch") planted."
# The names under the runner's closing "N failed", one line each. That summary stands two spaces in;
# a check's message, which may hold the summary of a runner the command started, stands further in.
failures() { sed -nE '/^  [0-9]+ failed$/,/^  [0-9]+ (passed|skipped|flaky|did not run)/p' <<<"$1" | grep -E '^    \[command\] › '; }
slipped=0
for one in "${checks[@]}"; do
  out="$(npx playwright test -c e2e/o4-modules/playwright.config.ts --project=command --trace off -g "so3-$one\. " scenarios-in-o3 2>&1)"
  failed="$(failures "$out")"
  if [ "$(grep -c . <<<"$failed")" = 1 ] && grep -qF " › so3-$one. " <<<"$failed"; then
    echo "plant: fault $1: so3-$one went RED, at:"
    # The check's own line that did not hold; or where it stands, when the runner shows no line.
    grep -E '^ +> +[0-9]+ \|' <<<"$out" | tail -1 | grep . ||
      grep -E '^ +at .*/scenarios-in-o3\.scenario\.ts:[0-9]+' <<<"$out" | tail -1
  elif [ -z "$failed" ] && grep -qE '^  1 passed' <<<"$out"; then
    echo "plant: fault $1: so3-$one stayed green: SLIPPED"
    slipped=1
  else
    echo "$out" | tail -20
    echo "plant: fault $1: so3-$one did not run, or something else failed" >&2
    exit 2
  fi
done
exit "$slipped"
