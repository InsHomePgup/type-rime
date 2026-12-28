<script setup lang="ts">
import type { DictionaryIndex } from '@/engine/dictionary'
import type { PresetOption } from '@/engine/scheme'
import type { TigerRunMasteryDelta } from '@/engine/tiger-mastery'
import type { ArticleItem, SchemeId } from '@/engine/types'
import type { HintMode, TypingSession, TypingSnapshot } from '@/engine/typing-session'
import type { ZiranmaRunMasteryDelta } from '@/engine/ziranma-mastery'
import {
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  ListChecks,
  RefreshCw,
  RotateCcw,
  Volume2,
  VolumeX,
} from '@lucide/vue'
import TigerPoolMasteryDialog from '@/components/TigerPoolMasteryDialog.vue'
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
import {
  getNextUnfinishedSegmentIndex,
  normalizeArticleForTyping,
  splitArticleIntoSegments,
} from '@/engine/articles'
import { DRILL_MASTERY_TARGET, isDrillMastered } from '@/engine/progress'
import {
  buildDrillText,
  getNextTigerChunkPresetId,
  getPresetOptions,
  getTigerPresetPool,
  getTigerPresetPoolSize,
  SCHEME_META,
} from '@/engine/scheme'
import { SCHEME_IDS } from '@/engine/types'
import { createTypingSession } from '@/engine/typing-session'
import { playCommitSound, playErrorSound, playKeyClick } from '@/lib/sound'
import { useDrillProgressStore } from '@/stores/drill-progress'
import { useTigerMasteryStore } from '@/stores/tiger-mastery'
import { useZiranmaMasteryStore } from '@/stores/ziranma-mastery'

const props = defineProps<{
  index: DictionaryIndex
  articles: ArticleItem[]
}>()

const settings = useSettingsStore()
const articlesStore = useArticlesStore()
const drillProgress = useDrillProgressStore()
const tigerMastery = useTigerMasteryStore()
const ziranmaMastery = useZiranmaMasteryStore()
const router = useRouter()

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
const hasRecordedMasteryCurrentRun = ref(false)
const lastRunBadge = ref<{
  runs: number
  bestCpm: number
  bestAccuracy: number
  isNewBestCpm: boolean
  mastered: boolean
} | null>(null)
const lastRunMasteryDelta = ref<TigerRunMasteryDelta | null>(null)
const lastRunZiranmaDelta = ref<ZiranmaRunMasteryDelta | null>(null)
const drillMasteryMeta = ref<{
  totalPoolSize: number
  remainingCount: number
  masteredCount: number
  allMastered: boolean
} | null>(null)
const forceIncludeMasteredOnce = ref(false)
const poolDialogOpen = ref(false)
const poolDialogDirty = ref(false)
const markedMasteredFlashChar = ref<string | null>(null)
const activeArticleId = ref<string | null>(null)
const activeSegmentIndex = ref(0)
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
let markedFlashTimer: ReturnType<typeof setTimeout> | null = null

const tigerValidCharSet = computed(() => new Set(props.index.tigerByChar.keys()))

const activePoolInfo = computed(() => {
  if (settings.state.scheme !== 'tiger' || isArticleMode.value)
    return null
  const id = activePresetId.value ?? settings.state.presetId
  if (!id || id.startsWith('article:'))
    return null
  return getTigerPresetPool(id, props.index, tigerMastery.records, tigerMastery.rules)
})

const activePoolStats = computed(() => {
  if (!activePoolInfo.value)
    return null
  return tigerMastery.getPoolStats(activePoolInfo.value.pool)
})

const isPoolCompleteAndSkipped = computed(() => {
  return Boolean(
    settings.state.scheme === 'tiger'
    && !isArticleMode.value
    && drillMasteryMeta.value?.allMastered
    && !snapshot.value,
  )
})

const allArticles = computed(() => [
  ...articlesStore.customArticles,
  ...props.articles,
])

const activeArticle = computed<ArticleItem | null>(() => {
  if (!isArticleMode.value || !activeArticleId.value)
    return null
  return allArticles.value.find(item => item.id === activeArticleId.value) ?? null
})

const articleSegments = computed(() => {
  if (!activeArticle.value)
    return []
  return splitArticleIntoSegments(activeArticle.value.content)
})

const hasMultipleSegments = computed(() => articleSegments.value.length > 1)
const isSegmentedActive = computed(() => hasMultipleSegments.value && settings.state.articleSegmentMode === 'segment')
const hasNextSegment = computed(() => isSegmentedActive.value && activeSegmentIndex.value + 1 < articleSegments.value.length)
const isArticleLastSegmentFinished = computed(() => Boolean(isSegmentedActive.value && snapshot.value?.isFinished && !hasNextSegment.value))

const presetOptions = computed(() => {
  const options = getPresetOptions(settings.state.scheme, allArticles.value)
  return options.map((opt) => {
    if (!opt.isArticle)
      return opt
    const articleId = opt.id.slice('article:'.length)
    if (!articlesStore.isFavorite(articleId))
      return opt
    return {
      ...opt,
      label: `★ ${opt.label}`,
    }
  })
})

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
  hasRecordedMasteryCurrentRun.value = false
  lastRunBadge.value = null
  lastRunMasteryDelta.value = null
  lastRunZiranmaDelta.value = null
  markedMasteredFlashChar.value = null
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
  if (!snap || snap.completedCount === 0)
    return

  if (settings.state.scheme === 'tiger' && !hasRecordedMasteryCurrentRun.value) {
    hasRecordedMasteryCurrentRun.value = true
    lastRunMasteryDelta.value = tigerMastery.recordSession(
      snap.records,
      settings.state.hintMode,
      tigerValidCharSet.value,
    )
    if (activePoolInfo.value) {
      const stats = tigerMastery.getPoolStats(activePoolInfo.value.pool)
      drillMasteryMeta.value = {
        totalPoolSize: stats.total,
        remainingCount: stats.remaining,
        masteredCount: stats.mastered,
        allMastered: stats.remaining === 0,
      }
    }
  }
  else if (settings.state.scheme === 'ziranma' && !hasRecordedMasteryCurrentRun.value) {
    hasRecordedMasteryCurrentRun.value = true
    lastRunZiranmaDelta.value = ziranmaMastery.recordArticleSession(
      snap.records,
      props.index,
      settings.state.hintMode,
    )
  }

  const presetId = activePresetId.value
  if (isArticleMode.value && activeArticleId.value) {
    if (isSegmentedActive.value) {
      articlesStore.markSegmentCompleted(activeArticleId.value, activeSegmentIndex.value, articleSegments.value.length)
    }
    else if (articleSegments.value.length > 0) {
      articlesStore.markAllSegmentsCompleted(activeArticleId.value, articleSegments.value.length)
    }
  }

  if (!presetId || hasRecordedCurrentRun.value)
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

function loadNewDrill(overrideIncludeMastered = false): void {
  const validPreset = presetOptions.value.some(opt => opt.id === settings.state.presetId)
  if (!validPreset) {
    const fallback = presetOptions.value[0]?.id ?? 'article:freq-01'
    settings.state.presetId = fallback
  }
  const effectiveIncludeMastered = overrideIncludeMastered || forceIncludeMasteredOnce.value
  const drill = buildDrillText(
    settings.state.scheme,
    settings.state.presetId,
    settings.state.charCount,
    props.index,
    allArticles.value,
    settings.state.scheme === 'tiger'
      ? {
          masteryMap: tigerMastery.records,
          skipMastered: settings.state.skipMasteredChars && !effectiveIncludeMastered,
          masteryRules: tigerMastery.rules,
        }
      : undefined,
  )

  if (drill.totalPoolSize !== undefined) {
    drillMasteryMeta.value = {
      totalPoolSize: drill.totalPoolSize,
      remainingCount: drill.remainingCount ?? 0,
      masteredCount: drill.masteredCount ?? 0,
      allMastered: Boolean(drill.allMastered),
    }
  }
  else {
    drillMasteryMeta.value = null
  }

  if (settings.state.scheme === 'tiger' && !drill.isArticle && drill.allMastered && settings.state.skipMasteredChars && !effectiveIncludeMastered) {
    clearHesitateTimer()
    sessionRef.value = null
    snapshot.value = null
    currentText.value = ''
    currentTitle.value = drill.title
    isArticleMode.value = false
    activePresetId.value = settings.state.presetId
    inputValue.value = ''
    compositionText.value = ''
    isComposing.value = false
    lastRunBadge.value = null
    lastRunMasteryDelta.value = null
    return
  }

  if (drill.isArticle) {
    const resolvedId = settings.state.presetId.startsWith('article:')
      ? settings.state.presetId.slice('article:'.length)
      : (allArticles.value[0]?.id ?? null)
    const found = resolvedId
      ? allArticles.value.find(item => item.id === resolvedId)
      : undefined
    activeArticleId.value = found?.id ?? null

    if (found) {
      const segments = splitArticleIntoSegments(found.content)
      if (settings.state.articleSegmentMode === 'segment' && segments.length > 1) {
        const progress = articlesStore.getProgress(found.id)
        const completed = progress?.totalSegments === segments.length
          ? progress.completedSegments
          : []
        const nextIdx = getNextUnfinishedSegmentIndex(segments.length, completed)
        activeSegmentIndex.value = nextIdx
        const seg = segments[nextIdx]!
        startSession(seg.text, `${found.title} · 第 ${nextIdx + 1}/${segments.length} 段`, true, settings.state.presetId)
        return
      }
      activeSegmentIndex.value = 0
      startSession(normalizeArticleForTyping(found.content), found.title, true, settings.state.presetId)
      return
    }
  }
  else {
    activeArticleId.value = null
    activeSegmentIndex.value = 0
  }

  startSession(drill.text, drill.title, drill.isArticle, settings.state.presetId)
}

function goToArticleSegment(index: number): void {
  const article = activeArticle.value
  const segments = articleSegments.value
  if (!article || segments.length === 0)
    return
  const clamped = Math.max(0, Math.min(index, segments.length - 1))
  activeSegmentIndex.value = clamped
  articlesStore.setLastSegment(article.id, clamped, segments.length)
  if (settings.state.articleSegmentMode !== 'segment') {
    settings.state.articleSegmentMode = 'segment'
  }
  const seg = segments[clamped]!
  startSession(seg.text, `${article.title} · 第 ${clamped + 1}/${segments.length} 段`, true, settings.state.presetId)
}

function toggleArticleSegmentMode(): void {
  const article = activeArticle.value
  if (!article)
    return
  settings.state.articleSegmentMode = settings.state.articleSegmentMode === 'segment'
    ? 'full'
    : 'segment'
  const segments = articleSegments.value
  if (settings.state.articleSegmentMode === 'segment' && segments.length > 1) {
    const progress = articlesStore.getProgress(article.id)
    const completed = progress?.totalSegments === segments.length
      ? progress.completedSegments
      : []
    const nextIdx = getNextUnfinishedSegmentIndex(segments.length, completed)
    activeSegmentIndex.value = nextIdx
    const seg = segments[nextIdx]!
    startSession(seg.text, `${article.title} · 第 ${nextIdx + 1}/${segments.length} 段`, true, settings.state.presetId)
  }
  else {
    activeSegmentIndex.value = 0
    startSession(normalizeArticleForTyping(article.content), article.title, true, settings.state.presetId)
  }
}

function toggleSkipMastered(): void {
  settings.state.skipMasteredChars = !settings.state.skipMasteredChars
  forceIncludeMasteredOnce.value = false
  loadNewDrill()
}

function reviewFullPoolOnce(): void {
  forceIncludeMasteredOnce.value = true
  loadNewDrill(true)
}

function openPoolMasteryDialog(): void {
  if (!activePoolInfo.value)
    return
  poolDialogDirty.value = false
  poolDialogOpen.value = true
}

function onPoolDialogChanged(): void {
  poolDialogDirty.value = true
}

function onPoolDialogOpenChange(open: boolean): void {
  poolDialogOpen.value = open
  if (!open && poolDialogDirty.value) {
    poolDialogDirty.value = false
    if (!isActivelyTyping.value && settings.state.scheme === 'tiger' && !isArticleMode.value) {
      loadNewDrill()
    }
  }
}

function markCurrentCharMastered(): void {
  const ch = snapshot.value?.targetChar
  if (!ch || settings.state.scheme !== 'tiger')
    return
  tigerMastery.setManualState(ch, 'mastered')
  markedMasteredFlashChar.value = ch
  if (markedFlashTimer !== null)
    clearTimeout(markedFlashTimer)
  markedFlashTimer = setTimeout(() => {
    markedMasteredFlashChar.value = null
  }, 1500)
  focusInput()
}

function loadNextDrill(): void {
  if (hasNextSegment.value) {
    goToArticleSegment(activeSegmentIndex.value + 1)
    return
  }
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
  drillMasteryMeta.value = null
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
  if (poolDialogOpen.value)
    return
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
  if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey && !e.altKey) {
    if (isPoolCompleteAndSkipped.value) {
      e.preventDefault()
      if (nextTigerChunk.value)
        goToNextTigerChunk()
      else if (drillMasteryMeta.value && drillMasteryMeta.value.totalPoolSize > 0)
        reviewFullPoolOnce()
      return
    }
    if (snapshot.value?.isFinished) {
      e.preventDefault()
      loadNextDrill()
    }
  }
}

watch(() => settings.state.presetId, () => {
  forceIncludeMasteredOnce.value = false
  loadNewDrill()
})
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
  if (markedFlashTimer !== null)
    clearTimeout(markedFlashTimer)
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

        <div v-else-if="hasMultipleSegments" class="flex flex-wrap gap-1.5 items-center">
          <div
            v-if="isSegmentedActive"
            class="p-0.5 border rounded-lg bg-muted/40 flex gap-0.5 items-center"
          >
            <Button
              variant="ghost"
              size="icon"
              class="size-7"
              :disabled="activeSegmentIndex <= 0"
              title="上一段"
              @click="goToArticleSegment(activeSegmentIndex - 1)"
            >
              <ChevronLeft class="size-3.5" />
            </Button>
            <span class="text-xs px-1.5 tabular-nums">
              {{ activeSegmentIndex + 1 }} / {{ articleSegments.length }} 段
            </span>
            <Button
              variant="ghost"
              size="icon"
              class="size-7"
              :disabled="activeSegmentIndex + 1 >= articleSegments.length"
              title="下一段"
              @click="goToArticleSegment(activeSegmentIndex + 1)"
            >
              <ChevronRight class="size-3.5" />
            </Button>
          </div>
          <Button
            variant="outline"
            size="sm"
            class="text-xs h-8"
            @click="toggleArticleSegmentMode"
          >
            {{ settings.state.articleSegmentMode === 'segment' ? '自然分段' : '整篇连打' }}
          </Button>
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
          v-if="settings.state.scheme === 'tiger' && !isArticleMode"
          :variant="settings.state.skipMasteredChars ? 'secondary' : 'outline'"
          size="sm"
          class="text-xs h-8"
          title="开启后自动跳过已掌握的熟字，优先练薄弱字与未练字"
          @click="toggleSkipMastered"
        >
          {{ settings.state.skipMasteredChars ? '跳过熟字' : '包含熟字' }}
        </Button>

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

      <div class="flex flex-wrap gap-2 items-center">
        <button
          v-if="settings.state.scheme === 'tiger' && !isArticleMode && activePoolStats && activePoolStats.total > 0"
          type="button"
          class="text-xs text-muted-foreground px-2.5 py-1 border rounded-full bg-background flex gap-1.5 transition-colors items-center tabular-nums hover:text-foreground hover:border-primary/50"
          title="点击查看并管理本池熟字"
          @click="openPoolMasteryDialog"
        >
          <ListChecks class="text-primary size-3.5" />
          <span>已会 {{ activePoolStats.mastered }}/{{ activePoolStats.total }}</span>
          <span class="text-muted-foreground/70">· 剩 {{ activePoolStats.remaining }}</span>
        </button>

        <Badge variant="secondary" class="text-xs">
          {{ currentTitle }}
        </Badge>
      </div>
    </div>

    <!-- Thin progress line -->
    <div v-if="snapshot && !snapshot.isFinished" class="rounded-full bg-muted h-1 overflow-hidden">
      <div
        class="bg-primary h-full transition-all duration-150"
        :style="{ width: `${progressPercent}%` }"
      />
    </div>

    <!-- Empty / All-Mastered State Card -->
    <Card v-if="isPoolCompleteAndSkipped" class="border shadow-sm">
      <CardContent class="px-6 py-12 text-center flex flex-col gap-4 items-center">
        <div class="text-emerald-600 rounded-full bg-emerald-500/12 flex size-12 items-center justify-center dark:text-emerald-400">
          <CheckCircle2 class="size-6" />
        </div>
        <div class="flex flex-col gap-1.5">
          <h3 class="text-lg font-semibold">
            <template v-if="activePresetId === 'tiger-weak' && (drillMasteryMeta?.totalPoolSize ?? 0) === 0">
              目前没有累计薄弱生字
            </template>
            <template v-else>
              「{{ currentTitle }}」已全部掌握
            </template>
          </h3>
          <p class="text-sm text-muted-foreground max-w-md">
            <template v-if="activePresetId === 'tiger-weak' && (drillMasteryMeta?.totalPoolSize ?? 0) === 0">
              太棒了！你在练习中出错或思考超阈值的字会自动收录到这里。
            </template>
            <template v-else>
              本池 {{ drillMasteryMeta?.totalPoolSize ?? 0 }} 个字已全部标熟，已为你自动跳过。你可以直接进入下一包，或选择全量复习巩固。
            </template>
          </p>
        </div>
        <div class="mt-2 flex flex-wrap gap-3 items-center justify-center">
          <Button
            v-if="nextTigerChunk"
            @click="goToNextTigerChunk"
          >
            进入下一包：{{ nextTigerChunk.label }}
            <ArrowRight class="ml-1 size-3.5" />
          </Button>
          <Button
            v-if="activePresetId === 'tiger-weak' && (drillMasteryMeta?.totalPoolSize ?? 0) === 0"
            @click="settings.state.presetId = 'tiger-front-1'"
          >
            前往前 500 第 1 组
            <ArrowRight class="ml-1 size-3.5" />
          </Button>
          <Button
            v-if="(drillMasteryMeta?.totalPoolSize ?? 0) > 0"
            :variant="nextTigerChunk ? 'outline' : 'default'"
            @click="reviewFullPoolOnce"
          >
            全量复习本组（含熟字）
          </Button>
          <Button
            v-if="activePoolInfo && activePoolInfo.pool.length > 0"
            variant="outline"
            @click="openPoolMasteryDialog"
          >
            管理本池熟字
          </Button>
        </div>
      </CardContent>
    </Card>

    <!-- Main Follow-Typing Card -->
    <Card
      v-else-if="snapshot"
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

            <Button
              v-if="settings.state.scheme === 'tiger' && snapshot.targetChar"
              variant="ghost"
              size="sm"
              class="text-xs px-2 h-7"
              :class="markedMasteredFlashChar === snapshot.targetChar || tigerMastery.isMastered(snapshot.targetChar)
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-muted-foreground hover:text-foreground'"
              title="手动标熟该字，后续轮次自动跳过"
              @click.stop="markCurrentCharMastered"
            >
              <Check class="mr-0.5 size-3.5" />
              {{ markedMasteredFlashChar === snapshot.targetChar ? '已标熟' : (tigerMastery.isMastered(snapshot.targetChar) ? '熟字' : '标熟') }}
            </Button>

            <span
              v-if="settings.state.scheme === 'tiger' && settings.state.hintMode === 'full' && settings.state.skipMasteredChars"
              class="text-[11px] text-amber-600/90 dark:text-amber-400/90"
            >
              全显模式不自动标熟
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

          <div
            v-if="settings.state.scheme === 'tiger' && lastRunMasteryDelta"
            class="px-4 py-3 border rounded-xl bg-emerald-500/[0.04] flex flex-wrap gap-3 items-center justify-between"
          >
            <div class="text-xs text-muted-foreground flex flex-wrap gap-x-3 gap-y-1 items-center tabular-nums">
              <span v-if="lastRunMasteryDelta.newlyMastered.length > 0" class="text-emerald-700 font-medium dark:text-emerald-400">
                新标熟 +{{ lastRunMasteryDelta.newlyMastered.length }} 字
                <span class="text-muted-foreground font-normal">（{{ lastRunMasteryDelta.newlyMastered.slice(0, 8).join(' ') }}{{ lastRunMasteryDelta.newlyMastered.length > 8 ? '…' : '' }}）</span>
              </span>
              <span v-else-if="lastRunMasteryDelta.skippedAutoMasterBecauseFullHint" class="text-amber-600 dark:text-amber-400">
                全显模式下不自动标熟，切换「卡顿浮现」或「盲打」可自动剔除熟字
              </span>
              <span v-else>
                本轮暂无新标熟单字
              </span>
              <span v-if="lastRunMasteryDelta.demoted.length > 0" class="text-rose-600 dark:text-rose-400">
                回炉复习 {{ lastRunMasteryDelta.demoted.length }} 字
              </span>
              <span v-if="activePoolStats && activePoolStats.total > 0">
                本池剩余未会 <strong class="text-foreground">{{ activePoolStats.remaining }}</strong> / {{ activePoolStats.total }} 字
              </span>
            </div>

            <Button
              v-if="activePoolInfo && activePoolInfo.pool.length > 0"
              size="sm"
              variant="ghost"
              class="text-xs h-7"
              @click="openPoolMasteryDialog"
            >
              管理本池字表
            </Button>
          </div>

          <div
            v-if="settings.state.scheme === 'ziranma' && lastRunZiranmaDelta"
            class="px-4 py-3 border rounded-xl bg-emerald-500/[0.04] flex flex-wrap gap-3 items-center justify-between"
          >
            <div class="text-xs text-muted-foreground flex flex-wrap gap-x-3 gap-y-1 items-center tabular-nums">
              <span v-if="lastRunZiranmaDelta.newlyMastered.length > 0" class="text-emerald-700 font-medium dark:text-emerald-400">
                新标熟音节 +{{ lastRunZiranmaDelta.newlyMastered.length }}
                <span class="text-muted-foreground font-mono font-normal">（{{ lastRunZiranmaDelta.newlyMastered.slice(0, 8).join(' ') }}{{ lastRunZiranmaDelta.newlyMastered.length > 8 ? '…' : '' }}）</span>
              </span>
              <span v-else-if="lastRunZiranmaDelta.skippedAutoMasterBecauseFullHint" class="text-amber-600 dark:text-amber-400">
                全显模式下不自动标熟音节
              </span>
              <span v-else>
                本篇暂无新标熟音节
              </span>
              <span v-if="lastRunZiranmaDelta.weakFinalKeys.length > 0" class="text-rose-600 dark:text-rose-400">
                薄弱韵母键：{{ lastRunZiranmaDelta.weakFinalKeys.map(k => k.toUpperCase()).join(' ') }}
              </span>
              <span v-if="lastRunZiranmaDelta.weakSyllables.length > 0" class="text-rose-600 dark:text-rose-400">
                偏慢/错音节：{{ lastRunZiranmaDelta.weakSyllables.slice(0, 6).join(' ') }}
              </span>
              <span>
                累计已会 <strong class="text-foreground">{{ ziranmaMastery.summary.mastered }}</strong> 音节
              </span>
            </div>

            <Button
              size="sm"
              variant="ghost"
              class="text-xs h-7"
              @click="router.push('/drills')"
            >
              前往专项练薄弱音节
              <ArrowRight class="ml-1 size-3.5" />
            </Button>
          </div>

          <div
            v-if="isArticleLastSegmentFinished"
            class="text-xs text-emerald-700 px-4 py-2.5 border border-emerald-500/40 rounded-xl bg-emerald-500/[0.06] flex gap-2 items-center dark:text-emerald-400"
          >
            <CheckCircle2 class="shrink-0 size-4" />
            <span>全篇 {{ articleSegments.length }} 段已全部跟打完成！</span>
          </div>

          <div class="flex flex-wrap gap-3 items-center">
            <Button
              v-if="nextTigerChunk && activePoolStats && activePoolStats.remaining === 0"
              @click="goToNextTigerChunk"
            >
              进入下一包：{{ nextTigerChunk.label }}
              <ArrowRight class="ml-1 size-3.5" />
            </Button>
            <Button
              :variant="nextTigerChunk && activePoolStats && activePoolStats.remaining === 0 ? 'outline' : 'default'"
              @click="loadNextDrill"
            >
              <template v-if="hasNextSegment">
                下一段（第 {{ activeSegmentIndex + 2 }}/{{ articleSegments.length }} 段 · Enter）
              </template>
              <template v-else>
                {{ isArticleMode ? '下一篇文章 (Enter)' : '再来一组 (Enter)' }}
              </template>
            </Button>
            <Button
              v-if="nextTigerChunk && !(activePoolStats && activePoolStats.remaining === 0)"
              variant="secondary"
              @click="goToNextTigerChunk"
            >
              进入下一包：{{ nextTigerChunk.label }}
              <ArrowRight class="ml-1 size-3.5" />
            </Button>
            <Button
              v-if="isArticleLastSegmentFinished"
              variant="outline"
              @click="goToArticleSegment(0)"
            >
              从第 1 段重打
            </Button>
            <Button
              v-if="settings.state.scheme === 'tiger' && snapshot.weakChars.length > 0"
              variant="outline"
              @click="practiceWeakChars"
            >
              专练本轮错/慢字
            </Button>
            <Button variant="outline" @click="restartCurrent">
              {{ isSegmentedActive ? '重打本段' : (isArticleMode ? '重打本篇' : '重打本组') }}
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

    <TigerPoolMasteryDialog
      v-if="activePoolInfo"
      :open="poolDialogOpen"
      :title="activePoolInfo.title"
      :pool="activePoolInfo.pool"
      :index="index"
      @update:open="onPoolDialogOpenChange"
      @changed="onPoolDialogChanged"
    />
  </div>
</template>
