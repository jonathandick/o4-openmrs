# O4 for looking at on your own computer (specs/local-view.md). Started by scripts/local.sh.
#
# Stage 1 builds the full site in sites/reference-48 (the 48 modules of the reference
# application) with the same two commands the checks use, `npm run site-full:install` and
# `npm run site-full:build`, so what is served is the build the checks
# test. Stage 2 is a web server that holds the built site and nothing else.
FROM node:22.23.5-alpine3.24@sha256:1314fb30ec37592d5845e5a160d522c0e680972aa534549940b8d73bde88481a AS build
# Carbon depends on IBM's install-time telemetry package; switch it off.
ENV IBM_TELEMETRY_DISABLED=true
WORKDIR /src

# The two installs come first and copy only the files that say what to install, so Docker
# reuses them until one of those files changes. `extra_ca` is optional: a network that
# inspects HTTPS (some company networks, cloud sessions) can hand in its certificate from
# outside with `--secret id=extra_ca,src=<file>`. Nothing about such a network is kept here.

# 1. The build tool (packages/assemble) and what it needs.
COPY package.json package-lock.json ./
COPY packages/assemble/package.json packages/assemble/
COPY packages/clinical/package.json packages/clinical/
COPY packages/core/package.json packages/core/
COPY packages/forms/package.json packages/forms/
COPY packages/site-demo/package.json packages/site-demo/
RUN --mount=type=secret,id=extra_ca \
    if [ -s /run/secrets/extra_ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/extra_ca; fi; \
    npm ci --no-audit --no-fund

# 2. The site's own packages: O3's app shell, framework and modules, at exact versions.
COPY sites/reference-48/package.json sites/reference-48/package-lock.json sites/reference-48/
RUN --mount=type=secret,id=extra_ca \
    if [ -s /run/secrets/extra_ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/extra_ca; fi; \
    npm run site-full:install

# 3. The site, from the files in this copy of the repo. The time is written down here, so
#    it is the time the site was really compiled, not the time a saved result was reused.
COPY . .
RUN npm run site-full:build && date -u '+%Y-%m-%d %H:%M:%S UTC' > /built-at

FROM nginx:1.30.8-alpine3.24@sha256:8eb04fe3b385090e9aa02961f77398ad09b6bf33ab07f6669a5bb7acce22c0d3
COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /src/sites/reference-48/dist /usr/share/nginx/html/openmrs/spa
COPY --from=build /built-at /built-at

# Which copy of the repo this was built from. scripts/local.sh fills these in. They come
# last so that changing them never causes the site to be compiled again.
ARG O4_BRANCH=unknown
ARG O4_COMMIT=unknown
ARG O4_UNCOMMITTED=unknown
ARG O4_FINGERPRINT=unknown
LABEL o4.branch=$O4_BRANCH o4.commit=$O4_COMMIT o4.uncommitted=$O4_UNCOMMITTED o4.fingerprint=$O4_FINGERPRINT
RUN built="$(cat /built-at)" && { \
      echo "O4 local view (sites/reference-48)"; \
      echo "Branch: $O4_BRANCH"; \
      echo "Commit: $O4_COMMIT"; \
      echo "Built: $built"; \
      case "$O4_UNCOMMITTED" in \
        yes) echo "Uncommitted changes: yes. This build includes changes that were not committed." ;; \
        no) echo "Built from that commit exactly." ;; \
        *) echo "Whether the copy matched that commit exactly is not known (built without scripts/local.sh)." ;; \
      esac; \
    } > /usr/share/nginx/html/o4-version
