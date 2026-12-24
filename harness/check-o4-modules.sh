#!/bin/bash
# The one command for specs/o4-modules.md (npm run check:o4-modules). README: e2e/o4-modules/.
#
#   1. Install the full site's packages if they are not installed, and build the full site with no
#      module (`npm run site-full:build`): scenario 2 reads that build.
#   2. Moment 1, no backend: the build group (scenarios 2 and 6, the inputs of planted faults 1
#      and 2). check:quick runs the same tests in its "one-build" step.
#   3. Moment 2: bring up the Docker backend if it is not running, wait for it, and run the site
#      group (scenarios 1, 3 and 4, port 4370), the planted group (fault 5, port 4372) and the
#      command group (scenarios 12 and 13: `npm run check:module`, port 4380) and the o3 group
#      (scenarios 43 to 46 of amendment 3: a module's O3 version in the pinned standard O3
#      frontend, ports 4374 and 4375).
#   4. Stop the backend if this script started it, and say how long each part took.
#
# Tests of what is not built yet (e2e/o4-modules/pending.json) are left out of every group, and
# named at the end; while any is pending, a run never exits 0 (it exits 2 when everything it ran
# passed). They run only with CHECK_O4_MODULES_ONLY=pending, which runs exactly them.
#
# Every group runs even if an earlier one failed; the exit code is 1 if any did.
#
# Settings:
#   KEEP_BACKEND=1            leave the backend running at the end either way
#   CHECK_O4_MODULES_ONLY     run only some of: build,site,planted,command,o3,pending
#                             (comma-separated). A
#                             partial run never exits 0: it exits 2 when everything it ran passed.
set -uo pipefail
cd "$(dirname "$0")/.."

playwright=(npx playwright test -c e2e/o4-modules/playwright.config.ts --trace off)
only="${CHECK_O4_MODULES_ONLY:-}"
wanted() {
  if [ "$1" = pending ]; then [[ ",${only}," == *",pending,"* ]]; return; fi
  [ -z "$only" ] || [[ ",${only}," == *",$1,"* ]]
}

pending_count="$(node -e 'console.log(JSON.parse(require("node:fs").readFileSync("e2e/o4-modules/pending.json", "utf8")).pending.length)')"

started_backend=0
compose=(docker compose -f "${OPENMRS_COMPOSE_FILE:-openmrs/docker-compose.yml}")
cleanup() {
  if [ "$started_backend" = 1 ] && [ "${KEEP_BACKEND:-0}" != 1 ]; then
    echo "Stopping the backend..."
    "${compose[@]}" down
  fi
}
trap cleanup EXIT

port_in_use() {
  curl -s -o /dev/null -m 2 "http://localhost:$1/"
  [ $? -ne 7 ] # 7: nothing is listening
}
for port in 4370 4372 4374 4375 4380; do
  if port_in_use "$port"; then
    echo "check:o4-modules: port ${port} is already in use. Stop whatever is using it and run again." >&2
    exit 1
  fi
done

started_at=$(date +%s)
status=0
took() { echo "check:o4-modules: $1 took $(( $(date +%s) - $2 )) s."; }

# 1. The full site's packages, and the full site with no module.
if [ ! -d sites/reference-48/node_modules ]; then npm run site-full:install || exit 1; fi
if wanted build; then
  part_at=$(date +%s)
  npm run site-full:build || exit 1
  took "the full site's build (no module)" "$part_at"
fi

needs_backend=0
if wanted site || wanted planted || wanted command || wanted o3 || wanted pending; then needs_backend=1; fi
if [ "$needs_backend" = 1 ]; then
  if [ -z "$("${compose[@]}" ps -q --status running backend)" ]; then
    echo "Starting the backend..."
    "${compose[@]}" up -d || exit 1
    started_backend=1
  fi
fi

# 2. Moment 1.
if wanted build; then
  part_at=$(date +%s)
  "${playwright[@]}" --project build --grep-invert @o4-modules-pending || status=1
  took "the build group (moment 1)" "$part_at"
fi

# 3. Moment 2.
if [ "$needs_backend" = 1 ]; then
  scripts/openmrs-wait.sh "${OPENMRS_WAIT_TIMEOUT:-1500}" || exit 1
  for group in site planted command o3; do
    if wanted "$group"; then
      part_at=$(date +%s)
      "${playwright[@]}" --project "$group" --grep-invert @o4-modules-pending || status=1
      took "the ${group} group (moment 2)" "$part_at"
    fi
  done
  if wanted pending; then
    part_at=$(date +%s)
    if [ "$pending_count" = 0 ]; then
      echo "check:o4-modules: nothing is pending (e2e/o4-modules/pending.json lists no check)."
    else
      "${playwright[@]}" --grep @o4-modules-pending || status=1
    fi
    took "the pending checks" "$part_at"
  fi
fi

echo "check:o4-modules: took $(( $(date +%s) - started_at )) s (the budget at moment 2 is 900 s)."
if [ "$status" != 0 ]; then
  echo "check:o4-modules: FAILED. See the scenario output above and e2e-report/o4-modules/." >&2
  exit 1
fi
if [ -n "$only" ]; then
  echo "check:o4-modules: everything that ran passed, but only these parts ran: ${only}."
  echo "A partial run is not a pass of check:o4-modules." >&2
  exit 2
fi
if [ "$pending_count" != 0 ]; then
  echo "check:o4-modules: everything that ran passed. ${pending_count} check(s) on e2e/o4-modules/pending.json"
  echo "were not run: what they check is not built yet. This is not a pass of the whole spec." >&2
  exit 2
fi
echo "check:o4-modules: every scenario passed."
exit 0
