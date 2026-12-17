# O4

An experiment: a new standalone frontend for OpenMRS, built so that a change can go from idea to deployed without a human test pass.

Early and unfinished. **Not affiliated with or endorsed by OpenMRS.** Not for use with real patients: everything here runs on synthetic data only.

This repository is a snapshot of the code needed to build O4 and run it on your own computer. It is published from a private working repository from time to time; each commit here is one snapshot. The project's tests, specifications and working notes are not part of it.

## What O4 is today

O4 takes the modules of OpenMRS 3 (O3), unchanged, and compiles them with O4's own code into one application per site, before anything is deployed. Nothing is loaded or joined in the browser at runtime. The aim is that a site's whole app, built and checked as one thing, can go from a change to deployed without a person testing it by hand.

As of 17 Dec 2026:

- **single-spa is out of the built app.** O3 uses the single-spa library to decide which module's pages are on screen and to start and stop them. In O4 that job is done by O4's own page switch, inside one React app with O4's own shell. No single-spa code is in a site's build. O3's modules still ask for single-spa by name in a few places; two small O4 files (about 70 lines) answer those calls.
- **O4 owns the address bar.** O4's router decides what is shown at every address, for O3's pages and O4's own screens alike, and shows "There is no page at this address" where nothing belongs.
- **The rest of O3's framework is kept as it is.** Settings, backend calls, the logged-in user, translations, dates and the shared look are O3's framework code, compiled in unchanged. Where it leaned on single-spa, O4 stands in at two points only: one file (the one that draws extensions in their slots) is left out and replaced by O4's version, and four functions modules use to hand over their pages are answered by O4. The replaced file is pinned by a fingerprint and the whole arrangement by the framework's version, so the build stops if O3 publishes something different (`packages/seam/seam.json`).
- **O3's modules and framework are never edited.** They are used exactly as O3 publishes them (framework version 11).
- **It runs the reference application:** 46 of O3's 48 reference modules on one site, against OpenMRS's own published backend, with synthetic data only.
- **How it is checked** (in the working repository; the checks are not in this snapshot): fast checks and a smoke test on every change, browser checks of the page switch, and O3's own 122 browser tests run against O4 (121 pass; the one that fails also fails on standard O3). Checks run against a local Docker backend, never a public server.
- **Not yet:** forms, deployment to a real site, support for modules written for older framework versions, and backend changes.

## What is here

| Folder or file                                | What it is                                                                                                                         |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `packages/assemble`                           | The build tool: compiles a site's O3 modules and O4's code into one application.                                                   |
| `packages/shell`, `packages/seam`             | O4's own shell, page switch and router, and the point where O3's framework meets them.                                             |
| `packages/core`, `clinical`, `forms`, ...     | Other O4 packages, some early.                                                                                                     |
| `sites/reference-48`                          | The site you see: the 48 modules of O3's reference application, at exact versions (46 built, 2 left out, named in `modules.json`). |
| `Dockerfile`, `docker-compose.yml`, `deploy/` | Build the site and serve it, beside a standard O3 and the backend.                                                                 |
| `openmrs/`                                    | The OpenMRS backend and database, as two pre-filled images with synthetic data.                                                    |
| `scripts/local.sh`                            | Starts it all on your own computer.                                                                                                |
| `harness/add-forms.sh`, `harness/data/`       | Adds one synthetic form the backend images do not hold; `local.sh` runs it.                                                        |

Some comments in the code name specification files that are not in this snapshot.

## See it on your own computer

You need Docker Desktop (running) and git. No registry login is needed: the backend images are public. Node is not needed to build or serve it: the site is built inside Docker. The first `up` downloads about 1 GB (the backend) and builds the site, so it takes longer than later ones.

```bash
git clone https://github.com/jonathandick/o4-openmrs.git
cd o4-openmrs
scripts/local.sh up
```

When it has finished:

- O4, the full site of the reference application's modules: http://localhost:8040/openmrs/spa
- Standard O3 3.8.0, on the same data, for comparison: http://localhost:8030/openmrs/spa
- Which O4 build is running: http://localhost:8040/o4-version
- Log in as `admin` / `Admin123`. The data is synthetic.

| Command                   | What it does                                                           |
| ------------------------- | ---------------------------------------------------------------------- |
| `scripts/local.sh up`     | Builds O4 from your copy of the repo, starts everything, waits for it. |
| `scripts/local.sh down`   | Stops everything. The data is kept.                                    |
| `scripts/local.sh reset`  | Returns the data to its starting state.                                |
| `scripts/local.sh status` | Says what is running and which commit O4 was built from.               |

The addresses answer on your computer only, not on the network. One synthetic form is added to the backend after it starts; that step needs `node` and `curl` on your computer, and without them O4 still starts but says the form is missing.

To build the site without Docker (Node 22 or later):

```bash
npm ci
npm run site-full:install
npm run site-full:build      # the site is written to sites/reference-48/dist
```

## Licence

Mozilla Public License 2.0 with the OpenMRS Healthcare Disclaimer, as OpenMRS itself uses (`LICENSE`). The O3 modules and framework that the build downloads are OpenMRS's own, under their own licences.
