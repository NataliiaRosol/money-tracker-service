import js from '@eslint/js';
import { defineConfig } from 'eslint/config';
import tseslint from 'typescript-eslint';
import globals from 'globals';
import prettierRecommended from 'eslint-plugin-prettier/recommended';

export default defineConfig(
  { ignores: ['dist', 'node_modules', 'src/generated'] },
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    files: ['**/*.ts'],
    languageOptions: {
      globals: globals.node,
    },
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'warn',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', ignoreRestSiblings: true },
      ],
      '@typescript-eslint/consistent-type-imports': 'error',
      'no-console': 'error', // use logger from src/lib/logger.ts
    },
  },
  {
    // env: the logger itself depends on env, so env validation can only use console.
    // seed: a CLI script, plain console output is what's wanted there
    files: ['src/config/env.ts', 'prisma/seed.ts'],
    rules: { 'no-console': 'off' },
  },
  prettierRecommended,
);
