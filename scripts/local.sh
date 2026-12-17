#!/bin/bash
# See the current O4 on your own computer, beside standard O3 (specs/local-view.md).
#
#   scripts/local.sh up      build O4 from this copy of the repo, start everything, wait
#   scripts/local.sh down    stop everything; the data is kept
#   scripts/local.sh reset   return the data to its starting state; leaves everything running
#   scripts/local.sh status  what is running, and which branch and commit O4 was built from
#
# Everything runs inside Docker. On the computer itself this script runs only `docker` and
# `git`, plus `sleep` and `rm`; the rest is the shell's own. It is written for the old bash
# that macOS ships (3.2), so it uses nothing newer.
#
# O4_LOCAL_BUILD_OPTIONS: extra options for `docker build`, for a network that needs them
# (a company proxy, a cloud session). Normally unset.
# O4_LOCAL_WAIT_SECONDS: how long `up` waits for everything to be ready (default 1500).
set -u

case "$0" in
  */*) cd "${0%/*}/.." || exit 1 ;;
  *) cd .. || exit 1 ;;
esac

project=openmrs
image=openmrs-o4
o4_port=8040
o3_port=8030
backend_port=8080
o4_url="http://localhost:${o4_port}/openmrs/spa"
o3_url="http://localhost:${o3_port}/openmrs/spa"
version_url="http://localhost:${o4_port}/o4-version"

usage() {
  echo "Usage: scripts/local.sh up | down | reset | status"
  echo "  up      build O4 from this copy of the repo, start everything, wait until ready"
  echo "  down    stop everything (the data is kept)"
  echo "  reset   return the data to its starting state"
  echo "  status  what is running and which O4 it is"
}

stop() { # message lines
  echo >&2
  for line in "$@"; do echo "$line" >&2; done
  exit 1
}

# ---- what must be there before anything starts ----------------------------------------

need_docker() {
  command -v docker >/dev/null 2>&1 ||
    stop "Docker is not installed (no \`docker\` command was found)." \
      "Install Docker Desktop, start it, then run this command again."
  docker info >/dev/null 2>&1 ||
    stop "Docker is not running." \
      "Start Docker Desktop, wait until it says it is running, then run this command again."
  docker compose version >/dev/null 2>&1 ||
    stop "This Docker has no \`docker compose\` command." \
      "Update Docker Desktop, then run this command again."
}

need_git() {
  command -v git >/dev/null 2>&1 ||
    stop "git is not installed (no \`git\` command was found)." "Install git, then run this command again."
  git rev-parse HEAD >/dev/null 2>&1 ||
    stop "This folder is not a git copy of the O4 repo." \
      "Get one with \`git clone\`, then run scripts/local.sh from inside it."
}

port_answers() { # port: is anything listening on it on this computer?
  (exec 3<>"/dev/tcp/127.0.0.1/$1") 2>/dev/null
}

port_is_ours() { # port: is it held by a container of this project?
  [ -n "$(docker ps -q --filter "label=com.docker.compose.project=${project}" --filter "publish=$1" 2>/dev/null)" ]
}

need_ports() {
  local port what
  for port in "$o4_port" "$o3_port" "$backend_port"; do
    if port_answers "$port" && ! port_is_ours "$port"; then
      case "$port" in
        "$o4_port") what="O4" ;;
        "$o3_port") what="standard O3" ;;
        *) what="the OpenMRS backend" ;;
      esac
      stop "Port ${port} is already in use on this computer, and ${what} needs it." \
        "Stop whatever is using port ${port}, then run this command again. Nothing was started."
    fi
  done
}

login_steps() {
  stop "The test backend could not be downloaded: GitHub's container registry refused, because this computer is not logged in to it (or the login is no longer accepted). Nothing was started." \
    "To log in, once:" \
    "  1. On github.com: Settings, Developer settings, Personal access tokens, Tokens (classic)," \
    "     Generate new token (classic). Tick only read:packages. Copy the token." \
    "  2. In this terminal: docker login ghcr.io -u <your GitHub user name>" \
    "     and paste the token when it asks for a password." \
    "  3. Run this command again."
}

# Download the published images this computer does not have yet. The backend pair is
# private, so this is where a missing registry login shows.
need_images() {
  local ref missing="" reason
  for ref in $(docker compose config --images 2>/dev/null); do
    [ "$ref" = "$image" ] && continue
    docker image inspect "$ref" >/dev/null 2>&1 || missing="$missing $ref"
  done
  [ -z "$missing" ] && return 0
  # Ask the registry first, quietly, whether it will hand each image over. A refused login
  # then gives the login steps alone, not a screen of Docker's own errors above them.
  for ref in $missing; do
    case "$ref" in ghcr.io/*) ;; *) continue ;; esac
    reason="$(docker manifest inspect "$ref" 2>&1 >/dev/null)" && continue
    case "$reason" in
      *unauthorized* | *denied* | *"authentication required"* | *"no basic auth credentials"*)
        login_steps
        ;;
    esac
  done
  echo "Downloading what this computer does not have yet (the test backend is about 1 GB)..."
  docker compose pull --ignore-buildable && return 0
  # It failed. Ask again for each missing image, quietly, to learn why.
  for ref in $missing; do
    docker image inspect "$ref" >/dev/null 2>&1 && continue
    reason="$(docker pull "$ref" 2>&1)" && continue
    case "$reason" in
      *unauthorized* | *denied* | *"authentication required"* | *"no basic auth credentials"*)
        case "$ref" in ghcr.io/*) login_steps ;; esac
        ;;
    esac
    stop "Could not download ${ref}. Nothing was started." \
      "Docker said: ${reason##*$'\n'}" \
      "Check the internet connection, then run this command again."
  done
  stop "The download failed. Nothing was started. Run this command again."
}

# ---- which copy of the repo this is ---------------------------------------------------

# Sets branch, commit, tree and uncommitted. `tree` is git's fingerprint of every file in
# this copy as it is now (committed or not, ignored files left out), so two copies with the
# same `tree` build the same O4.
read_copy() {
  local index
  commit="$(git rev-parse HEAD)"
  branch="$(git rev-parse --abbrev-ref HEAD)"
  [ "$branch" = "HEAD" ] && branch="(no branch)"
  index="$(git rev-parse --git-dir)/o4-local-index.$$"
  tree="$(
    export GIT_INDEX_FILE="$index"
    git read-tree HEAD && git add -A . >/dev/null 2>&1 && git write-tree
  )"
  rm -f "$index"
  [ -n "$tree" ] || stop "Could not read the state of this copy of the repo with git."
  if [ "$tree" = "$(git rev-parse 'HEAD^{tree}')" ]; then uncommitted=no; else uncommitted=yes; fi
}

label_of() { # container or image, label name
  docker inspect --format "{{ index .Config.Labels \"$2\" }}" "$1" 2>/dev/null
}

image_matches_copy() {
  [ "$(label_of "$image" o4.fingerprint)" = "$tree" ] &&
    [ "$(label_of "$image" o4.commit)" = "$commit" ] &&
    [ "$(label_of "$image" o4.branch)" = "$branch" ]
}

build_o4() {
  if image_matches_copy; then
    echo "O4 is already built from this copy of the repo. Nothing changed, so nothing is built."
    return 0
  fi
  echo "Building O4 from this copy of the repo, inside Docker (the first time takes a few minutes)..."
  # shellcheck disable=SC2086 # the extra options are several words on purpose
  docker build ${O4_LOCAL_BUILD_OPTIONS:-} \
    --build-arg "O4_BRANCH=$branch" \
    --build-arg "O4_COMMIT=$commit" \
    --build-arg "O4_UNCOMMITTED=$uncommitted" \
    --build-arg "O4_FINGERPRINT=$tree" \
    -t "$image" . ||
    stop "Building O4 failed. The reason is in the lines above." \
      "What was running before is still running, with the O4 that was built before."
}

# ---- starting and waiting -------------------------------------------------------------

inside_o4() { # url: fetch it from inside the O4 web server's container
  docker compose exec -T o4 wget -q -T 15 -O - --header "Authorization: Basic YWRtaW46QWRtaW4xMjM=" "$1" 2>/dev/null
}

wait_until_ready() {
  local limit="${O4_LOCAL_WAIT_SECONDS:-1500}" began=$SECONDS failed waiting=""
  echo "Waiting until everything is ready (about a minute; much longer if the database starts empty)..."
  while :; do
    case "$(inside_o4 http://127.0.0.1/openmrs/ws/rest/v1/session)" in
      *'"authenticated":true'*)
        if ! inside_o4 http://127.0.0.1/openmrs/spa/ >/dev/null; then
          waiting="O4's web server"
        elif ! inside_o4 http://gateway/openmrs/spa/ >/dev/null; then
          waiting="standard O3"
        elif ! port_answers "$o4_port" || ! port_answers "$o3_port"; then
          waiting="the two addresses on this computer"
        else
          return 0
        fi
        ;;
      *) waiting="the OpenMRS backend" ;;
    esac
    failed="$(docker compose ps --all --status exited --status restarting --status dead --format '{{.Service}}' 2>/dev/null)"
    if [ -n "$failed" ]; then
      stop "A part stopped by itself while starting: ${failed//$'\n'/, }." \
        "See why with: docker compose logs --tail 100 ${failed%%$'\n'*}"
    fi
    if [ $((SECONDS - began)) -ge "$limit" ]; then
      stop "Not ready after ${limit} seconds. Still waiting for: ${waiting}." \
        "See what it is doing with: docker compose logs --tail 100"
    fi
    sleep 5
  done
}

# Add the synthetic forms of harness/data/forms to the backend, as harness/reset.sh does
# (the backend images are pre-filled and do not hold them). Safe to run again: a form that
# is already there is left alone. harness/add-forms.sh needs `node` and `curl` on this
# computer; without them O4 still starts, but the forms are missing, and it says so.
add_forms() {
  if ! command -v node >/dev/null 2>&1 || ! command -v curl >/dev/null 2>&1; then
    echo
    echo "WARNING: the synthetic forms were NOT added, because this computer has no node or curl command."
    echo "Some screens (the patient chart's feeding form, for one) will show an error until they are."
    echo "Install Node.js, then run scripts/local.sh up again; that adds them without changing anything else."
    return 0
  fi
  echo "Adding the synthetic forms..."
  OPENMRS_URL="http://localhost:${backend_port}/openmrs" harness/add-forms.sh ||
    stop "Everything is running, but the synthetic forms could not be added to it. The reason is in the lines above." \
      "Some screens (the patient chart's feeding form, for one) will show an error." \
      "Run scripts/local.sh up again to try once more."
}

start_everything() {
  docker compose up -d --no-build ||
    stop "Docker could not start everything. The reason is in the lines above."
  wait_until_ready
  add_forms
}

say_ready() { # seconds
  echo
  echo "Ready. It took $1 seconds."
  echo "  O4:           ${o4_url}"
  echo "  Standard O3:  ${o3_url}"
  echo "  Which O4:     ${version_url}"
  echo "  Log in as admin / Admin123"
}

# ---- the four commands ----------------------------------------------------------------

up() {
  need_docker
  need_git
  need_ports
  need_images
  read_copy
  build_o4
  start_everything
  say_ready "$SECONDS"
}

down() {
  need_docker
  docker compose down || stop "Docker could not stop everything. The reason is in the lines above."
  echo "Stopped. The data is kept. Start again with: scripts/local.sh up"
}

reset() {
  need_docker
  need_git
  echo "Returning the data to its starting state. Everything saved since is thrown away..."
  docker compose down --volumes ||
    stop "Docker could not remove the old data. The reason is in the lines above."
  need_ports
  need_images
  read_copy
  build_o4
  start_everything
  echo
  echo "The data is back to its starting state."
  say_ready "$SECONDS"
}

status() {
  local running container
  need_docker
  need_git
  running="$(docker ps --filter "label=com.docker.compose.project=${project}" \
    --format '  {{ .Label "com.docker.compose.service" }}: {{ .Status }}')"
  if [ -z "$running" ]; then
    echo "Nothing is running. Start it with: scripts/local.sh up"
    return 0
  fi
  echo "Running:"
  echo "$running"
  container="$(docker compose ps -q o4 2>/dev/null)"
  if [ -z "$container" ]; then
    echo
    echo "O4 is not running. Start it with: scripts/local.sh up"
    return 0
  fi
  read_copy
  echo
  echo "The running O4 (${o4_url}) was built from:"
  echo "  Branch: $(label_of "$container" o4.branch)"
  echo "  Commit: $(label_of "$container" o4.commit)"
  case "$(label_of "$container" o4.uncommitted)" in
    yes) echo "  Uncommitted changes: yes. It includes changes that were not committed." ;;
    no) echo "  Built from that commit exactly." ;;
    *) echo "  Whether it matched that commit exactly is not known." ;;
  esac
  echo
  if [ "$(label_of "$container" o4.fingerprint)" = "$tree" ] &&
    [ "$(label_of "$container" o4.commit)" = "$commit" ] &&
    [ "$(label_of "$container" o4.branch)" = "$branch" ]; then
    echo "Your copy of the repo is the same as that. \`scripts/local.sh up\` would build nothing."
  else
    echo "Your copy of the repo has changed since (now: branch ${branch}, commit ${commit})."
    echo "\`scripts/local.sh up\` would build a new O4."
  fi
}

case "${1:-}" in
  up) up ;;
  down) down ;;
  reset) reset ;;
  status) status ;;
  *)
    usage >&2
    exit 2
    ;;
esac
