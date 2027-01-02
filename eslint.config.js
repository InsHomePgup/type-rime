import antfu from '@antfu/eslint-config'

export default antfu({
  vue: true,
  typescript: true,
  unocss: true,
  formatters: true,
  ignores: [
    'CHANGELOG.md',
    'public/data/**',
    'playwright-report/**',
    'test-results/**',
    'src/typed-router.d.ts',
    'src/auto-imports.d.ts',
    'src/components.d.ts',
  ],
})
