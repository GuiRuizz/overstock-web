import js from '@eslint/js'
import reactHooks from 'eslint-plugin-react-hooks'
import { defineConfig, globalIgnores } from 'eslint/config'
import tseslint from 'typescript-eslint'

export default defineConfig(
  globalIgnores(['dist', 'dist-app-viewer', 'src/api/schema.d.ts']),
  js.configs.recommended,
  tseslint.configs.recommended,
  reactHooks.configs.flat.recommended,
  {
    files: ['src/**'],
    ignores: ['src/test/**', '**/*.test.*'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [{ regex: '^msw|/test/', message: 'The API mock is for tests only.' }] },
      ],
    },
  },
)
