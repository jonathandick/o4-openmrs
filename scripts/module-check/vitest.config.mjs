// How a module's own tests are run by `npm run check:module` (specs/o4-modules.md, "How a module's
// own tests and browser scenarios are written and run"). A module's tests are files named
// `*.test.*` or `*.spec.*` anywhere in its folder (not in node_modules). They are run by this
// repo's Vitest, on a copy of the module's folder, with no site and no backend. A test file
// imports `describe`, `it` and `expect` from 'vitest' and the module's own files by relative path.
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['**/*.{test,spec}.{js,jsx,mjs,cjs,ts,tsx,mts,cts}'],
    exclude: ['**/node_modules/**'],
    environment: 'node',
    passWithNoTests: false,
  },
});
