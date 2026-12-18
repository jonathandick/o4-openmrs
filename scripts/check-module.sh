#!/bin/bash
# `npm run check:module -- <folder>` (specs/o4-modules.md, scenarios 12 and 13): one command checks
# a module, from a checkout of this repo. The parts, each named on the output:
#   1. the rules          the lint setting (packages/assemble/o4-module-lint.config.mjs), run in the folder
#   2. the build          the full site built with the module added (the build applies the rules too)
#   3. the smoke test     e2e/smoke, on that build, against the Docker backend
#   4. the module's tests          `*.test.*` files, run by Vitest on a copy of the folder
#   5. the module's browser scenarios   `*.scenario.*` files, run by Playwright on that build
# A module that names `"o4Check": { "setUp": ..., "siteSettings": ... }` in its package.json
# (amendment 1; both inside its test-backend/ folder) gets two more things: its site settings are
# built into the site the command serves, and a sixth part, "the set-up", runs its set-up script
# after the build and before the browser scenarios, told the backend's address and login in
# O4_BACKEND_URL, O4_BACKEND_USER and O4_BACKEND_PASSWORD. A module that names neither has the
# five parts, as before.
# Every part runs unless one it needs is red (the smoke test and the browser scenarios need the
# build). The exit code is 1 if any part is red, 0 only when all five passed.
# Settings: KEEP_BACKEND=1 leaves the backend running if this script started it.
set -uo pipefail
cd "$(dirname "$0")/.."
root="$PWD"

if [ $# -ne 1 ] || [ ! -f "$1/package.json" ]; then
  echo "usage: npm run check:module -- <module folder>   (a folder with a package.json)" >&2
  exit 1
fi
folder="$(cd "$1" && pwd)"
name="$(node -p "require('$folder/package.json').name")"
work="$root/check-module-work/$(echo "$name" | tr -c 'A-Za-z0-9\n' '-')"
rm -rf "$work"
mkdir -p "$work"
port=4380
site_url="http://localhost:${port}/openmrs/spa/"

[ -d node_modules ] || npm ci --no-audit --no-fund || exit 1
[ -d sites/reference-48/node_modules ] || npm run site-full:install || exit 1

# o4Check (amendment 1): what the module names for its checks, and what is wrong with it.
o4_set_up="$(node -p "(require('$folder/package.json').o4Check||{}).setUp||''")"
o4_settings="$(node -p "(require('$folder/package.json').o4Check||{}).siteSettings||''")"
o4_problems=()
o4_problem_of() { # o4_problem_of <o4Check key> <file>: a file must be inside test-backend/ and there
  local normal
  normal="$(node -p "require('path').posix.normalize(process.argv[1])" "$2")"
  case "$normal" in
    test-backend/*) ;;
    *) o4_problems+=("$name: $2: o4Check.$1 must name a file inside test-backend/ of the module") ; return ;;
  esac
  [ -f "$folder/$normal" ] || o4_problems+=("$name: $2: o4Check.$1 names a file that is not there")
}
[ -z "$o4_set_up" ] || o4_problem_of setUp "$o4_set_up"
[ -z "$o4_settings" ] || o4_problem_of siteSettings "$o4_settings"
set_up_wrong=0
for p in "${o4_problems[@]+"${o4_problems[@]}"}"; do case "$p" in *"o4Check.setUp"*) set_up_wrong=1 ;; esac; done

declare -A result
parts=(rules build smoke tests scenarios)
[ -z "$o4_set_up" ] || parts=(rules build setup smoke tests scenarios)
label() {
  case "$1" in
    rules) echo "the rules" ;;
    build) echo "the build" ;;
    smoke) echo "the smoke test" ;;
    tests) echo "the module's tests" ;;
    setup) echo "the set-up" ;;
    scenarios) echo "the module's browser scenarios" ;;
  esac
}
part() { # part <key> <command...>: run, record, say
  local key="$1"
  shift
  echo
  echo "check:module: $(label "$key"): running"
  local at=$SECONDS
  if "$@"; then result[$key]=passed; else result[$key]=RED; fi
  echo "check:module: $(label "$key"): ${result[$key]} ($((SECONDS - at)) s)"
}
skip() {
  result[$1]=RED
  echo
  echo "check:module: $(label "$1"): not run, because $2 is red"
}

started_backend=0
server_pid=
compose=(docker compose -f "${OPENMRS_COMPOSE_FILE:-openmrs/docker-compose.yml}")
cleanup() {
  [ -n "$server_pid" ] && kill "$server_pid" 2>/dev/null
  if [ "$started_backend" = 1 ] && [ "${KEEP_BACKEND:-0}" != 1 ]; then "${compose[@]}" down; fi
}
trap cleanup EXIT

# 1. The rules, in the module's own folder, with no site and no build.
rules() { (cd "$folder" && "$root/node_modules/.bin/eslint" --config "$root/packages/assemble/o4-module-lint.config.mjs" .); }
part rules rules

# 2. The build.
# The module's site settings (amendment 1) are read after the site's own, so they win. They are
# copied to the built folder beside the site's settings file, and the site is told their address.
module_settings_name=o4-module-site-settings.json
build() {
  local urls=()
  if [ -n "$o4_settings" ]; then
    urls=(--config-url /openmrs/spa/site-config.json --config-url "/openmrs/spa/$module_settings_name")
  fi
  node packages/assemble/bin/o4-assemble.js build --site sites/reference-48 --out "$work/dist" --o4-package "$name=$folder" "${urls[@]+"${urls[@]}"}" || return 1
  if [ -n "$o4_settings" ]; then cp "$folder/$o4_settings" "$work/dist/$module_settings_name"; fi
}
if [ "${#o4_problems[@]}" -gt 0 ]; then
  # A file named for the checks that is wrong (rule 14): said, and nothing that needs it is run.
  echo
  for p in "${o4_problems[@]}"; do echo "check:module: $p" >&2; done
  result[build]=RED
  echo "check:module: the build: not run, because o4Check is wrong"
  if [ "$set_up_wrong" = 1 ]; then
    echo "check:module: the set-up: RED (o4Check names a set-up script that cannot be run)"
    result[setup]=RED
  fi
else
  part build build
fi

# 4. The module's tests, on a copy inside this repo (so the libraries are found), no backend.
mkdir -p "$work/module"
(cd "$folder" && tar --exclude=node_modules --exclude=.git -cf - .) | tar -xf - -C "$work/module"
tests() { node_modules/.bin/vitest run --root "$work/module" --config "$root/scripts/module-check/vitest.config.mjs"; }
part tests tests

# 3 and 5 need the backend and the build.
if [ "${result[build]}" = passed ]; then
  if [ -z "$("${compose[@]}" ps -q --status running backend 2>/dev/null)" ]; then
    echo
    echo "check:module: starting the backend"
    "${compose[@]}" up -d && started_backend=1
  fi
  scripts/openmrs-wait.sh "${OPENMRS_WAIT_TIMEOUT:-1500}"
  node packages/assemble/bin/o4-assemble.js serve --dir "$work/dist" --port "$port" >"$work/serve.log" 2>&1 &
  server_pid=$!
  for _ in $(seq 1 60); do curl -s -o /dev/null "$site_url" && break; sleep 1; done
  smoke() { SITE_URL="$site_url" npx playwright test -c e2e/smoke/playwright.config.ts --trace off smoke.scenario; }
  if [ -n "$o4_set_up" ]; then
    # The set-up runs after the build and before the browser scenarios, on the Docker backend.
    set_up() {
      O4_BACKEND_URL="${OPENMRS_URL:-http://localhost:8080/openmrs}" \
        O4_BACKEND_USER="${OPENMRS_USER:-admin}" O4_BACKEND_PASSWORD="${OPENMRS_PASSWORD:-Admin123}" \
        node "$folder/$o4_set_up"
    }
    part setup set_up
  fi
  part smoke smoke
  scenarios() {
    local found
    found="$(cd "$work/module" && find . -path ./node_modules -prune -o -name '*.scenario.ts' -print -o -name '*.scenario.js' -print | head -1)"
    if [ -z "$found" ]; then echo "check:module: the module has no browser scenarios (*.scenario.ts)"; return 1; fi
    O4_MODULE_COPY="$work/module" O4_MODULE_SITE_URL="$site_url" npx playwright test -c scripts/module-check/playwright.config.mjs --trace off
  }
  if [ "${result[setup]:-}" = RED ]; then
    skip scenarios "the set-up"
  else
    part scenarios scenarios
  fi
else
  [ -z "$o4_set_up" ] || [ -n "${result[setup]:-}" ] || skip setup "the build"
  skip smoke "the build"
  skip scenarios "the build"
fi

echo
echo "check:module: $name"
red=0
for key in "${parts[@]}"; do
  echo "  $(label "$key"): ${result[$key]}"
  [ "${result[$key]}" = passed ] || red=1
done
if [ "$red" = 1 ]; then echo "check:module: RED" >&2; exit 1; fi
echo "check:module: every part passed"
