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
# Amendment 2 (rules 16 to 20, 23): the tests part runs every check file the module has, each by
# the runner it is written for (Vitest, or Node's own runner, read from the file's imports), and
# names every one it could not run; a module with a TypeScript file gets a part, "the type check",
# run in strict mode; the module's own browser settings (`o4Check.browserSettings`) are used for
# its browser scenarios; every check and set-up is told O4_MODULE_SITE_URL, O4_BACKEND_URL,
# O4_BACKEND_USER and O4_BACKEND_PASSWORD; a mocked module is built with mocked modules allowed;
# and the output ends with an account of what ran and what did not.
# Amendment 3 (rule 30): a last part, "in O3", makes the module's O3 version, adds it to the
# standard O3 frontend against the Docker backend and opens its pages and pieces
# (scripts/module-check/in-o3.mjs; ports 4381 and 4382). A module that declares `o4Only` with its
# sentence has no such part, and the account gives the sentence; an `o4Only` that is empty or not
# a sentence is red before anything is built.
# With --scenarios-in-o3 (opt-in; README.md, "A module's own scenarios inside O3"), one part more,
# "the scenarios in O3": the module's own browser scenarios, run a second time, inside standard O3
# with the module added (scripts/module-check/scenarios-in-o3.mjs). With --with <other folder> as
# well, that O3 holds the other module too, and both modules' scenarios are run there; no other part
# looks at the other module. Without the option nothing of this is run or said.
# Every part runs unless one it needs is red (the smoke test and the browser scenarios need the
# build). The exit code is 1 if any part is red, 0 only when every part passed.
# Settings: KEEP_BACKEND=1 leaves the backend running if this script started it.
set -uo pipefail
cd "$(dirname "$0")/.."
root="$PWD"

scenarios_in_o3=0
with_folder=""
if [ $# -gt 1 ]; then
  o4_args=()
  o4_args_wrong=0
  while [ $# -gt 0 ]; do
    case "$1" in
      --scenarios-in-o3) scenarios_in_o3=1 ;;
      --with)
        shift
        if [ -n "$with_folder" ] || [ ! -f "${1:-}/package.json" ]; then o4_args_wrong=1; break; fi
        with_folder="$(cd "$1" && pwd)"
        ;;
      *) o4_args+=("$1") ;;
    esac
    shift
  done
  if [ "$o4_args_wrong" = 1 ] || { [ -n "$with_folder" ] && [ "$scenarios_in_o3" = 0 ]; }; then
    echo "check:module: --with takes one other module's folder, and only together with --scenarios-in-o3" >&2
    o4_args=()
  fi
  set -- "${o4_args[@]+"${o4_args[@]}"}"
fi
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

# o4Only (rule 25): read before anything is built.
o4_only_is="$(node -p "const o=require('$folder/package.json').o4Only; o===undefined?'none':typeof o==='string'&&o.trim()!==''?'sentence':'wrong'")"
if [ "$o4_only_is" = wrong ]; then
  echo "check:module: $name: package.json: o4Only must be one sentence that says why the module cannot work in O3" >&2
  echo "check:module: RED" >&2
  exit 1
fi
o4_only=""
[ "$o4_only_is" = none ] || o4_only="$(node -p "require('$folder/package.json').o4Only")"

[ -d node_modules ] || npm ci --no-audit --no-fund || exit 1
[ -d sites/reference-48/node_modules ] || npm run site-full:install || exit 1

# o4Check (amendment 1): what the module names for its checks, and what is wrong with it.
o4_set_up="$(node -p "(require('$folder/package.json').o4Check||{}).setUp||''")"
o4_settings="$(node -p "(require('$folder/package.json').o4Check||{}).siteSettings||''")"
o4_browser_settings="$(node -p "(require('$folder/package.json').o4Check||{}).browserSettings||''")"
o4_mocked="$(node -p "require('$folder/package.json').o4Mocked||''")"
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
if [ -n "$o4_browser_settings" ]; then
  # Rule 17: a browserSettings that names a file that is not there is red before anything is built.
  [ -f "$folder/$o4_browser_settings" ] ||
    o4_problems+=("$name: $o4_browser_settings: o4Check.browserSettings names a file that is not there")
fi
set_up_wrong=0
for p in "${o4_problems[@]+"${o4_problems[@]}"}"; do case "$p" in *"o4Check.setUp"*) set_up_wrong=1 ;; esac; done

# Rule 18: every check and every set-up is told the same things under the same names.
export O4_MODULE_SITE_URL="$site_url"
export O4_BACKEND_URL="${OPENMRS_URL:-http://localhost:8080/openmrs}"
export O4_BACKEND_USER="${OPENMRS_USER:-admin}"
export O4_BACKEND_PASSWORD="${OPENMRS_PASSWORD:-Admin123}"

declare -A result
# The type check is a part only for a module with a TypeScript file among the files the rules read.
has_typescript="$(cd "$folder" && find . \( -name node_modules -o -name '.?*' \) -prune -o \( -name '*.ts' -o -name '*.tsx' -o -name '*.mts' -o -name '*.cts' \) ! -name '*.test.*' ! -name '*.spec.*' ! -name '*.scenario.*' -print | head -1)"
parts=(rules build smoke tests scenarios)
[ -z "$o4_set_up" ] || parts=(rules build setup smoke tests scenarios)
if [ -n "$has_typescript" ]; then
  parts=("${parts[@]/tests/tests typecheck}")
fi
read -r -a parts <<<"${parts[*]}"
[ -n "$o4_only" ] || parts+=(ino3)
[ -n "$o4_only" ] || [ "$scenarios_in_o3" = 0 ] || parts+=(scenarios_o3)
label() {
  case "$1" in
    rules) echo "the rules" ;;
    build) echo "the build" ;;
    smoke) echo "the smoke test" ;;
    tests) echo "the module's tests" ;;
    typecheck) echo "the type check" ;;
    setup) echo "the set-up" ;;
    scenarios) echo "the module's browser scenarios" ;;
    ino3) echo "in O3" ;;
    scenarios_o3) echo "the scenarios in O3" ;;
  esac
}
part() { # part <key> <command...>: run, record, say
  local key="$1"
  shift
  echo
  echo "check:module: $(label "$key"): running"
  local at=$SECONDS
  "$@" 2>&1 | tee "$work/out-$key.log"
  if [ "${PIPESTATUS[0]}" = 0 ]; then result[$key]=passed; else result[$key]=RED; fi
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
  local list=()
  if [ -n "$o4_mocked" ] || [ -d "$folder/src/data/mock" ]; then
    # Rule 23: this command is trying the module and deploying nothing, so mocked modules are allowed.
    node -e "const l=JSON.parse(require('fs').readFileSync('sites/reference-48/modules.json','utf8')); l.allowMocked=true; require('fs').writeFileSync(process.argv[1], JSON.stringify(l,null,2)+'\\n')" "$work/modules-allow-mocked.json"
    list=(--modules "$work/modules-allow-mocked.json")
  fi
  node packages/assemble/bin/o4-assemble.js build --site sites/reference-48 "${list[@]+"${list[@]}"}" --out "$work/dist" --o4-package "$name=$folder" "${urls[@]+"${urls[@]}"}" || return 1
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
tests() { node scripts/module-check/tests.mjs "$work/module" "$root" "$work/account-tests.txt"; }
part tests tests
typecheck() { node scripts/module-check/typecheck.mjs "$work/module" "$root" "$work" "$work/account-typecheck.txt"; }
if [ -n "$has_typescript" ]; then part typecheck typecheck; fi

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
    set_up() { node "$folder/$o4_set_up"; }
    part setup set_up
  fi
  part smoke smoke
  scenarios() {
    local found
    found="$(cd "$work/module" && find . -path ./node_modules -prune -o -name '*.scenario.ts' -print -o -name '*.scenario.js' -print | head -1)"
    if [ -z "$found" ]; then echo "check:module: the module has no browser scenarios (*.scenario.ts)"; return 1; fi
    local own=""
    [ -z "$o4_browser_settings" ] || own="$work/module/$o4_browser_settings"
    O4_MODULE_BROWSER_SETTINGS="$own" O4_MODULE_COPY="$work/module" npx playwright test -c scripts/module-check/playwright.config.mjs --trace off
  }
  if [ "${result[setup]:-}" = RED ]; then
    skip scenarios "the set-up"
  else
    part scenarios scenarios
  fi
  # Rule 30: after the set-up; the module's browser scenarios are not run a second time.
  if [ -z "$o4_only" ]; then
    in_o3() { node scripts/module-check/in-o3.mjs "$folder" "$work" "$work/account-in-o3.txt"; }
    if [ "${result[setup]:-}" = RED ]; then skip ino3 "the set-up"; else part ino3 in_o3; fi
  fi
else
  [ -z "$o4_set_up" ] || [ -n "${result[setup]:-}" ] || skip setup "the build"
  skip smoke "the build"
  skip scenarios "the build"
  [ -n "$o4_only" ] || skip ino3 "the build"
fi
if [ -z "$o4_only" ] && [ "$scenarios_in_o3" = 1 ]; then
  scenarios_o3() {
    node scripts/module-check/scenarios-in-o3.mjs "$folder" "$work" "$work/account-scenarios-in-o3.txt" ${with_folder:+"$with_folder"}
  }
  if [ "${result[build]}" != passed ]; then
    skip scenarios_o3 "the build"
  elif [ "${result[setup]:-}" = RED ]; then
    skip scenarios_o3 "the set-up"
  else
    part scenarios_o3 scenarios_o3
  fi
fi

echo
echo "check:module: $name"
red=0
for key in "${parts[@]}"; do
  echo "  $(label "$key"): ${result[$key]}"
  [ "${result[$key]}" = passed ] || red=1
done

# Rule 19: the account. For each part the files and tests that ran; every check file that was not
# run, with the reason; each kind of check the module does not have. Nothing that was not run is
# called passed.
counted() { # counted <part key>: "N passed, M failed" read from the part's own output
  local file="$work/out-$1.log" ok bad
  if [ -z "${result[$1]:-}" ] || [ ! -f "$file" ]; then echo "not run"; return; fi
  ok="$(grep -Eo '[0-9]+ passed' "$file" | tail -1)"
  bad="$(grep -Eo '[0-9]+ failed' "$file" | tail -1)"
  echo "${ok:-0 passed}${bad:+, $bad}"
}
rule_files="$(cd "$folder" && find . \( -name node_modules -o -name '.?*' \) -prune -o \( -name '*.js' -o -name '*.jsx' -o -name '*.mjs' -o -name '*.cjs' -o -name '*.ts' -o -name '*.tsx' -o -name '*.mts' -o -name '*.cts' \) ! -name '*.test.*' ! -name '*.spec.*' ! -name '*.scenario.*' -print | wc -l)"
echo
echo "the account of $name:"
echo "  the rules: ${rule_files// /} files read (the lint setting; the build applies them again)"
if [ "${result[build]}" = passed ]; then
  echo "  the build: 1 O4 module built into the full site"
else
  echo "  the build: not built (it failed or was not run)"
fi
[ -z "$o4_set_up" ] || echo "  the set-up: 1 script ($o4_set_up), ${result[setup]:-not run}"
echo "  the smoke test: $(counted smoke)"
if [ -s "$work/account-tests.txt" ]; then sed 's/^/  /' "$work/account-tests.txt"; else echo "  the module's tests: not run"; fi
if [ -n "$has_typescript" ]; then
  if [ -s "$work/account-typecheck.txt" ]; then sed 's/^/  /' "$work/account-typecheck.txt"; else echo "  the type check: not run (no result)"; fi
else
  echo "  the type check: not run, because the module has no TypeScript file"
fi
echo "  the module's browser scenarios: $(counted scenarios)"
[ -n "$o4_set_up" ] || echo "  no set-up: the module names none"
if [ -n "$o4_browser_settings" ]; then
  echo "  browser settings: the module's own ($o4_browser_settings)"
else
  echo "  browser settings: the foundation's (the module names none)"
fi
if [ -n "$o4_only" ]; then
  echo "  in O3: not run, because the module is for O4 only. The module says: $o4_only"
elif [ -s "$work/account-in-o3.txt" ]; then
  sed 's/^/  /' "$work/account-in-o3.txt"
else
  echo "  in O3: not run"
fi
if [ "$scenarios_in_o3" = 1 ]; then
  if [ -n "$o4_only" ]; then
    echo "  scenarios in O3: not run, because the module is for O4 only. The module says: $o4_only"
  elif [ -s "$work/account-scenarios-in-o3.txt" ]; then
    sed 's/^/  /' "$work/account-scenarios-in-o3.txt"
  else
    echo "  scenarios in O3: not run"
  fi
fi
if [ -n "$o4_mocked" ]; then
  echo "  mocked: yes. The module says: $o4_mocked"
else
  echo "  mocked: no (the module declares no o4Mocked)"
fi

if [ "$red" = 1 ]; then echo "check:module: RED" >&2; exit 1; fi
echo "check:module: every part passed"
