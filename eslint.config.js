import comments from '@eslint-community/eslint-plugin-eslint-comments';
import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import ts from 'typescript-eslint';
import { cssModuleRules } from './lint/css-values.js';

// The rules Squilp's repo uses, for the code built on Squilp. The web app's CSS
// Modules are checked too, but not its code yet.
export default defineConfig([
  globalIgnores(['packages/app/**/*.{js,mjs,ts,tsx}', '**/.next/', 'scripts/', '.agents/', '**/dist/', '**/.expo/', '**/storybook-static/', '**/expo-env.d.ts', '**/.rnstorybook/storybook.requires.ts']),
  { files: ['**/*.{js,mjs,ts,tsx}'], extends: [js.configs.recommended, ts.configs.recommended] },
  {
    plugins: { '@eslint-community/eslint-comments': comments },
    rules: { '@eslint-community/eslint-comments/require-description': 'error' },
  },
  { files: ['**/*.tsx'], languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } } },
  { files: ['**/*.js'], languageOptions: { globals: { URL: 'readonly' } } },
  {
    // Metro loads its config as CommonJS.
    files: ['**/metro.config.js'],
    languageOptions: { sourceType: 'commonjs', globals: { require: 'readonly', module: 'writable', __dirname: 'readonly', process: 'readonly' } },
    rules: { '@typescript-eslint/no-require-imports': 'off' },
  },
  cssModuleRules,
]);
