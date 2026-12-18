// The lint setting of a module (specs/o4-modules.md, scenario 11): the contract's rules, run in
// a module's own folder with no site and no build. It refuses what the build refuses, because it
// calls the build's own functions (src/o4-modules.ts) on each file. Run it from the module's
// folder: `npx eslint --config <this repo>/packages/assemble/o4-module-lint.config.mjs .`, or
// `npm run lint:module -- <folder>` from this repo.
import path from 'node:path';
import { defineConfig } from 'eslint/config';
import tseslint from 'typescript-eslint';
import { fileProblems, isRuleFile } from './src/o4-modules.ts';

const plugin = {
  rules: {
    contract: {
      meta: { type: 'problem', schema: [], messages: { refused: '{{ what }}' } },
      create(context) {
        const place = path.relative(context.cwd, context.filename).split(path.sep).join('/');
        return {
          Program() {
            if (place.startsWith('..') || !isRuleFile(place)) return;
            for (const what of fileProblems({ path: place, source: context.sourceCode.text })) {
              context.report({ loc: { line: 1, column: 0 }, messageId: 'refused', data: { what } });
            }
          },
        };
      },
    },
  },
};

export default defineConfig(
  { ignores: ['**/node_modules/**', '**/dist/**', '**/.*/**', '**/*.{test,spec,scenario}.*'] },
  {
    files: ['**/*.{js,jsx,mjs,cjs,ts,tsx,mts,cts}'],
    languageOptions: { parser: tseslint.parser, parserOptions: { ecmaFeatures: { jsx: true } } },
    plugins: { 'o4-module': plugin },
    rules: { 'o4-module/contract': 'error' },
  },
);
