# The pinned, pre-filled test backend

This is the reader's copy of the specification of O4's test backend: what the backend is, which images it is made from, how it is started and reset, and what its checks ask. It is written for someone who runs the checks or rebuilds the backend. The project owner approved its scenarios and its limits on 3 Dec 2026. How it was planned, and what was tried on the way, is not repeated here.

Synthetic data only, everywhere. The backend is OpenMRS's own reference backend, unchanged.

## Purpose

The test backend starts in about a minute instead of 11 to 20, and it is the same backend every time.

A backend that starts on an empty database creates its tables, loads its concepts and settings, and generates its demo patients. That first start is slow. And an image named only by a moving tag (`nightly`) can be another program tomorrow, so that a check that passed yesterday fails today with no change here.

## The idea

The slow first start was done once, its result was saved as images, and every later run starts from those images. The result is two things, which were saved together and only work together. This page calls them **the pair**:

- **The database**, after OpenMRS has filled it.
- **The backend's own data folder** (`/openmrs/data`). It holds the search index and the record of which settings have already been loaded. With a filled database but an empty folder, OpenMRS would redo part of the slow work.

OpenMRS does the same for its own `nightly-with-data` images.

## Pins

Checked on Docker Hub on 3 Dec 2026. The pair is built from these and nothing else.

| Image                                              | Version  | Digest (the image's exact fingerprint)                                    |
| -------------------------------------------------- | -------- | ------------------------------------------------------------------------- |
| `openmrs/openmrs-reference-application-3-backend`  | 3.8.0    | `sha256:a065687b9086c0249ca1eaca10c3a8c82b124acca7eebd61364b16b26a30dc76` |
| `mariadb`                                          | 10.11.20 | `sha256:aed943ea1f5904cc600bc1459fb25fe09b1a4cf76b6c1ef9a65af57a8b9f1738` |
| `openmrs/openmrs-reference-application-3-frontend` | 3.8.0    | `sha256:248bf9bb307b737f04bb78ee0ef5d0a51e5e3c621a3064c7a88ff8c37b898aeb` |
| `openmrs/openmrs-reference-application-3-gateway`  | 3.8.0    | `sha256:d3d74a4ac174c9c1af03126ab947dbeeb71773e68bb0140231b6e4a43952673d` |

3.8.0 was released on 20 Oct 2026 and ships O3 core 11.0.0, the version the reference sites are built against. The frontend and gateway are used by the root `docker-compose.yml`, to look at standard O3 beside O4 on your own computer; the module contract's checks also use the frontend.

A unit test (`e2e/backend/support/pins.unit.ts`) holds the pins in the checks to this table.

## Contract

**The manifest.** `harness/backend-images/manifest.json` is written by the build of the pair and committed. It records:

- the digest of the backend and MariaDB images the pair was built from;
- the digest of each image of the pair;
- the date it was built;
- counts taken at the end of the build: patients, users, concepts, locations, visits;
- one demo patient's name and identifier, as a sample. The demo patients are made up by OpenMRS's own generator.

**The manifest's shape.**

```json
{
  "builtOn": "2026-12-03",
  "builtFrom": {
    "backend": "openmrs/openmrs-reference-application-3-backend@sha256:...",
    "database": "mariadb@sha256:..."
  },
  "pair": {
    "backend": "the backend image, written exactly as the compose file names it",
    "database": "the database image, written exactly as the compose file names it"
  },
  "counts": { "patients": 0, "users": 0, "concepts": 0, "locations": 0, "visits": 0 },
  "samplePatient": { "name": "Given Family", "identifier": "100008E" }
}
```

**Commands**, all run from the repository's root:

| Command                                              | What it does                                                                                                                                                                                |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `docker compose -f openmrs/docker-compose.yml up -d` | Starts the pair.                                                                                                                                                                            |
| `scripts/openmrs-wait.sh [seconds]`                  | Waits until the backend answers a logged-in request, and prints how long it took.                                                                                                           |
| `harness/reset.sh`                                   | Returns the backend to its starting state, waits until it is ready, and prints how long it took. Works whether or not the backend was running. It also adds one synthetic form (see below). |
| `npm run check:pins`                                 | Scenarios 6 and 7. Needs no Docker.                                                                                                                                                         |
| `npm run check:backend`                              | Scenarios 1 to 5. Not in this repository yet: see `docs/foundation-move.md`, slice 3.                                                                                                       |
| `harness/backend-images/build.sh`                    | Builds a new pair from the pins, from an empty database, and writes a new manifest. It publishes nothing. Not in this repository yet: slice 3.                                              |

**Names.** In `openmrs/docker-compose.yml` the two services are `backend` and `db`. The database is called `openmrs`, with user `openmrs` and password `openmrs`. The backend answers at `http://localhost:8080/openmrs`, and the demo administrator is `admin` / `Admin123`. `OPENMRS_COMPOSE_FILE` names another compose file for the harness scripts to use, such as `openmrs/docker-compose.from-empty.yml`.

**What a reset adds.** The pair's data lacks one form that a module of the reference application asks for, so `harness/reset.sh` adds the synthetic form in `harness/data/forms/` over REST after the start. The images are not changed.

**How the counts are taken.** Directly from the database: rows of `patient` and `visit` with `voided = 0`, and rows of `users`, `concept` and `location` with `retired = 0`.

**The sample patient** is a demo patient who is not dead and not voided. `name` is the given name, a space, and the family name. `identifier` is that patient's OpenMRS ID.

**A pair that is not published yet.** The build can leave a new pair in the local Docker with its own manifest and compose file. `BACKEND_MANIFEST` names the manifest the checks compare against (default `harness/backend-images/manifest.json`).

**Publishing.** The images are public. A new pair is used here only by a change that alters the digests in the compose file and the manifest together.

## Rules

- **Synthetic data only.** The pair's contents come from the pinned images and from OpenMRS's own demo-data generator. No dump, export or file from anywhere else goes in.
- **Nothing from this repository goes into the images** except what the build needs to start OpenMRS.
- **The demo patients are random.** OpenMRS generates different ones on every build. No check may depend on a particular demo patient, apart from the sample the manifest records. Checks create their own test patients at run time.
- **The pair's contents are frozen on the day it is built.** Demo patients' "today" drifts into the past. A check that needs "today" creates its own data.

## Scenarios

Each runs against the Docker backend. "Ready" means `scripts/openmrs-wait.sh` succeeds.

1. **Fast start.** With the images already downloaded, nothing running and no containers or volumes left over, the backend is ready within **240 seconds** of `up`. The time is printed.
2. **The data is already there.** At the moment the backend is ready, with no further waiting, the counts of patients, users, concepts, locations and visits equal the manifest's. A REST patient search for the manifest's sample patient, by name and by identifier, each returns a patient with that OpenMRS ID.
3. **Reset.** Save a new synthetic patient. Run `harness/reset.sh`. The new patient is gone, the counts equal the manifest's again, and the reset took no more than **300 seconds**.
4. **Stopping is not a reset.** Save a new synthetic patient. Stop the backend with `docker compose down` and start it again. The patient is still there.
5. **Reset twice gives the same thing.** After two resets in a row, the counts and the sample patient are the same as after one.
6. **Everything is pinned.** Every image named in a compose file or a Dockerfile that git tracks carries a digest (`name@sha256:...` or `name:tag@sha256:...`), anything under `node_modules` left out. An image named by a tag alone fails the check, and the message names the file and the image.
7. **The pair matches the pins.** The digests in the compose files equal the manifest's. The backend and MariaDB digests the manifest says the pair was built from equal the pins above. A mismatch says which one. This catches a backend upgrade that forgot to rebuild the pair.
8. **The checks that existed before the pair still pass, unchanged.** Settled when the pair was first used, in Dec 2026.
9. **The pair can be rebuilt from the repository alone.** On a machine that has only the repository and the public pinned images, the build produces a pair that passes scenarios 1 to 5 with its own new manifest.
10. **A full check on a hosting service's machine is fast.** Within 8 minutes, on three runs in a row. The project's checks are not run there at present.
11. **Both kinds of processor, one set of data.** The pair is published for Intel-type (amd64) and Apple-type (arm64) processors under one digest each for the database and the backend. Both hold the same data, so one manifest describes both. `npm run check:published` asks the registry.

## Known trouble

Now and then a reset leaves the backend with a broken list of languages: a concept search answers with an error 500 that says `"locale" is null`, and checks that are not at fault go red. It was seen in about one reset in seven. The cause is not known. Reset again, and report both runs.
