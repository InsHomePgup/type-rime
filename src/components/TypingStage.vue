<script setup lang="ts">
import type { DictionaryIndex } from '@/engine/dictionary'
import type { PresetOption } from '@/engine/scheme'
import type { ArticleItem, SchemeId } from '@/engine/types'
import type { HintMode, TypingSession, TypingSnapshot } from '@/engine/typing-session'
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  RefreshCw,
  RotateCcw,
  Volume2,
  VolumeX,
} from '@lucide/vue'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { DRILL_MASTERY_TARGET, isDrillMastered } from '@/engine/progress'
import {
  buildDrillText,
  getNextTigerChunkPresetId,
  getPresetOptions,
  getTigerPresetPoolSize,
  SCHEME_META,
} from '@/engine/scheme'
import { SCHEME_IDS } from '@/engine/types'
import { createTypingSession } from '@/engine/typing-session'
import { playCommitSound, playErrorSound, playKeyClick } from '@/lib/sound'
import { useDrillProgressStore } from '@/stores/drill-progress'

const props = defineProps<{
  index: DictionaryIndex
  articles: ArticleItem[]
}>()

const settings = useSettingsStore()
const articlesStore = useArticlesStore()
const drillProgress = useDrillProgressStore()

const HINT_OPTIONS: Array<{ id: HintMode, label: string }> = [
  { id: 'full', label: '全显' },
  { id: 'structure', label: '拆解·注音' },
  { id: 'hesitate', label: '卡顿浮现' },
  { id: 'blind', label: '盲打' },
]

const CHAR_COUNTS = [15, 30, 50, 100] as const

const sessionRef = shallowRef<TypingSession | null>(null)
const snapshot = ref<TypingSnapshot | null>(null)
const currentTitle = ref('')
const currentText = ref('')
const isArticleMode = ref(false)
const activePresetId = ref<string | null>(null)
const hasRecordedCurrentRun = ref(false)
const lastRunBadge = ref<{
  runs: number
  bestCpm: number
  bestAccuracy: number
  isNewBestCpm: boolean
  mastered: boolean
} | null>(null)
const inputValue = ref('')
const isComposing = ref(false)
const compositionText = ref('')
const isInputFocused = ref(false)
const errorFlash = ref(false)
const hintRevealedByHesitate = ref(false)
const imeInputRef = useTemplateRef<HTMLInputElement>('imeInputRef')
const activeCharRef = ref<HTMLElement | null>(null)

let hesitateTimer: ReturnType<typeof setTimeout> | null = null
let tickTimer: ReturnType<typeof setInterval> | null = null

const allArticles = computed(() => [
  ...articlesStore.customArticles,
  ...props.articles,
])

const presetOptions = computed(() => getPresetOptions(settings.state.scheme, allArticles.value))

const groupedPresetOptions = computed(() => {
  const groups: Array<{ group: string, items: PresetOption[] }> = []
  const byName = new Map<string, PresetOption[]>()
  for (const opt of presetOptions.value) {
    const key = opt.group ?? ''
    let list = byName.get(key)
    if (!list) {
      list = []
      byName.set(key, list)
      groups.push({ group: key, items: list })
    }
    list.push(opt)
  }
  return groups
})

const hasPresetGroups = computed(() => {
  return groupedPresetOptions.value.some(entry => entry.group.length > 0)
})

const nextTigerChunk = computed(() => {
  if (settings.state.scheme !== 'tiger' || !activePresetId.value)
    return null
  return getNextTigerChunkPresetId(activePresetId.value)
})

const isActivelyTyping = computed(() => {
  return Boolean(snapshot.value && snapshot.value.elapsedMs > 0 && !snapshot.value.isFinished)
})

const shouldDimChrome = computed(() => settings.state.zenMode && isActivelyTyping.value)

const textSizeClass = computed(() => {
  if (settings.state.fontSize === 'md')
    return 'text-2xl leading-[2.15] tracking-[0.05em]'
  if (settings.state.fontSize === 'xl')
    return 'text-[34px] leading-[2.2] tracking-[0.06em]'
  return 'text-[28px] leading-[2.15] tracking-[0.06em]'
})

const showHintBody = computed(() => {
  const mode = settings.state.hintMode
  if (mode === 'full' || mode === 'structure')
    return true
  if (mode === 'hesitate')
    return hintRevealedByHesitate.value
  return false
})

const showCodeText = computed(() => {
  const mode = settings.state.hintMode
  if (mode === 'full')
    return true
  if (mode === 'hesitate')
    return hintRevealedByHesitate.value
  return false
})

const progressPercent = computed(() => {
  const snap = snapshot.value
  if (!snap || snap.totalTypableCount === 0)
    return 0
  return Math.min(100, Math.round((snap.completedCount / snap.totalTypableCount) * 100))
})

const formatElapsed = computed(() => {
  const ms = snapshot.value?.elapsedMs ?? 0
  const totalSec = Math.floor(ms / 1000)
  const min = Math.floor(totalSec / 60)
  const sec = totalSec % 60
  return min > 0
    ? `${min}:${String(sec).padStart(2, '0')}`
    : `${sec}s`
})

const isAtEndWithErrors = computed(() => {
  const snap = snapshot.value
  return Boolean(
    snap
    && !snap.isFinished
    && snap.cursorTypableIndex >= snap.totalTypableCount
    && snap.hasErrors,
  )
})

function setActiveCharEl(el: unknown): void {
  activeCharRef.value = el instanceof HTMLElement
    ? el
    : null
}

function focusInput(): void {
  if (snapshot.value?.isFinished)
    return
  nextTick(() => {
    imeInputRef.value?.focus({ preventScroll: true })
  })
}

function clearHesitateTimer(): void {
  if (hesitateTimer !== null) {
    clearTimeout(hesitateTimer)
    hesitateTimer = null
  }
}

function scheduleHesitateHint(): void {
  clearHesitateTimer()
  hintRevealedByHesitate.value = false
  if (settings.state.hintMode !== 'hesitate')
    return
  if (!snapshot.value || snapshot.value.isFinished)
    return
  hesitateTimer = setTimeout(() => {
    hintRevealedByHesitate.value = true
    sessionRef.value?.markHintRevealed()
  }, settings.state.hesitateMs)
}

function syncSnapshot(): void {
  if (!sessionRef.value)
    return
  snapshot.value = sessionRef.value.getSnapshot()
  nextTick(() => {
    activeCharRef.value?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  })
}

function startSession(
  text: string,
  title: string,
  isArticle: boolean,
  presetId: string | null,
): void {
  currentText.value = text
  currentTitle.value = title
  isArticleMode.value = isArticle
  activePresetId.value = presetId
  hasRecordedCurrentRun.value = false
  lastRunBadge.value = null
  inputValue.value = ''
  compositionText.value = ''
  isComposing.value = false
  errorFlash.value = false
  sessionRef.value = createTypingSession(text, props.index, {
    scheme: settings.state.scheme,
    skipPunctuation: settings.state.skipPunctuation,
  })
  syncSnapshot()
  scheduleHesitateHint()
  focusInput()
}

function recordFinishedRunIfNeeded(): void {
  const snap = snapshot.value
  const presetId = activePresetId.value
  if (!snap || !presetId || hasRecordedCurrentRun.value)
    return
  if (snap.completedCount === 0)
    return
  if (snap.completedCount < 10 && snap.completedCount < snap.totalTypableCount)
    return

  hasRecordedCurrentRun.value = true
  const poolSize = settings.state.scheme === 'tiger'
    ? getTigerPresetPoolSize(presetId, props.index)
    : null
  const isFullPack = Boolean(poolSize && snap.completedCount >= poolSize)
  const { next, isNewBestCpm } = drillProgress.recordRun({
    presetId,
    cpm: snap.cpm,
    accuracy: snap.accuracy,
    completedCount: snap.completedCount,
    isFullPack,
  })
  lastRunBadge.value = {
    runs: next.runs,
    bestCpm: next.bestCpm,
    bestAccuracy: next.bestAccuracy,
    isNewBestCpm,
    mastered: isDrillMastered(next),
  }
}

function loadNewDrill(): void {
  const validPreset = presetOptions.value.some(opt => opt.id === settings.state.presetId)
  if (!validPreset) {
    const fallback = presetOptions.value[0]?.id ?? 'article:freq-01'
    settings.state.presetId = fallback
  }
  const drill = buildDrillText(
    settings.state.scheme,
    settings.state.presetId,
    settings.state.charCount,
    props.index,
    allArticles.value,
  )
  startSession(drill.text, drill.title, drill.isArticle, settings.state.presetId)
}

function loadNextDrill(): void {
  if (isArticleMode.value && allArticles.value.length > 1) {
    const currentId = settings.state.presetId.startsWith('article:')
      ? settings.state.presetId.slice('article:'.length)
      : ''
    const idx = allArticles.value.findIndex(item => item.id === currentId)
    const nextArticle = allArticles.value[(idx + 1) % allArticles.value.length]!
    const nextPresetId = `article:${nextArticle.id}`
    if (settings.state.presetId !== nextPresetId) {
      settings.state.presetId = nextPresetId
      return
    }
  }
  loadNewDrill()
}

function goToNextTigerChunk(): void {
  if (!nextTigerChunk.value)
    return
  settings.state.presetId = nextTigerChunk.value.id
}

function restartCurrent(): void {
  if (!currentText.value) {
    loadNewDrill()
    return
  }
  startSession(currentText.value, currentTitle.value, isArticleMode.value, activePresetId.value)
}

function practiceWeakChars(): void {
  const weak = snapshot.value?.weakChars ?? []
  if (weak.length === 0) {
    loadNewDrill()
    return
  }
  const pool = weak.map(item => item.char)
  const repeated: string[] = []
  const targetLen = Math.max(15, pool.length * 3)
  for (let i = 0; i < targetLen; i++) {
    repeated.push(pool[i % pool.length]!)
  }
  startSession(repeated.join(''), '本轮错慢字强化', false, null)
}

function switchScheme(scheme: SchemeId): void {
  if (settings.state.scheme === scheme)
    return
  settings.state.scheme = scheme
  const nextOptions = getPresetOptions(scheme, allArticles.value)
  const valid = nextOptions.some(opt => opt.id === settings.state.presetId)
  if (!valid) {
    const nextPreset = scheme === 'tiger'
      ? 'tiger-front-1'
      : (nextOptions[0]?.id ?? 'article:freq-01')
    settings.state.presetId = nextPreset
    // presetId 变更会自动触发 watch 调用 loadNewDrill
    return
  }
  loadNewDrill()
}

function forceFinishRun(): void {
  if (!sessionRef.value)
    return
  sessionRef.value.forceFinish()
  clearHesitateTimer()
  syncSnapshot()
  recordFinishedRunIfNeeded()
}

function triggerErrorFeedback(): void {
  errorFlash.value = true
  hintRevealedByHesitate.value = true
  sessionRef.value?.markHintRevealed()
  if (settings.state.keySound)
    playErrorSound()
  setTimeout(() => {
    errorFlash.value = false
  }, 240)
}

function applyTypedText(rawText: string): void {
  if (!sessionRef.value)
    return
  const prevCursor = snapshot.value?.cursorTypableIndex ?? 0
  const result = sessionRef.value.updateTypedText(rawText)

  if (inputValue.value !== result.normalizedText)
    inputValue.value = result.normalizedText

  syncSnapshot()

  if (result.event === 'error') {
    triggerErrorFeedback()
  }
  else if (result.event === 'progress') {
    if (settings.state.keySound)
      playCommitSound()
  }
  else if (result.event === 'finish') {
    if (settings.state.keySound)
      playCommitSound()
    clearHesitateTimer()
    recordFinishedRunIfNeeded()
    return
  }

  const nextCursor = snapshot.value?.cursorTypableIndex ?? 0
  if (nextCursor !== prevCursor)
    scheduleHesitateHint()
}

function onInputKeydown(e: KeyboardEvent): void {
  if (e.key === 'F4') {
    e.preventDefault()
    restartCurrent()
    return
  }
  if (e.key === 'F5') {
    e.preventDefault()
    loadNextDrill()
    return
  }
  if (!sessionRef.value)
    return
  sessionRef.value.recordKeydown(e.key)
  if (settings.state.keySound && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey)
    playKeyClick()
  syncSnapshot()
}

function onCompositionStart(): void {
  isComposing.value = true
  compositionText.value = ''
}

function onCompositionUpdate(e: CompositionEvent): void {
  compositionText.value = e.data ?? ''
}

function onCompositionEnd(e: CompositionEvent): void {
  isComposing.value = false
  compositionText.value = ''
  const target = e.target as HTMLInputElement
  nextTick(() => {
    applyTypedText(target.value)
  })
}

function onInput(e: Event): void {
  if (isComposing.value)
    return
  const target = e.target as HTMLInputElement
  applyTypedText(target.value)
}

function onGlobalKeydown(e: KeyboardEvent): void {
  if (e.key === 'F4') {
    e.preventDefault()
    restartCurrent()
    return
  }
  if (e.key === 'F5') {
    e.preventDefault()
    loadNextDrill()
    return
  }
  if (snapshot.value?.isFinished && e.key === 'Enter' && !e.ctrlKey && !e.metaKey && !e.altKey) {
    e.preventDefault()
    loadNextDrill()
  }
}

watch(() => settings.state.presetId, () => loadNewDrill())
watch(() => settings.state.charCount, () => {
  if (!isArticleMode.value)
    loadNewDrill()
})
watch(() => settings.state.skipPunctuation, () => restartCurrent())
watch(() => settings.state.hintMode, () => scheduleHesitateHint())

onMounted(() => {
  loadNewDrill()
  window.addEventListener('keydown', onGlobalKeydown)
  tickTimer = setInterval(() => {
    if (isActivelyTyping.value)
      syncSnapshot()
  }, 200)
})

onUnmounted(() => {
  window.removeEventListener('keydown', onGlobalKeydown)
  clearHesitateTimer()
  if (tickTimer !== null)
    clearInterval(tickTimer)
})
</script>

<template>
  <div class="flex flex-col gap-5">
    <!-- Top Control Bar -->
    <div
      class="flex flex-wrap gap-3 transition-opacity duration-200 items-center justify-between"
      :class="shouldDimChrome ? 'opacity-30 hover:opacity-100' : 'opacity-100'"
    >
      <!-- Scheme switcher (for hints & drill pools) -->
      <div class="p-1 border rounded-xl bg-muted/50 flex gap-1 items-center">
        <button
          v-for="id in SCHEME_IDS"
          :key="id"
          type="button"
          class="text-xs font-medium px-3 py-1.5 rounded-lg transition-all sm:text-sm"
          :class="settings.state.scheme === id
            ? 'bg-background text-foreground shadow-sm'
            : 'text-muted-foreground hover:text-foreground'"
          @click="switchScheme(id)"
        >
          {{ SCHEME_META[id].shortLabel }}
        </button>
      </div>

      <!-- Preset & count -->
      <div class="flex flex-wrap gap-2 items-center">
        <Select v-model="settings.state.presetId">
          <SelectTrigger class="text-xs h-9 w-56 sm:text-sm sm:w-64">
            <SelectValue placeholder="选择练习内容" />
          </SelectTrigger>
          <SelectContent class="max-h-96">
            <template v-if="hasPresetGroups">
              <SelectGroup v-for="entry in groupedPresetOptions" :key="entry.group">
                <SelectLabel v-if="entry.group" class="text-xs text-muted-foreground">
                  {{ entry.group }}
                </SelectLabel>
                <SelectItem v-for="opt in entry.items" :key="opt.id" :value="opt.id">
                  {{ opt.label }}
                </SelectItem>
              </SelectGroup>
            </template>
            <template v-else>
              <SelectItem v-for="opt in presetOptions" :key="opt.id" :value="opt.id">
                {{ opt.label }}
              </SelectItem>
            </template>
          </SelectContent>
        </Select>

        <div v-if="!isArticleMode" class="p-0.5 border rounded-lg bg-muted/40 flex gap-0.5 items-center">
          <button
            v-for="n in CHAR_COUNTS"
            :key="n"
            type="button"
            class="text-xs px-2.5 py-1 rounded-md transition-colors tabular-nums"
            :class="settings.state.charCount === n
              ? 'bg-background text-foreground font-medium shadow-sm'
              : 'text-muted-foreground hover:text-foreground'"
            @click="settings.state.charCount = n"
          >
            {{ n }}
          </button>
        </div>
      </div>

      <!-- Hint & quick toggles -->
      <div class="flex flex-wrap gap-2 items-center">
        <div class="p-0.5 border rounded-lg bg-muted/40 flex gap-0.5 items-center">
          <button
            v-for="opt in HINT_OPTIONS"
            :key="opt.id"
            type="button"
            class="text-xs px-2.5 py-1 rounded-md transition-colors"
            :class="settings.state.hintMode === opt.id
              ? 'bg-background text-foreground font-medium shadow-sm'
              : 'text-muted-foreground hover:text-foreground'"
            @click="settings.state.hintMode = opt.id"
          >
            {{ opt.label }}
          </button>
        </div>

        <Button
          :variant="settings.state.skipPunctuation ? 'secondary' : 'outline'"
          size="sm"
          class="text-xs h-8"
          @click="settings.state.skipPunctuation = !settings.state.skipPunctuation"
        >
          {{ settings.state.skipPunctuation ? '忽略标点' : '包含标点' }}
        </Button>

        <div class="flex gap-0.5 items-center">
          <Button
            variant="ghost"
            size="icon"
            class="size-8"
            :class="settings.state.keySound ? 'text-primary' : 'text-muted-foreground'"
            title="按键音效"
            @click="settings.state.keySound = !settings.state.keySound"
          >
            <Volume2 v-if="settings.state.keySound" class="size-4" />
            <VolumeX v-else class="size-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            class="size-8"
            :class="settings.state.zenMode ? 'text-primary' : 'text-muted-foreground'"
            title="专注禅模式"
            @click="settings.state.zenMode = !settings.state.zenMode"
          >
            <Eye class="size-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            class="size-8"
            title="重打本组 (F4)"
            @click="restartCurrent"
          >
            <RotateCcw class="size-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            class="size-8"
            :title="isArticleMode ? '下一篇文章 (F5)' : '换一组新内容 (F5)'"
            @click="loadNextDrill"
          >
            <RefreshCw class="size-4" />
          </Button>
        </div>
      </div>
    </div>

    <!-- Live Metrics Bar -->
    <div v-if="snapshot" class="px-1 flex flex-wrap gap-6 items-baseline justify-between">
      <div class="flex flex-wrap gap-6 items-baseline">
        <div class="flex gap-1.5 items-baseline">
          <span class="text-2xl text-primary font-semibold tabular-nums">{{ snapshot.cpm }}</span>
          <span class="text-xs text-muted-foreground">字/分</span>
        </div>
        <div class="flex gap-1.5 items-baseline">
          <span class="text-xl font-medium tabular-nums">{{ snapshot.kps }}</span>
          <span class="text-xs text-muted-foreground">击键/秒</span>
        </div>
        <div class="flex gap-1.5 items-baseline">
          <span class="text-xl font-medium tabular-nums">{{ snapshot.avgCodeLength }}</span>
          <span class="text-xs text-muted-foreground">码长</span>
        </div>
        <div class="flex gap-1.5 items-baseline">
          <span class="text-xl font-medium tabular-nums">{{ snapshot.accuracy }}%</span>
          <span class="text-xs text-muted-foreground">准确率</span>
        </div>
        <div class="flex gap-1.5 items-baseline">
          <span class="text-xl font-medium tabular-nums">{{ snapshot.backspaceCount }}</span>
          <span class="text-xs text-muted-foreground">回改</span>
        </div>
        <span class="text-sm text-muted-foreground tabular-nums">
          {{ snapshot.completedCount }} / {{ snapshot.totalTypableCount }} · {{ formatElapsed }}
        </span>
      </div>

      <Badge variant="secondary" class="text-xs">
        {{ currentTitle }}
      </Badge>
    </div>

    <!-- Thin progress line -->
    <div v-if="snapshot && !snapshot.isFinished" class="rounded-full bg-muted h-1 overflow-hidden">
      <div
        class="bg-primary h-full transition-all duration-150"
        :style="{ width: `${progressPercent}%` }"
      />
    </div>

    <!-- Main Follow-Typing Card -->
    <Card
      v-if="snapshot"
      class="border shadow-sm transition-colors overflow-hidden"
      :class="errorFlash ? 'border-destructive/70 bg-destructive/5' : ''"
      @click="focusInput"
    >
      <!-- Fixed-height Reference Hint Header -->
      <div class="px-5 py-2.5 border-b bg-muted/25 flex flex-wrap gap-3 min-h-14 items-center justify-between">
        <div class="flex flex-wrap gap-2.5 min-h-8 items-center">
          <template v-if="snapshot.targetHint && !snapshot.isFinished">
            <span class="text-lg leading-none font-semibold px-2 py-1 border rounded-md bg-background">
              {{ snapshot.targetChar }}
            </span>

            <template v-if="showHintBody">
              <template v-if="settings.state.scheme === 'tiger'">
                <span v-if="snapshot.targetHint.tigerRoots" class="text-sm text-foreground/90 tracking-wide">
                  {{ snapshot.targetHint.tigerRoots }}
                </span>
                <span v-if="showCodeText" class="text-sm font-mono flex items-center">
                  <span class="text-primary font-semibold">{{ snapshot.targetHint.primaryCode }}</span>
                  <span
                    v-if="snapshot.targetHint.tigerOmittedSuffix"
                    class="text-muted-foreground/50"
                    title="已省略尾码（出简不出全）"
                  >({{ snapshot.targetHint.tigerOmittedSuffix }})</span>
                  <span
                    v-if="snapshot.targetHint.selectorHint"
                    class="text-xs text-amber-600 ml-1.5 px-1.5 py-0.5 rounded bg-amber-500/10 dark:text-amber-400"
                  >
                    {{ snapshot.targetHint.selectorHint }} 选
                  </span>
                </span>
              </template>

              <template v-else-if="settings.state.scheme === 'ziranma'">
                <span v-if="showCodeText" class="text-sm text-primary font-mono font-semibold">
                  {{ snapshot.targetHint.primaryCode }}
                </span>
                <span class="text-xs text-muted-foreground font-mono">
                  {{ snapshot.targetHint.pinyinDisplay }}
                </span>
                <span
                  v-if="showCodeText && snapshot.targetHint.selectorHint"
                  class="text-xs text-amber-600 px-1.5 py-0.5 rounded bg-amber-500/10 dark:text-amber-400"
                >
                  {{ snapshot.targetHint.selectorHint }} 选
                </span>
              </template>

              <template v-else>
                <span v-if="showCodeText" class="text-sm text-primary font-mono font-semibold">
                  {{ snapshot.targetHint.pinyinDisplay }}
                </span>
                <span v-else class="text-xs text-muted-foreground font-mono">
                  首字母 {{ snapshot.targetHint.primaryCode[0]?.toUpperCase() }}
                </span>
              </template>
            </template>

            <span v-else class="text-xs text-muted-foreground">
              {{ settings.state.hintMode === 'blind' ? '盲打模式' : '卡顿或打错自动浮现编码提示' }}
            </span>
          </template>
          <span v-else-if="snapshot.isFinished" class="text-sm text-primary font-medium">
            {{ isArticleMode ? '本篇已完成！按 Enter 下一篇' : '本组已完成！按 Enter 再来一组' }}
          </span>
        </div>

        <!-- Live IME Status Badge -->
        <div class="flex gap-2 items-center">
          <span
            v-if="isAtEndWithErrors"
            class="text-xs text-destructive font-medium"
          >
            还有 {{ snapshot.errorCount }} 处错字，退格修正即可结算
          </span>
          <Button
            v-if="isAtEndWithErrors"
            size="sm"
            variant="outline"
            class="text-xs h-7"
            @click.stop="forceFinishRun"
          >
            直接结算
          </Button>
          <Badge v-else-if="isComposing && compositionText" variant="secondary" class="text-xs font-mono">
            拼写：{{ compositionText }}
          </Badge>
          <span v-else-if="!isInputFocused && !snapshot.isFinished" class="text-xs text-amber-600 dark:text-amber-400">
            点击下方区域继续输入
          </span>
          <span v-else-if="!snapshot.isFinished" class="text-xs text-muted-foreground">
            使用系统输入法跟打 · F4 重打 · F5 换组
          </span>
        </div>
      </div>

      <!-- Follow-Typing Display Stream -->
      <CardContent class="px-6 py-8 sm:px-8 sm:py-10">
        <div
          v-if="!snapshot.isFinished"
          class="font-sans pr-1 max-h-[22rem] cursor-text select-none overflow-y-auto"
          :class="textSizeClass"
        >
          <span
            v-for="cell in snapshot.cells"
            :key="cell.index"
            :ref="cell.status === 'active' ? setActiveCharEl : undefined"
            class="px-0.5 rounded-md inline-flex flex-col transition-colors duration-75 items-center relative"
            :class="{
              'bg-primary/14 text-foreground border-b-2 border-primary': cell.status === 'active',
              'text-emerald-600 dark:text-emerald-400': cell.status === 'correct',
              'bg-destructive/15 text-destructive': cell.status === 'error',
              'text-muted-foreground/35': cell.status === 'skipped',
              'text-foreground/75': cell.status === 'pending',
            }"
            :title="cell.status === 'error' ? `应输入「${cell.char}」，实际输入「${cell.typedChar}」` : undefined"
          >
            <span>{{ cell.char }}</span>
            <span
              v-if="cell.status === 'error' && cell.typedChar"
              class="text-[11px] text-destructive leading-none font-normal pb-0.5 -mt-1"
            >
              {{ cell.typedChar }}
            </span>
          </span>
        </div>

        <!-- Finished Summary -->
        <div v-else class="py-4 flex flex-col gap-6">
          <div class="gap-4 grid lg:grid-cols-5 sm:grid-cols-2">
            <div class="p-4 border rounded-xl bg-muted/30">
              <div class="text-xs text-muted-foreground">
                平均速度
              </div>
              <div class="text-3xl text-primary font-bold mt-1 tabular-nums">
                {{ snapshot.cpm }}
                <span class="text-xs text-muted-foreground font-normal">字/分</span>
              </div>
            </div>
            <div class="p-4 border rounded-xl bg-muted/30">
              <div class="text-xs text-muted-foreground">
                平均击键
              </div>
              <div class="text-3xl font-bold mt-1 tabular-nums">
                {{ snapshot.kps }}
                <span class="text-xs text-muted-foreground font-normal">键/秒</span>
              </div>
            </div>
            <div class="p-4 border rounded-xl bg-muted/30">
              <div class="text-xs text-muted-foreground">
                平均码长
              </div>
              <div class="text-3xl font-bold mt-1 tabular-nums">
                {{ snapshot.avgCodeLength }}
              </div>
            </div>
            <div class="p-4 border rounded-xl bg-muted/30">
              <div class="text-xs text-muted-foreground">
                准确率
              </div>
              <div class="text-3xl font-bold mt-1 tabular-nums">
                {{ snapshot.accuracy }}%
              </div>
            </div>
            <div class="p-4 border rounded-xl bg-muted/30">
              <div class="text-xs text-muted-foreground">
                回改 / 用时
              </div>
              <div class="text-3xl font-bold mt-1 tabular-nums">
                {{ snapshot.backspaceCount }}
                <span class="text-xs text-muted-foreground font-normal">/ {{ formatElapsed }}</span>
              </div>
            </div>
          </div>

          <div v-if="snapshot.weakChars.length > 0" class="flex flex-col gap-2.5">
            <div class="text-sm font-medium">
              本轮错字 / 慢字（曾出错或思考 &gt; 1.5s）
            </div>
            <div class="flex flex-wrap gap-2">
              <div
                v-for="item in snapshot.weakChars"
                :key="item.char"
                class="px-2.5 py-1.5 border rounded-lg bg-background flex gap-2 items-baseline"
              >
                <span class="text-base font-semibold">{{ item.char }}</span>
                <span class="text-xs text-primary font-mono">{{ item.expectedCode }}</span>
                <span class="text-[11px] text-muted-foreground font-mono">
                  {{ (item.totalMs / 1000).toFixed(1) }}s
                  <template v-if="item.hadError">
                    · 曾错
                  </template>
                </span>
              </div>
            </div>
          </div>

          <div
            v-if="lastRunBadge"
            class="px-4 py-3 border rounded-xl bg-muted/25 flex flex-wrap gap-3 items-center justify-between"
          >
            <div class="text-xs text-muted-foreground flex flex-wrap gap-x-3 gap-y-1 items-center tabular-nums">
              <span>
                本组已练 <strong class="text-foreground">{{ lastRunBadge.runs }}</strong> 次
              </span>
              <span>
                历史最高 <strong class="text-foreground">{{ lastRunBadge.bestCpm }}</strong> 字/分
              </span>
              <span>
                最佳准确率 <strong class="text-foreground">{{ lastRunBadge.bestAccuracy }}%</strong>
              </span>
              <span class="text-muted-foreground/80">
                （参考线 ≥{{ DRILL_MASTERY_TARGET.minCpm }} 字/分 · ≥{{ DRILL_MASTERY_TARGET.minAccuracy }}%）
              </span>
            </div>
            <div class="flex flex-wrap gap-2 items-center">
              <Badge v-if="lastRunBadge.isNewBestCpm" variant="secondary" class="text-[11px]">
                新速度纪录
              </Badge>
              <Badge
                v-if="lastRunBadge.mastered"
                variant="secondary"
                class="text-[11px] text-emerald-700 bg-emerald-500/12 flex gap-1 items-center dark:text-emerald-400"
              >
                <CheckCircle2 class="size-3.5" />
                已达参考线
              </Badge>
            </div>
          </div>

          <div class="flex flex-wrap gap-3 items-center">
            <Button @click="loadNextDrill">
              {{ isArticleMode ? '下一篇文章 (Enter)' : '再来一组 (Enter)' }}
            </Button>
            <Button
              v-if="nextTigerChunk"
              variant="secondary"
              @click="goToNextTigerChunk"
            >
              进入下一包：{{ nextTigerChunk.label }}
              <ArrowRight class="ml-1 size-3.5" />
            </Button>
            <Button
              v-if="settings.state.scheme === 'tiger' && snapshot.weakChars.length > 0"
              variant="outline"
              @click="practiceWeakChars"
            >
              专练本轮错/慢字
            </Button>
            <Button variant="outline" @click="restartCurrent">
              {{ isArticleMode ? '重打本篇' : '重打本组' }}
            </Button>
          </div>
        </div>
      </CardContent>

      <!-- Docked Native-IME Follow-Typing Input Bar -->
      <div
        v-if="!snapshot.isFinished"
        class="px-5 py-3.5 border-t bg-muted/20 flex gap-3 items-center"
      >
        <input
          ref="imeInputRef"
          v-model="inputValue"
          type="text"
          autocomplete="off"
          autocapitalize="off"
          spellcheck="false"
          placeholder="在此直接使用你的系统输入法（Rime 虎码 / 双拼 / 全拼）开始跟打…"
          class="text-lg font-sans px-4 py-2.5 outline-none border rounded-xl bg-background flex-1 transition-colors placeholder:text-sm placeholder:text-muted-foreground/70 focus:border-primary focus:ring-2 focus:ring-primary/20"
          @focus="isInputFocused = true"
          @blur="isInputFocused = false"
          @keydown="onInputKeydown"
          @compositionstart="onCompositionStart"
          @compositionupdate="onCompositionUpdate"
          @compositionend="onCompositionEnd"
          @input="onInput"
          @paste.prevent
        >
        <Button
          v-if="inputValue.length > 0"
          variant="ghost"
          size="sm"
          class="text-xs text-muted-foreground shrink-0"
          @click.stop="restartCurrent"
        >
          清空重打
        </Button>
      </div>
    </Card>
  </div>
</template>
