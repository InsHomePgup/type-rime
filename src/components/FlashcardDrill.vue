<script setup lang="ts">
import type { FlashcardItem, FlashcardMode, FlashcardSession, FlashcardSnapshot } from '@/engine/flashcard'
import type { SchemeId } from '@/engine/types'
import { ArrowLeft, Flame, RotateCcw } from '@lucide/vue'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { createFlashcardSession } from '@/engine/flashcard'
import { playCommitSound, playErrorSound, playKeyClick } from '@/lib/sound'

const props = defineProps<{
  title: string
  subtitle: string
  mode: FlashcardMode
  items: FlashcardItem[]
  scheme: SchemeId
}>()

const emit = defineEmits<{
  close: []
}>()

const settings = useSettingsStore()

type FlashHintMode = 'hesitate' | 'always' | 'blind'
const hintMode = ref<FlashHintMode>('hesitate')
const hintRevealed = ref(false)
const feedbackState = ref<'idle' | 'correct' | 'wrong'>('idle')
const pressedKey = ref<string | null>(null)

const sessionRef = shallowRef<FlashcardSession | null>(null)
const snapshot = ref<FlashcardSnapshot | null>(null)

let hesitateTimer: ReturnType<typeof setTimeout> | null = null
let flashTimer: ReturnType<typeof setTimeout> | null = null
let pressedTimer: ReturnType<typeof setTimeout> | null = null

function clearTimers(): void {
  if (hesitateTimer !== null) {
    clearTimeout(hesitateTimer)
    hesitateTimer = null
  }
  if (flashTimer !== null) {
    clearTimeout(flashTimer)
    flashTimer = null
  }
}

function scheduleHint(): void {
  if (hesitateTimer !== null) {
    clearTimeout(hesitateTimer)
    hesitateTimer = null
  }
  hintRevealed.value = false
  if (hintMode.value !== 'hesitate' || !snapshot.value || snapshot.value.isFinished)
    return
  hesitateTimer = setTimeout(() => {
    hintRevealed.value = true
  }, settings.state.hesitateMs)
}

function startDeck(items: readonly FlashcardItem[]): void {
  clearTimers()
  sessionRef.value = createFlashcardSession(items)
  snapshot.value = sessionRef.value.getSnapshot()
  feedbackState.value = 'idle'
  scheduleHint()
}

function restartAll(): void {
  startDeck(props.items)
}

function practiceWeak(): void {
  const weak = snapshot.value?.weakItems.map(r => r.item) ?? []
  if (weak.length === 0) {
    restartAll()
    return
  }
  startDeck(weak)
}

const showHint = computed(() => {
  if (hintMode.value === 'always')
    return true
  if (hintMode.value === 'hesitate')
    return hintRevealed.value
  return false
})

const highlightKey = computed(() => {
  if (!showHint.value || !snapshot.value?.currentItem)
    return null
  const { expectedCode } = snapshot.value.currentItem
  const idx = snapshot.value.buffer.length
  return expectedCode[idx] ?? null
})

function onKeydown(e: KeyboardEvent): void {
  if (e.ctrlKey || e.metaKey || e.altKey)
    return
  if (!sessionRef.value || !snapshot.value)
    return

  if (snapshot.value.isFinished && e.key === 'Enter') {
    e.preventDefault()
    restartAll()
    return
  }

  if (e.key === 'Tab')
    e.preventDefault()

  pressedKey.value = e.key
  if (pressedTimer !== null)
    clearTimeout(pressedTimer)
  pressedTimer = setTimeout(() => {
    pressedKey.value = null
  }, 110)

  const result = sessionRef.value.handleKey(e.key)
  snapshot.value = sessionRef.value.getSnapshot()

  if (result.event === 'noop')
    return

  if (result.event === 'compose') {
    if (settings.state.keySound)
      playKeyClick()
    return
  }

  if (result.event === 'correct' || result.event === 'finish') {
    if (settings.state.keySound)
      playCommitSound()
    feedbackState.value = 'correct'
    if (flashTimer !== null)
      clearTimeout(flashTimer)
    flashTimer = setTimeout(() => {
      feedbackState.value = 'idle'
    }, 180)
    scheduleHint()
    return
  }

  if (result.event === 'wrong') {
    if (settings.state.keySound)
      playErrorSound()
    feedbackState.value = 'wrong'
    hintRevealed.value = true
    if (flashTimer !== null)
      clearTimeout(flashTimer)
    flashTimer = setTimeout(() => {
      feedbackState.value = 'idle'
    }, 260)
  }
}

watch(hintMode, () => scheduleHint())

onMounted(() => {
  startDeck(props.items)
  window.addEventListener('keydown', onKeydown)
})

onUnmounted(() => {
  window.removeEventListener('keydown', onKeydown)
  clearTimers()
  if (pressedTimer !== null)
    clearTimeout(pressedTimer)
})
</script>

<template>
  <div class="flex flex-col gap-5">
    <!-- Header Bar -->
    <div class="flex flex-wrap gap-3 items-center justify-between">
      <div class="flex gap-3 items-center">
        <Button variant="ghost" size="sm" @click="emit('close')">
          <ArrowLeft class="mr-1 size-4" />
          返回
        </Button>
        <div>
          <h2 class="text-lg leading-tight font-semibold">
            {{ title }}
          </h2>
          <p class="text-xs text-muted-foreground">
            {{ subtitle }}
          </p>
        </div>
      </div>

      <div class="flex flex-wrap gap-2 items-center">
        <div class="p-0.5 border rounded-lg bg-muted/40 flex gap-0.5 items-center">
          <button
            v-for="opt in [
              { id: 'hesitate', label: '卡顿提示' },
              { id: 'always', label: '始终显示' },
              { id: 'blind', label: '纯盲测' },
            ] as const"
            :key="opt.id"
            type="button"
            class="text-xs px-2.5 py-1 rounded-md transition-colors"
            :class="hintMode === opt.id
              ? 'bg-background text-foreground font-medium shadow-sm'
              : 'text-muted-foreground hover:text-foreground'"
            @click="hintMode = opt.id"
          >
            {{ opt.label }}
          </button>
        </div>

        <Button variant="outline" size="sm" @click="restartAll">
          <RotateCcw class="mr-1 size-3.5" />
          重来
        </Button>
      </div>
    </div>

    <!-- Stats Strip -->
    <div v-if="snapshot" class="px-1 flex flex-wrap gap-5 items-center">
      <span class="text-sm text-muted-foreground tabular-nums">
        进度 <strong class="text-foreground">{{ Math.min(snapshot.cursor, snapshot.total) }} / {{ snapshot.total }}</strong>
      </span>
      <span class="text-sm text-muted-foreground tabular-nums">
        正确率 <strong class="text-foreground">{{ snapshot.accuracy }}%</strong>
      </span>
      <span class="text-sm text-muted-foreground tabular-nums">
        平均反应 <strong class="text-foreground">{{ snapshot.avgReactionMs }}ms</strong>
      </span>
      <Badge v-if="snapshot.streak > 1" variant="secondary" class="gap-1">
        <Flame class="text-amber-500 size-3.5" />
        连对 {{ snapshot.streak }}
      </Badge>
    </div>

    <!-- Flashcard Body -->
    <Card
      v-if="snapshot && !snapshot.isFinished && snapshot.currentItem"
      class="border shadow-sm transition-colors duration-150"
      :class="{
        'border-emerald-500/60 bg-emerald-500/5': feedbackState === 'correct',
        'border-destructive/70 bg-destructive/5': feedbackState === 'wrong',
      }"
    >
      <CardContent class="py-12 flex flex-col gap-4 items-center justify-center sm:py-16">
        <div
          class="tracking-tight font-semibold select-none"
          :class="mode === 'ziranma-finals' ? 'text-5xl font-mono sm:text-6xl' : 'text-6xl sm:text-7xl'"
        >
          {{ snapshot.currentItem.prompt }}
        </div>

        <div v-if="snapshot.currentItem.subPrompt" class="text-sm text-muted-foreground">
          {{ snapshot.currentItem.subPrompt }}
        </div>

        <div class="flex gap-2 h-8 items-center">
          <span
            v-if="snapshot.buffer"
            class="text-sm text-primary font-mono px-2.5 py-0.5 border border-primary/40 rounded-md bg-primary/10"
          >
            {{ snapshot.buffer }}
          </span>
          <Badge v-else-if="showHint" variant="secondary" class="text-sm font-mono px-3 py-1">
            {{ snapshot.currentItem.hint }}
          </Badge>
          <span v-else class="text-xs text-muted-foreground">
            {{ hintMode === 'blind' ? '盲测中：直接敲击对应键位' : '卡顿或按错时自动显示键位' }}
          </span>
        </div>
      </CardContent>
    </Card>

    <!-- Finished Summary -->
    <Card v-else-if="snapshot && snapshot.isFinished">
      <CardContent class="py-8 flex flex-col gap-6">
        <div class="gap-4 grid sm:grid-cols-3">
          <div class="p-4 border rounded-xl bg-muted/30">
            <div class="text-xs text-muted-foreground">
              平均反应耗时
            </div>
            <div class="text-3xl text-primary font-bold mt-1 tabular-nums">
              {{ snapshot.avgReactionMs }}<span class="text-xs text-muted-foreground font-normal ml-1">ms</span>
            </div>
          </div>
          <div class="p-4 border rounded-xl bg-muted/30">
            <div class="text-xs text-muted-foreground">
              正确率
            </div>
            <div class="text-3xl font-bold mt-1 tabular-nums">
              {{ snapshot.accuracy }}%
            </div>
          </div>
          <div class="p-4 border rounded-xl bg-muted/30">
            <div class="text-xs text-muted-foreground">
              最高连对
            </div>
            <div class="text-3xl font-bold mt-1 tabular-nums">
              {{ snapshot.bestStreak }}
            </div>
          </div>
        </div>

        <div v-if="snapshot.weakItems.length > 0" class="flex flex-col gap-2">
          <div class="text-sm font-medium">
            薄弱 / 偏慢卡片
          </div>
          <div class="flex flex-wrap gap-2">
            <div
              v-for="rec in snapshot.weakItems.slice(0, 12)"
              :key="rec.item.id"
              class="px-2.5 py-1.5 border rounded-lg bg-background flex gap-2 items-baseline"
            >
              <span class="font-semibold">{{ rec.item.prompt }}</span>
              <span class="text-xs text-primary font-mono">{{ rec.item.expectedCode.toUpperCase() }}</span>
              <span class="text-[11px] text-muted-foreground font-mono">
                {{ rec.reactionMs }}ms
                <template v-if="rec.wrongCount > 0">
                  · 错{{ rec.wrongCount }}
                </template>
              </span>
            </div>
          </div>
        </div>

        <div class="flex flex-wrap gap-3 items-center">
          <Button @click="restartAll">
            再练一轮 (Enter)
          </Button>
          <Button v-if="snapshot.weakItems.length > 0" variant="secondary" @click="practiceWeak">
            专练错慢项
          </Button>
          <Button variant="outline" @click="emit('close')">
            返回专项列表
          </Button>
        </div>
      </CardContent>
    </Card>

    <VirtualKeyboard
      v-if="snapshot && !snapshot.isFinished"
      :scheme="scheme"
      :highlight-key="highlightKey"
      :pressed-key="pressedKey"
    />
  </div>
</template>
