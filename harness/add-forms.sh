#!/bin/bash
# Add the synthetic forms of harness/data/forms/*.json to the running backend, over REST.
# A form that is already there is left alone, so this can be run again at any time.
# Fails loudly (exit 1) if the backend refuses a form: a suite that relies on it must not
# run without it. Harness data is synthetic only; these files are form metadata, no person.
#
# The backend's own data cannot be changed here (pre-filled images, specs/prefilled-test-backend.md):
# this adds to it after every start from the images, harness/reset.sh calls it.
# Usage: harness/add-forms.sh   (OPENMRS_URL, default http://localhost:8080/openmrs)
set -euo pipefail
cd "$(dirname "$0")/.."
url="${OPENMRS_URL:-http://localhost:8080/openmrs}/ws/rest/v1/form"
auth='admin:Admin123'

shopt -s nullglob
for file in harness/data/forms/*.json; do
  uuid=$(node -p 'JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")).uuid' "$file")
  have=$(curl -s -m 60 -o /dev/null -w '%{http_code}' -u "$auth" "$url/$uuid")
  if [ "$have" = 200 ]; then
    echo "add-forms: $file is already in the backend"
    continue
  fi
  code=$(curl -s -m 60 -o /dev/null -w '%{http_code}' -u "$auth" \
    -H 'Content-Type: application/json' -X POST "$url" --data-binary "@$file")
  if [ "$code" != 201 ] && [ "$code" != 200 ]; then
    echo "add-forms: the backend answered $code to $file; the form is not there." >&2
    exit 1
  fi
  if [ "$(curl -s -m 60 -o /dev/null -w '%{http_code}' -u "$auth" "$url/$uuid?v=full")" != 200 ]; then
    echo "add-forms: $file was accepted but cannot be read back." >&2
    exit 1
  fi
  echo "add-forms: added $file"
done
