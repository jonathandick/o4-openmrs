#!/bin/bash
# Return the backend to its starting state: remove the containers and their data
# volumes, start fresh, wait until the REST API answers, and print how long it took.
# Works whether or not the backend was running.
#
# With a pre-filled pair (specs/prefilled-test-backend.md) the fresh volumes start as
# copies of the data saved in the pair's images, so the starting state is the one the
# pair's manifest records, and this takes about a minute. With images that start from an
# empty database, OpenMRS fills it again, which takes about 17 minutes.
#
# OPENMRS_COMPOSE_FILE names another compose file to reset, e.g. a pair that
# harness/backend-images/build.sh has just built.
# After the wait it adds the synthetic forms of harness/data/forms (harness/add-forms.sh): the
# pre-filled data lacks the form the chart's nutrition module asks for. If that fails, so does this.
# Destroys everything saved in the harness database. Harness data is synthetic only.
set -euo pipefail
cd "$(dirname "$0")/.."
compose=(docker compose -f "${OPENMRS_COMPOSE_FILE:-openmrs/docker-compose.yml}")

start=$(date +%s)
"${compose[@]}" down --volumes
"${compose[@]}" up -d
scripts/openmrs-wait.sh "${OPENMRS_WAIT_TIMEOUT:-1500}"
harness/add-forms.sh
echo "Reset finished in $(( $(date +%s) - start ))s"
