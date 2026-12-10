import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import { simCorePurity } from './eslint.purity.js';
import { tokenLiterals } from './eslint.tokens.js';

export default tseslint.config(
  {
    ignores: [
      'dist',
      'dist-server',
      'coverage',
      'test-results',
      'playwright-report',
      'node_modules',
      'eslint.config.js',
      'eslint.purity.js',
      'eslint.tokens.js',
      'tools/fixtures',
      'tools/*.mjs',
    ],
  },
  {
    files: ['**/*.{ts,tsx}'],
    extends: [js.configs.recommended, ...tseslint.configs.strictTypeChecked],
    languageOptions: {
      ecmaVersion: 2022,
      globals: { ...globals.browser },
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    plugins: { 'react-hooks': reactHooks },
    rules: {
      ...reactHooks.configs.recommended.rules,
      // "No any" is a done-when line of issue #1, so it is an error, never a warning.
      '@typescript-eslint/no-explicit-any': 'error',
    },
  },
  {
    files: [
      'service/**/*.ts',
      'scripts/**/*.ts',
      'tools/*.ts',
      'vite.config.ts',
      'playwright.config.ts',
    ],
    languageOptions: { globals: { ...globals.node } },
  },
  ...simCorePurity,
  ...tokenLiterals,
  prettier,
);
