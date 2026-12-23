import electron from 'eslint-plugin-electron';
import jestPlugin from 'eslint-plugin-jest';
import jestDom from 'eslint-plugin-jest-dom';
import security from 'eslint-plugin-security';
import testingLibrary from 'eslint-plugin-testing-library';
import globals from 'globals';

import { createCherryPlayEslintConfig, softenPreset } from '@cherryplay/eslint-config';

const testingLibraryReact = testingLibrary.configs['flat/react'];
const jestDomRecommended = jestDom.configs['flat/recommended'];
const jestRecommended = jestPlugin.configs['flat/recommended'];

const listImportOrder = {
  groups: ['builtin', 'external', 'internal', 'parent', 'sibling', 'index'],
  'newlines-between': 'always',
  alphabetize: {
    order: 'asc',
    caseInsensitive: true,
  },
  pathGroups: [
    { pattern: '@/*', group: 'external' },
    { pattern: '@app', group: 'external' },
    { pattern: '@app/**', group: 'external' },
    { pattern: '@core/**', group: 'external' },
    { pattern: '@shared/**', group: 'external' },
    { pattern: '@workspaces/**', group: 'external' },
    { pattern: '@cherryplay/components', group: 'external' },
    { pattern: '@cherryplay/components/**', group: 'external' },
    { pattern: 'react', group: 'external' },
    { pattern: 'react/*', group: 'external' },
  ],
  pathGroupsExcludedImportTypes: ['builtin'],
};

const listOverlays = [
  {
    files: ['src/**/*.{ts,tsx}', 'tests/**/*.{ts,tsx}'],
    rules: {
      'import/order': ['warn', listImportOrder],
    },
  },
  {
    files: ['**/*.{test,spec}.{ts,tsx}', '**/tests/**/*.{ts,tsx}'],
    plugins: {
      ...testingLibraryReact.plugins,
      ...jestDomRecommended.plugins,
      ...jestRecommended.plugins,
    },
    languageOptions: {
      globals: {
        ...globals.jest,
      },
    },
    rules: {
      ...softenPreset(testingLibraryReact.rules),
      ...softenPreset(jestDomRecommended.rules),
      ...softenPreset(jestRecommended.rules),
    },
  },
  {
    files: ['**/*.{ts,tsx,js,mjs,cjs}'],
    plugins: { security },
    rules: {
      ...softenPreset(security.configs.recommended?.rules ?? {}),
      'security/detect-object-injection': 'off',
    },
  },
  {
    files: ['electron/**/*.{ts,tsx,mjs,js}'],
    plugins: { electron },
    languageOptions: {
      globals: {
        ...globals.node,
      },
    },
    rules: {
      'electron/no-deprecated-apis': 'error',
      'electron/no-deprecated-arguments': 'error',
      'electron/no-deprecated-props': 'error',
      'electron/default-value-changed': 'warn',
      'import/no-extraneous-dependencies': 'off',
      'security/detect-non-literal-fs-filename': 'off',
    },
  },
];

export default createCherryPlayEslintConfig({
  tsconfigRootDir: import.meta.dirname,
  features: {
    jsxA11y: true,
    includeNodeGlobals: true,
  },
  extraIgnores: ['husky/**', 'plugins/example-plugin/**'],
  extraConfigs: listOverlays,
});
