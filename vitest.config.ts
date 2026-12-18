import { defineConfig } from 'vitest/config';

// The four moment marks (specs/pipeline.md). Every project that collects files under e2e/
// defines them, so that a test can carry one.
const tags = [
  { name: 'quick', description: 'moment 1: every change' },
  { name: 'piece', description: 'moment 2: the piece in hand' },
  { name: 'candidate', description: 'moment 3: candidate' },
  { name: 'release', description: 'moment 4: release' },
];

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'unit',
          tags,
          // e2e/backend/**/*.unit.ts: unit tests of the pure helpers behind the backend
          // checks (specs/prefilled-test-backend.md). No Docker, no network.
          // scripts/pipeline/**/*.test.ts: the pipeline's own unit tests (specs/pipeline.md).
          include: [
            'packages/*/src/**/*.test.ts',
            'e2e/backend/**/*.unit.ts',
            'scripts/pipeline/**/*.test.ts',
          ],
        },
      },
      {
        test: {
          name: 'e2e',
          tags,
          include: ['e2e/**/*.test.ts'],
          testTimeout: 60_000,
        },
      },
      // The checks of specs/prefilled-test-backend.md. Their files end in .check.ts, so the
      // two projects above and Playwright (.spec.ts, .scenario.ts) leave them alone. Each is
      // run only by its own command.
      {
        // npm run check:pins (scenarios 6 and 7). No Docker, no network.
        test: {
          name: 'pins',
          tags,
          include: ['e2e/backend/pins.check.ts'],
        },
      },
      {
        // npm run check:backend (scenarios 1 to 5), through harness/check-backend.sh.
        // Every step has its own time limit; this one is only a last resort.
        test: {
          name: 'backend',
          tags,
          include: ['e2e/backend/backend.check.ts'],
          testTimeout: 2 * 60 * 60_000,
          hookTimeout: 10 * 60_000,
        },
      },
      {
        // npm run check:pipeline: the checks of specs/pipeline.md on made-up inputs
        // (e2e/pipeline/CONTRACT.md). No Docker, no network. Every test carries one moment mark.
        test: {
          name: 'pipeline',
          include: ['e2e/pipeline/rules/**/*.rules.ts'],
          tags,
        },
      },
      {
        // npm run check:published (scenario 11). Needs the docker CLI and the registry.
        test: {
          name: 'published',
          tags,
          include: ['e2e/backend/published.check.ts'],
          testTimeout: 5 * 60_000,
        },
      },
    ],
  },
});
