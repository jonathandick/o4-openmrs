#!/bin/bash
# Scenario 55 of specs/o4-modules.md (amendment 3), the comparison itself: "The full site built with
# the made-up module has the same files as before this amendment."
#
#   harness/compare-module-build.sh <commit before the amendment's work>
#
# Builds the full site with the made-up module twice, here and in a temporary checkout of that
# commit, and compares every file. Exit code 0: the same files. 1: they differ, and which.
# About two minutes; no backend. Run once by the builder: it is not in check:quick, because every
# later change to the foundation would turn it red. The lasting half is
# e2e/o4-modules/build/unchanged-by-o3.scenario.ts.
#
# The installed packages are taken from this checkout (as links, not copies), so the commit must
# have the same lock files; it stops if not. Left out of the comparison: the build report's times,
# memory and source map sizes, and where the checkout is, which source maps hold.
set -euo pipefail
cd "$(dirname "$0")/.."
here="$PWD"
commit="$(git rev-parse --verify "${1:?name the commit from before the work}^{commit}")"
site=sites/reference-48
module=harness/fixtures/o4-module-made-up

git diff --quiet "$commit" -- package-lock.json "$site/package-lock.json" || {
  echo "compare-module-build: the lock files differ from ${commit}; compare by hand" >&2
  exit 1
}
mkdir -p test-results
work="$(mktemp -d "$here/test-results/compare-XXXXXX")"
cleanup() {
  git worktree remove --force "$work/before" 2>/dev/null || true
  rm -rf "$work"
}
trap cleanup EXIT

git worktree add --quiet --detach "$work/before" "$commit"
cp -al node_modules "$work/before/node_modules"
cp -al "$site/node_modules" "$work/before/$site/node_modules"
rm -rf "$work/before/$site/node_modules/.cache"

build() { # <checkout> <out>
  (cd "$1" && node packages/assemble/bin/o4-assemble.js build --site "$site" --out "$2" \
    --o4-package "@o4-fixtures/made-up-module=$module" >"$work/build.log" 2>&1) ||
    { tail -30 "$work/build.log" >&2; exit 1; }
  # The checkout's folder, wherever a file holds it, and what a report measures.
  { grep -rlF "$1" "$2" || true; } | while read -r file; do sed -i "s|$1|CHECKOUT|g" "$file"; done
  # A source map may also climb out of the checkout, by as many steps as the checkout is deep.
  find "$2" -name '*.map' -exec sed -i -E 's#(\.\./)+#UP/#g' {} +
  node -e '
    const fs = require("node:fs");
    const file = process.argv[1] + "/o4-build-report.json";
    const report = JSON.parse(fs.readFileSync(file, "utf8"));
    delete report.timings;
    delete report.peakMemoryBytes;
    for (const one of report.files) if (one.path.endsWith(".map")) delete one.size;
    fs.writeFileSync(file, JSON.stringify(report, null, 2));
  ' "$2"
}
build "$work/before" "$work/before/test-results/compare"
build "$here" "$here/test-results/compare-module-build"

if diff -rq "$work/before/test-results/compare" "$here/test-results/compare-module-build"; then
  echo "compare-module-build: the same $(find test-results/compare-module-build -type f | wc -l) files as at ${commit}."
else
  echo "compare-module-build: the files differ from those at ${commit} (above)." >&2
  exit 1
fi
