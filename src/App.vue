<script setup lang="ts">
import DefaultLayout from '@/layouts/DefaultLayout.vue'
import { ensureFontLoaded } from '@/lib/fonts'

useTheme()
const settings = useSettingsStore()

watchImmediate(() => settings.state.fontFamily, (font) => {
  if (typeof document !== 'undefined')
    document.documentElement.dataset.fontFamily = font
  void ensureFontLoaded(font)
})
</script>

<template>
  <DefaultLayout>
    <RouterView />
  </DefaultLayout>
</template>
