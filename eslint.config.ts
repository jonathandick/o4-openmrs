import js from '@eslint/js';
import { defineConfig } from 'eslint/config';
import prettier from 'eslint-config-prettier';
import tseslint from 'typescript-eslint';

/** The folders of O4 packages (specs/o4-routes.md). Ticket 2 brings packages/login. */
const o4PackageFiles = ['harness/fixtures/o4-probe/**', 'packages/login/**'];
const routerNames = [
  'BrowserRouter',
  'HashRouter',
  'MemoryRouter',
  'RouterProvider',
  'createBrowserRouter',
];

export default defineConfig(
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      'coverage/**',
      'test-results/**',
      'check-module-work/**',
    ],
  },
  js.configs.recommended,
  tseslint.configs.strictTypeChecked,
  {
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      // AGENTS.md: no executed strings.
      'no-eval': 'error',
      'no-implied-eval': 'off',
      '@typescript-eslint/no-implied-eval': 'error',
      'no-new-func': 'error',
    },
  },
  {
    // AGENTS.md: UI code never calls the OpenMRS API directly. Only the data layer may.
    files: ['packages/core/src/**/*.{ts,tsx}'],
    ignores: ['packages/core/src/data/**'],
    rules: {
      'no-restricted-globals': [
        'error',
        { name: 'fetch', message: 'Call the backend through packages/core/src/data only.' },
        {
          name: 'XMLHttpRequest',
          message: 'Call the backend through packages/core/src/data only.',
        },
        { name: 'WebSocket', message: 'Call the backend through packages/core/src/data only.' },
      ],
      'no-restricted-properties': [
        'error',
        { object: 'window', property: 'fetch', message: 'Use packages/core/src/data.' },
        { object: 'globalThis', property: 'fetch', message: 'Use packages/core/src/data.' },
      ],
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/data/http', '**/data/http.js'],
              message: 'Use the typed functions exported from data/index.',
            },
          ],
        },
      ],
    },
  },
  {
    // specs/o4-routes.md, "A lint rule for O4 packages" (with decision 6, way C). Page handling
    // is the one owner of the address: an O4 package imports no single-spa, draws no router of
    // its own, never calls the browser's history writers itself, and has no start function.
    files: o4PackageFiles,
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'single-spa',
              message: 'An O4 package does not import single-spa; the shell owns the address.',
            },
            ...['react-router', 'react-router-dom'].map((name) => ({
              name,
              importNames: routerNames,
              message: 'An O4 package does not draw a router of its own; the shell draws it.',
            })),
          ],
        },
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector: "MemberExpression[property.name='pushState']",
          message:
            'An O4 package does not call history.pushState; move through react-router (pushState is forbidden, bare or through window).',
        },
        {
          selector: "MemberExpression[property.name='replaceState']",
          message:
            'An O4 package does not call history.replaceState; move through react-router (replaceState is forbidden, bare or through window).',
        },
        {
          selector:
            "ExportNamedDeclaration > FunctionDeclaration[id.name='startupApp'], ExportNamedDeclaration > VariableDeclaration > VariableDeclarator[id.name='startupApp'], ExportSpecifier[exported.name='startupApp']",
          message:
            'An O4 package does not export startupApp; its set-up runs when its start file is first loaded.',
        },
      ],
    },
  },
  {
    files: ['**/*.js', '**/*.mjs', '**/*.cjs'],
    ...tseslint.configs.disableTypeChecked,
  },
  prettier,
);
