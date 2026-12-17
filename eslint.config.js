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
  {
    // a response body goes through sendOk/sendPage: they check it against its docs schema
    // and strip what the docs don't list. res.status(204).send() has no body, so it stays allowed
    files: ['src/modules/**/*.controller.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: "CallExpression[callee.property.name='json']",
          message: 'Use sendOk/sendPage from src/lib/respond.ts with the schema from *.docs.ts',
        },
        {
          selector: "CallExpression[callee.property.name='send'][arguments.length>0]",
          message: 'Use sendOk/sendPage from src/lib/respond.ts with the schema from *.docs.ts',
        },
      ],
    },
  },
  prettierRecommended,
);
