#!/bin/bash
# Block until the OpenMRS REST API answers an authenticated session request, or fail.
# Usage: scripts/openmrs-wait.sh [timeout_seconds]   (default 1200)
set -uo pipefail

url="${OPENMRS_URL:-http://localhost:8080/openmrs}/ws/rest/v1/session"
timeout="${1:-1200}"
start=$(date +%s)

while :; do
  body=$(curl -s -m 20 -u "${OPENMRS_USER:-admin}:${OPENMRS_PASSWORD:-Admin123}" "$url" || true)
  if printf '%s' "$body" | grep -q '"authenticated":true'; then
    echo "OpenMRS ready after $(( $(date +%s) - start ))s"
    exit 0
  fi
  if [ -n "$(docker ps -a --filter name=backend --filter status=exited -q 2>/dev/null)" ]; then
    echo "OpenMRS backend container exited; see: docker compose logs backend" >&2
    exit 1
  fi
  if [ $(( $(date +%s) - start )) -ge "$timeout" ]; then
    echo "OpenMRS not ready after ${timeout}s" >&2
    exit 1
  fi
  sleep 10
done
