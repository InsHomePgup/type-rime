<script setup lang="ts">
import type { SchemeId } from '@/engine/types'
import { TIGER_KEYMAP } from '@/engine/tiger'
import { ZIRANMA_KEYMAP } from '@/engine/ziranma'

const props = defineProps<{
  scheme: SchemeId
  highlightKey: string | null
  pressedKey: string | null
}>()

const ROWS = [
  [
    'q',
    'w',
    'e',
    'r',
    't',
    'y',
    'u',
    'i',
    'o',
    'p',
  ],
  [
    'a',
    's',
    'd',
    'f',
    'g',
    'h',
    'j',
    'k',
    'l',
    ';',
    '\'',
  ],
  ['z', 'x', 'c', 'v', 'b', 'n', 'm'],
] as const

const ziranmaMap = new Map(ZIRANMA_KEYMAP.map(item => [item.key, item]))
const tigerMap = new Map(TIGER_KEYMAP.map(item => [item.key, item]))

const normalizedHighlight = computed(() => props.highlightKey?.toLowerCase() ?? null)
const normalizedPressed = computed(() => props.pressedKey?.toLowerCase() ?? null)

function isHighlighted(key: string): boolean {
  return normalizedHighlight.value === key.toLowerCase()
}

function isPressed(key: string): boolean {
  return normalizedPressed.value === key.toLowerCase()
}

function getKeyClass(key: string): string {
  const base = 'relative flex flex-col justify-between rounded-lg border px-1.5 py-1 transition-all duration-75 select-none'
  if (key === 'Backspace' && isHighlighted('Backspace')) {
    return `${base} border-destructive bg-destructive/15 text-destructive ring-2 ring-destructive/40`
  }
  if (isHighlighted(key)) {
    return `${base} border-primary bg-primary/12 text-primary ring-2 ring-primary/40 shadow-sm`
  }
  if (isPressed(key)) {
    return `${base} border-primary/50 bg-accent text-foreground translate-y-0.5 scale-[0.97]`
  }
  return `${base} border-border bg-card text-foreground shadow-[0_1px_0_0_var(--border)]`
}
</script>

<template>
  <div class="mx-auto p-3 border rounded-2xl bg-muted/40 flex flex-col gap-1.5 max-w-4xl w-full sm:p-4 sm:gap-2">
    <!-- Row 1 -->
    <div class="flex gap-1 justify-center sm:gap-1.5">
      <div
        v-for="key in ROWS[0]"
        :key="key"
        :class="getKeyClass(key)"
        class="h-12 w-9 sm:h-14 sm:w-[4.2rem]"
      >
        <div class="leading-none flex items-center justify-between">
          <span class="text-xs font-mono font-semibold uppercase sm:text-sm">{{ key }}</span>
          <span
            v-if="scheme === 'tiger'"
            class="text-[10px] text-primary/85 font-medium"
          >
            {{ tigerMap.get(key)?.oneKeyChar }}
          </span>
          <span
            v-else-if="scheme === 'ziranma' && ziranmaMap.get(key)?.initial && ziranmaMap.get(key)!.initial!.length > 1"
            class="text-[10px] text-primary font-mono font-semibold"
          >
            {{ ziranmaMap.get(key)?.initial }}
          </span>
        </div>
        <div
          v-if="scheme === 'tiger'"
          class="text-[10px] text-muted-foreground leading-none truncate"
        >
          {{ tigerMap.get(key)?.mainRoots.slice(0, 2).join(' ') }}
        </div>
        <div
          v-else-if="scheme === 'ziranma'"
          class="text-[10px] text-muted-foreground leading-none font-mono truncate"
        >
          {{ ziranmaMap.get(key)?.finals.join(' ') }}
        </div>
      </div>
    </div>

    <!-- Row 2 -->
    <div class="pl-2 flex gap-1 justify-center sm:pl-4 sm:gap-1.5">
      <div
        v-for="key in ROWS[1]"
        :key="key"
        :class="getKeyClass(key)"
        class="h-12 w-8 sm:h-14 sm:w-[4rem]"
      >
        <div class="leading-none flex items-center justify-between">
          <span class="text-xs font-mono font-semibold uppercase sm:text-sm">{{ key }}</span>
          <span
            v-if="scheme === 'tiger' && tigerMap.get(key)"
            class="text-[10px] text-primary/85 font-medium"
          >
            {{ tigerMap.get(key)?.oneKeyChar }}
          </span>
          <span
            v-else-if="scheme === 'tiger' && key === ';'"
            class="text-[9px] text-muted-foreground"
          >
            次选
          </span>
          <span
            v-else-if="scheme === 'tiger' && key === '\''"
            class="text-[9px] text-muted-foreground"
          >
            三选
          </span>
          <span
            v-else-if="scheme === 'ziranma' && ziranmaMap.get(key)?.initial && ziranmaMap.get(key)!.initial!.length > 1"
            class="text-[10px] text-primary font-mono font-semibold"
          >
            {{ ziranmaMap.get(key)?.initial }}
          </span>
        </div>
        <div
          v-if="scheme === 'tiger' && tigerMap.get(key)"
          class="text-[10px] text-muted-foreground leading-none truncate"
        >
          {{ tigerMap.get(key)?.mainRoots.slice(0, 2).join(' ') }}
        </div>
        <div
          v-else-if="scheme === 'tiger' && key === ';'"
          class="text-[9px] text-muted-foreground leading-none"
        >
          快符
        </div>
        <div
          v-else-if="scheme === 'ziranma' && ziranmaMap.get(key)"
          class="text-[10px] text-muted-foreground leading-none font-mono truncate"
        >
          {{ ziranmaMap.get(key)?.finals.join(' ') }}
        </div>
      </div>
    </div>

    <!-- Row 3 -->
    <div class="flex gap-1 justify-center sm:gap-1.5">
      <div
        v-for="key in ROWS[2]"
        :key="key"
        :class="getKeyClass(key)"
        class="h-12 w-9 sm:h-14 sm:w-[4.2rem]"
      >
        <div class="leading-none flex items-center justify-between">
          <span class="text-xs font-mono font-semibold uppercase sm:text-sm">{{ key }}</span>
          <span
            v-if="scheme === 'tiger'"
            class="text-[10px] text-primary/85 font-medium"
          >
            {{ tigerMap.get(key)?.oneKeyChar }}
          </span>
          <span
            v-else-if="scheme === 'ziranma' && ziranmaMap.get(key)?.initial && ziranmaMap.get(key)!.initial!.length > 1"
            class="text-[10px] text-primary font-mono font-semibold"
          >
            {{ ziranmaMap.get(key)?.initial }}
          </span>
        </div>
        <div
          v-if="scheme === 'tiger'"
          class="text-[10px] text-muted-foreground leading-none truncate"
        >
          {{ tigerMap.get(key)?.mainRoots.slice(0, 2).join(' ') }}
        </div>
        <div
          v-else-if="scheme === 'ziranma'"
          class="text-[10px] text-muted-foreground leading-none font-mono truncate"
        >
          {{ ziranmaMap.get(key)?.finals.join(' ') }}
        </div>
      </div>
    </div>

    <!-- Bottom control row -->
    <div class="pt-0.5 flex gap-1.5 justify-center">
      <div
        :class="getKeyClass('Tab')"
        class="px-3 h-9 w-20 items-center justify-center sm:h-10"
      >
        <span class="text-[11px] font-mono">Tab 清屏</span>
      </div>
      <div
        :class="getKeyClass(' ')"
        class="flex-1 h-9 max-w-sm items-center justify-center sm:h-10"
      >
        <span class="text-[11px] font-mono">Space 首选</span>
      </div>
      <div
        :class="getKeyClass('Backspace')"
        class="px-3 h-9 w-24 items-center justify-center sm:h-10"
      >
        <span class="text-[11px] font-mono">⌫ 退格</span>
      </div>
    </div>
  </div>
</template>
