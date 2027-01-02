<script setup lang="ts">
import { ZIRANMA_KEY_BY_CHAR, ZIRANMA_QWERTY_ROWS } from '@/engine/ziranma'

const props = withDefaults(defineProps<{
  highlightKeys?: readonly string[]
  wrongKey?: string | null
  selectedKey?: string | null
  interactive?: boolean
  compact?: boolean
  showLegend?: boolean
}>(), {
  highlightKeys: () => [],
  wrongKey: null,
  selectedKey: null,
  interactive: false,
  compact: false,
  showLegend: false,
})

const emit = defineEmits<{
  selectKey: [key: string]
}>()

const highlightedSet = computed(() => new Set(props.highlightKeys.map(k => k.toLowerCase())))

const rowOffsets = [
  '',
  'pl-3 sm:pl-5',
  'pl-7 sm:pl-11',
] as const

function getKeyClass(key: string): string {
  const k = key.toLowerCase()
  const info = ZIRANMA_KEY_BY_CHAR.get(k)
  const isHighlighted = highlightedSet.value.has(k)
  const isWrong = props.wrongKey?.toLowerCase() === k
  const isSelected = props.selectedKey?.toLowerCase() === k

  if (isWrong)
    return 'border-rose-500 bg-rose-500/20 text-rose-700 ring-2 ring-rose-500/40 dark:text-rose-200'
  if (isHighlighted) {
    return info?.hand === 'left'
      ? 'border-orange-500 bg-orange-500 text-white shadow-sm ring-2 ring-orange-500/35'
      : 'border-sky-500 bg-sky-500 text-white shadow-sm ring-2 ring-sky-500/35'
  }
  if (isSelected)
    return 'border-primary bg-primary/14 ring-2 ring-primary/30 text-foreground'
  if (info?.hand === 'left')
    return 'border-orange-500/20 bg-orange-500/[0.03] text-foreground hover:border-orange-500/50'
  return 'border-sky-500/20 bg-sky-500/[0.03] text-foreground hover:border-sky-500/50'
}

function isKeyHighlighted(key: string): boolean {
  return highlightedSet.value.has(key.toLowerCase())
}

function onPressKey(key: string): void {
  if (!props.interactive)
    return
  emit('selectKey', key)
}
</script>

<template>
  <div class="flex flex-col gap-2 w-full">
    <div class="no-scrollbar pb-1 overflow-x-auto">
      <div class="flex flex-col gap-1.5 min-w-[540px] sm:gap-2">
        <div
          v-for="(row, rowIdx) in ZIRANMA_QWERTY_ROWS"
          :key="rowIdx"
          class="flex gap-1.5 justify-center sm:gap-2"
          :class="rowOffsets[rowIdx]"
        >
          <button
            v-for="key in row"
            :key="key"
            type="button"
            :disabled="!interactive"
            class="px-1 border rounded-xl flex flex-col transition-all items-center justify-between relative"
            :class="[
              compact ? 'h-12 w-12 py-1 sm:h-14 sm:w-14 sm:py-1.5' : 'h-14 w-[52px] py-1.5 sm:h-16 sm:w-16',
              interactive ? 'cursor-pointer active:translate-y-px' : 'cursor-default',
              getKeyClass(key),
            ]"
            @click="onPressKey(key)"
          >
            <div class="px-0.5 flex w-full items-center justify-between">
              <span
                class="text-xs leading-none font-mono font-semibold uppercase sm:text-sm"
                :class="isKeyHighlighted(key) ? 'text-white' : 'text-foreground'"
              >
                {{ key }}
              </span>
              <span
                v-if="ZIRANMA_KEY_BY_CHAR.get(key)?.isSpecialInitial"
                class="text-[10px] leading-none font-mono font-semibold px-1 py-0.5 rounded"
                :class="isKeyHighlighted(key)
                  ? 'bg-white/25 text-white'
                  : 'bg-primary/14 text-primary'"
              >
                {{ ZIRANMA_KEY_BY_CHAR.get(key)?.initial }}
              </span>
            </div>

            <div class="leading-tight text-center flex flex-col w-full items-center">
              <span
                v-for="finalText in (ZIRANMA_KEY_BY_CHAR.get(key)?.finals ?? [])"
                :key="finalText"
                class="text-[10px] font-mono sm:text-[11px]"
                :class="isKeyHighlighted(key) ? 'text-white/95 font-medium' : 'text-muted-foreground'"
              >
                {{ finalText === 've' ? 'üe' : (finalText === 'vn' ? 'ün' : (finalText === 'v' ? 'ü' : finalText)) }}
              </span>
            </div>

            <span
              v-if="key === 'f' || key === 'j'"
              class="rounded-full h-[2.5px] w-4 bottom-1 absolute"
              :class="isKeyHighlighted(key)
                ? 'bg-white/90'
                : (key === 'f' ? 'bg-orange-500/70' : 'bg-sky-500/70')"
            />
          </button>
        </div>
      </div>
    </div>

    <div v-if="showLegend" class="text-[11px] text-muted-foreground flex flex-wrap gap-x-4 gap-y-1.5 items-center justify-center">
      <span class="flex gap-1.5 items-center">
        <span class="border border-orange-500/50 rounded bg-orange-500/15 size-2.5" />
        左手区（F 定位）
      </span>
      <span class="flex gap-1.5 items-center">
        <span class="border border-sky-500/50 rounded bg-sky-500/15 size-2.5" />
        右手区（J 定位）
      </span>
      <span class="flex gap-1.5 items-center">
        <span class="text-[10px] text-primary font-mono font-semibold px-1 py-0.5 rounded bg-primary/14">ch / sh / zh</span>
        3 个特殊开头（i / u / v）
      </span>
    </div>
  </div>
</template>
