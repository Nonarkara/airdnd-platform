import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores([".non-slop/", 'dist', 'dist-otop', '.wrangler', 'otop-app']),
  {
    files: ['scripts/google_apps_script.js'],
    languageOptions: {
      globals: {
        ...globals.node,
        UrlFetchApp: 'readonly',
        SpreadsheetApp: 'readonly',
        ScriptApp: 'readonly',
        PropertiesService: 'readonly',
      },
    },
  },
  {
    files: ['**/*.{js,jsx}'],
    extends: [
      js.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      ecmaVersion: 2020,
      globals: {
        ...globals.browser,
        ...globals.node
      },
      parserOptions: {
        ecmaVersion: 'latest',
        ecmaFeatures: { jsx: true },
        sourceType: 'module',
      },
    },
    rules: {
      'no-unused-vars': 'off',
    },
  },
  {
    // Vendored layout instrument: kept as upstream wrote it.
    files: ['scripts/spatial/**'],
    rules: { 'no-useless-assignment': 'off' },
  },
])
