<script setup lang="ts">
import type { LoadedCoreData } from '@/engine/dictionary'
import { Loader2 } from '@lucide/vue'
import { Card, CardContent } from '@/components/ui/card'
import { loadCoreDictionary } from '@/engine/dictionary'

const data = shallowRef<LoadedCoreData | null>(null)
const loadError = ref<string | null>(null)

onMounted(async () => {
  try {
    data.value = await loadCoreDictionary()
  }
  catch (err) {
    loadError.value = err instanceof Error
      ? err.message
      : '加载词库失败'
  }
})
</script>

<template>
  <div class="flex flex-col gap-4">
    <Card v-if="loadError" class="border-destructive/50">
      <CardContent class="text-sm text-destructive py-8 text-center">
        无法加载本地静态词库：{{ loadError }}
      </CardContent>
    </Card>

    <div
      v-else-if="!data"
      class="text-sm text-muted-foreground py-24 flex flex-col gap-3 items-center justify-center"
    >
      <Loader2 class="text-primary size-6 animate-spin" />
      <span>正在载入 Rime 静态词库（约 220KB gzip）…</span>
    </div>

    <TypingStage
      v-else
      :index="data.index"
      :articles="data.articles"
    />
  </div>
</template>
