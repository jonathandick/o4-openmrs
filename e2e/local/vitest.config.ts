// Unit tests of the checks' own logic (support/*.unit.ts): reading Docker's port lists, the
// script's messages, the o4-version answer, the process list. No Docker, no network.
// `npm run check:local` runs them first; alone: npx vitest run --config e2e/local/vitest.config.ts
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    root: import.meta.dirname,
    include: ['support/**/*.unit.ts'],
    // The four moment marks (specs/pipeline.md).
    tags: [
      { name: 'quick', description: 'moment 1: every change' },
      { name: 'piece', description: 'moment 2: the piece in hand' },
      { name: 'candidate', description: 'moment 3: candidate' },
      { name: 'release', description: 'moment 4: release' },
    ],
  },
});
