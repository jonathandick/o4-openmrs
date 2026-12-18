#!/bin/bash
# `npm run lint:module -- <folder>`: the lint setting of a module (specs/o4-modules.md, scenario
# 11), run in the module's folder, with no site and no build.
set -uo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
[ $# -eq 1 ] && [ -d "$1" ] || { echo "usage: npm run lint:module -- <module folder>" >&2; exit 1; }
cd "$1" && exec "$root/node_modules/.bin/eslint" --config "$root/packages/assemble/o4-module-lint.config.mjs" .
