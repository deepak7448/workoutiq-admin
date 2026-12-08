import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';

/* Enforces what it can of admin/CLAUDE.md "Engineering standards". */
const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrors: 'none' }],
      '@typescript-eslint/consistent-type-imports': ['error', { fixStyle: 'inline-type-imports' }],
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'error',
      // no HTML injection with dynamic data; no console logging (it may carry personal data)
      'react/no-danger': 'error',
      'no-console': 'error',
      'no-eval': 'error',
      'no-implied-eval': 'error',
      // links leave the app only with rel="noopener noreferrer"
      'react/jsx-no-target-blank': 'error',
      'import/first': 'error',
      'import/no-duplicates': 'error',
      'import/order': ['warn', { groups: ['builtin', 'external', 'internal', 'parent', 'sibling', 'index'], pathGroups: [{ pattern: '@/**', group: 'internal' }], 'newlines-between': 'never' }],
      'import/no-cycle': ['error', { maxDepth: 3 }],
      'max-lines': ['warn', { max: 400, skipBlankLines: true, skipComments: true }],
      eqeqeq: ['error', 'always', { null: 'ignore' }],
    },
  },
  {
    // keep the content data (~400 kB) out of the shell bundle: shell/shared code imports the light data modules
    files: ['src/app/**', 'src/shared/{ui,layout,store,hooks,copy,lib}/**', 'src/features/**'],
    // Lazy-only chunks (next/dynamic, demo build): Review tools and the demo staff accounts it shares with sign-in.
    ignores: ['src/shared/lib/api/mock/**', 'src/shared/layout/DevToolbar.tsx', 'src/shared/layout/DemoAccounts.tsx'],
    rules: {
      'no-restricted-imports': ['error', { paths: [
        { name: '@/shared/data', message: 'Import @/shared/data/copy or @/shared/data/admin; content data loads with the mock API.' },
        { name: '@/shared/data/content', message: 'Content data is large: load it through the API (or inside a lazy chunk).' },
      ] }],
    },
  },
  {
    files: ['tests/**', 'tools/**'],
    rules: { 'max-lines': 'off', 'no-console': 'off' },
  },
  globalIgnores([
    '.next/**',
    'out/**',
    'build/**',
    'next-env.d.ts',
    // Generated from canonical sources by tools/sync.mjs / tools/gen_icons.py: never hand-edited.
    'src/shared/anatomy/anatomy3d.js',
    'src/shared/ui/icons.generated.ts',
    'src/shared/ui/brand.generated.ts',
  ]),
]);

export default eslintConfig;
