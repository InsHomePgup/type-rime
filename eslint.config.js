import antfu from '@antfu/eslint-config'

export default antfu({
  vue: true,
  typescript: true,
  unocss: true,
  formatters: true,
  ignores: [
    'public/data/**',
    'src/typed-router.d.ts',
    'src/auto-imports.d.ts',
    'src/components.d.ts',
  ],
})
