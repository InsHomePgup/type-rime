<script setup lang="ts">
import DefaultLayout from '@/layouts/DefaultLayout.vue'
import { applyFontFamily, ensureFontLoaded } from '@/lib/fonts'

useTheme()
const settings = useSettingsStore()

watchImmediate(() => settings.state.fontFamily, (font) => {
  applyFontFamily(font)
  void ensureFontLoaded(font)
})
</script>

<template>
  <DefaultLayout>
    <RouterView />
  </DefaultLayout>
</template>
