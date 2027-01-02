<script setup lang="ts">
import type { DictionaryIndex } from '@/engine/dictionary'
import type { TigerRunMasteryDelta } from '@/engine/tiger-mastery'
import type { ArticleItem, ArticleMeta, PracticeMode } from '@/engine/types'
import type { HintMode, TypingSession, TypingSnapshot } from '@/engine/typing-session'
import {
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  ListChecks,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Volume2,
  VolumeX,
} from '@lucide/vue'
import PresetPickerDialog from '@/components/PresetPickerDialog.vue'
import RadicalGlyph from '@/components/RadicalGlyph.vue'
import TigerPoolMasteryDialog from '@/components/TigerPoolMasteryDialog.vue'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { usePracticeShortcuts } from '@/composables/usePracticeShortcuts'
import {
  DEFAULT_ARTICLE_PRESET_ID,
  getNextUnfinishedSegmentIndex,
  normalizeArticleForTyping,
  splitArticleIntoSegments,
} from '@/engine/articles'
import { loadArticleContent } from '@/engine/dictionary'
import { DRILL_MASTERY_TARGET, isDrillMastered } from '@/engine/progress'
import {
  buildDrillText,
  getNextTigerChunkPresetId,
  getPresetOptions,
  getTigerPresetPool,
  getTigerPresetPoolSize,
  MODE_META,
} from '@/engine/scheme'
import { PRACTICE_MODES } from '@/engine/types'
import { createTypingSession } from '@/engine/typing-session'
import { pinyinToZiranma } from '@/engine/ziranma'
import { matchesShortcut, SHORTCUTS } from '@/lib/shortcuts'
import { playCommitSound, playErrorSound, playKeyClick } from '@/lib/sound'
import { useDrillProgressStore } from '@/stores/drill-progress'
import { useTigerMasteryStore } from '@/stores/tiger-mastery'

const props = defineProps<{
  index: DictionaryIndex
  articles: ArticleMeta[]
}>()

const settings = useSettingsStore()
const articlesStore = useArticlesStore()
const drillProgress = useDrillProgressStore()
const tigerMastery = useTigerMasteryStore()

const HINT_OPTIONS = computed<Array<{ id: HintMode, label: string }>>(() => [
  { id: 'full', label: '全显' },
  {
    id: 'structure',
    label: settings.state.mode === 'shape'
      ? '仅拆解'
      : (settings.state.mode === 'ziranma'
          ? '仅首键'
          : '首字母'),
  },
  { id: 'hesitate', label: '卡顿浮现' },
  { id: 'blind', label: '盲打' },
])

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
const drillMasteryMeta = ref<{
  totalPoolSize: number
  remainingCount: number
  masteredCount: number
  allMastered: boolean
} | null>(null)
const forceIncludeMasteredOnce = ref(false)
const poolDialogOpen = ref(false)
const poolDialogDirty = ref(false)
const presetPickerOpen = ref(false)
const presetPickerFocusSearch = ref(false)
const markedMasteredFlashChar = ref<string | null>(null)
const activeArticleId = ref<string | null>(null)
const activeArticleContent = ref('')
const activeSegmentIndex = ref(0)
let articleLoadSeq = 0
const inputValue = ref('')
const isComposing = ref(false)
const compositionText = ref('')
const isInputFocused = ref(false)
const errorFlash = ref(false)
const hintRevealedByHesitate = ref(false)
const optionsOpen = ref(false)
const optionsContainerRef = useTemplateRef<HTMLElement>('optionsContainerRef')
const imeInputRef = useTemplateRef<HTMLInputElement>('imeInputRef')
const activeCharRef = ref<HTMLElement | null>(null)

onClickOutside(optionsContainerRef, () => {
  optionsOpen.value = false
})

let hesitateTimer: ReturnType<typeof setTimeout> | null = null
let tickTimer: ReturnType<typeof setInterval> | null = null
let markedFlashTimer: ReturnType<typeof setTimeout> | null = null

const tigerValidCharSet = computed(() => new Set(props.index.tigerByChar.keys()))

const activePoolInfo = computed(() => {
  if (settings.state.mode !== 'shape' || isArticleMode.value)
    return null
  const id = activePresetId.value ?? settings.activePresetId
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
    settings.state.mode === 'shape'
    && !isArticleMode.value
    && drillMasteryMeta.value?.allMastered
    && !snapshot.value,
  )
})

const allArticles = computed<Array<ArticleMeta | ArticleItem>>(() => [
  ...articlesStore.customArticles,
  ...props.articles,
])

const activeArticle = computed<ArticleMeta | ArticleItem | null>(() => {
  if (!isArticleMode.value || !activeArticleId.value)
    return null
  return allArticles.value.find(item => item.id === activeArticleId.value) ?? null
})

const articleSegments = computed(() => {
  if (!activeArticleContent.value)
    return []
  return splitArticleIntoSegments(activeArticleContent.value)
})

const hasMultipleSegments = computed(() => articleSegments.value.length > 1)
const isSegmentedActive = computed(() => hasMultipleSegments.value && settings.state.articleSegmentMode === 'segment')
const hasNextSegment = computed(() => isSegmentedActive.value && activeSegmentIndex.value + 1 < articleSegments.value.length)
const isArticleLastSegmentFinished = computed(() => Boolean(isSegmentedActive.value && snapshot.value?.isFinished && !hasNextSegment.value))

const presetOptions = computed(() => {
  const options = getPresetOptions(settings.state.mode, allArticles.value)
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

const activePresetLabel = computed(() => {
  return presetOptions.value.find(opt => opt.id === settings.activePresetId)?.label
    ?? (currentTitle.value || '选择练习内容')
})

const nextTigerChunk = computed(() => {
  if (settings.state.mode !== 'shape' || !activePresetId.value)
    return null
  return getNextTigerChunkPresetId(activePresetId.value)
})

const isActivelyTyping = computed(() => {
  return Boolean(snapshot.value && snapshot.value.elapsedMs > 0 && !snapshot.value.isFinished)
})

const shouldDimChrome = computed(() => settings.state.zenMode && isActivelyTyping.value)

const textSizeClass = computed(() => {
  if (settings.state.fontSize === 'md')
    return 'text-xl leading-[2.1] tracking-[0.04em] sm:text-2xl sm:leading-[2.15] sm:tracking-[0.05em]'
  if (settings.state.fontSize === 'xl')
    return 'text-[28px] leading-[2.2] tracking-[0.06em] sm:text-[36px]'
  return 'text-2xl leading-[2.15] tracking-[0.05em] sm:text-[30px] sm:tracking-[0.06em]'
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

const showInlineZiranmaCodes = computed(() => {
  return settings.state.mode === 'ziranma' && settings.state.hintMode === 'full'
})

function getInlineZiranmaCode(char: string, isPunctuation: boolean): string {
  if (isPunctuation)
    return ''
  const py = props.index.pinyinByChar.get(char)?.pinyins[0]
  if (!py)
    return ''
  return pinyinToZiranma(py).primary
}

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
  markedMasteredFlashChar.value = null
  inputValue.value = ''
  compositionText.value = ''
  isComposing.value = false
  errorFlash.value = false
  sessionRef.value = createTypingSession(text, props.index, {
    mode: settings.state.mode,
    skipPunctuation: settings.state.skipPunctuation,
    fastThresholdMs: settings.state.mode === 'shape'
      ? settings.state.tigerFastThresholdMs
      : 1500,
  })
  syncSnapshot()
  scheduleHesitateHint()
  focusInput()
}

function recordFinishedRunIfNeeded(): void {
  const snap = snapshot.value
  if (!snap || snap.completedCount === 0)
    return

  if (settings.state.mode === 'shape' && !hasRecordedMasteryCurrentRun.value) {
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
  const poolSize = settings.state.mode === 'shape'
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
  const reqSeq = ++articleLoadSeq
  const validPreset = presetOptions.value.some(opt => opt.id === settings.activePresetId)
  if (!validPreset) {
    const fallback = settings.state.mode !== 'shape'
      ? (presetOptions.value.find(opt => opt.id === DEFAULT_ARTICLE_PRESET_ID)?.id ?? presetOptions.value[0]?.id ?? DEFAULT_ARTICLE_PRESET_ID)
      : (presetOptions.value[0]?.id ?? DEFAULT_ARTICLE_PRESET_ID)
    settings.activePresetId = fallback
  }
  const requestedPresetId = settings.activePresetId
  const effectiveIncludeMastered = overrideIncludeMastered || forceIncludeMasteredOnce.value
  const drill = buildDrillText(
    settings.state.mode,
    requestedPresetId,
    settings.state.charCount,
    props.index,
    allArticles.value.map(item => ({ id: item.id, title: item.title })),
    settings.state.mode === 'shape'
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

  if (settings.state.mode === 'shape' && !drill.isArticle && drill.allMastered && settings.state.skipMasteredChars && !effectiveIncludeMastered) {
    clearHesitateTimer()
    sessionRef.value = null
    snapshot.value = null
    currentText.value = ''
    currentTitle.value = drill.title
    isArticleMode.value = false
    activeArticleId.value = null
    activeArticleContent.value = ''
    activePresetId.value = requestedPresetId
    inputValue.value = ''
    compositionText.value = ''
    isComposing.value = false
    lastRunBadge.value = null
    lastRunMasteryDelta.value = null
    return
  }

  if (drill.isArticle) {
    const resolvedId = requestedPresetId.startsWith('article:')
      ? requestedPresetId.slice('article:'.length)
      : (allArticles.value[0]?.id ?? null)
    const found = resolvedId
      ? allArticles.value.find(item => item.id === resolvedId)
      : undefined
    activeArticleId.value = found?.id ?? null

    if (found) {
      void loadArticleContent(found).then((rawContent) => {
        if (reqSeq !== articleLoadSeq)
          return
        const content = rawContent || '我们每天都在和文字打交道，保持节奏，稳就是快。'
        activeArticleContent.value = content
        const segments = splitArticleIntoSegments(content)
        if (settings.state.articleSegmentMode === 'segment' && segments.length > 1) {
          const progress = articlesStore.getProgress(found.id)
          const completed = progress?.totalSegments === segments.length
            ? progress.completedSegments
            : []
          const nextIdx = getNextUnfinishedSegmentIndex(segments.length, completed)
          activeSegmentIndex.value = nextIdx
          const seg = segments[nextIdx]!
          startSession(seg.text, `${found.title} · 第 ${nextIdx + 1}/${segments.length} 段`, true, requestedPresetId)
          return
        }
        activeSegmentIndex.value = 0
        startSession(normalizeArticleForTyping(content), found.title, true, requestedPresetId)
      })
      return
    }
  }
  else {
    activeArticleId.value = null
    activeArticleContent.value = ''
    activeSegmentIndex.value = 0
  }

  startSession(drill.text, drill.title, drill.isArticle, requestedPresetId)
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
  startSession(seg.text, `${article.title} · 第 ${clamped + 1}/${segments.length} 段`, true, settings.activePresetId)
}

function toggleArticleSegmentMode(): void {
  const article = activeArticle.value
  if (!article || !activeArticleContent.value)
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
    startSession(seg.text, `${article.title} · 第 ${nextIdx + 1}/${segments.length} 段`, true, settings.activePresetId)
  }
  else {
    activeSegmentIndex.value = 0
    startSession(normalizeArticleForTyping(activeArticleContent.value), article.title, true, settings.activePresetId)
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

function openPresetPicker(focusSearch = false): void {
  presetPickerFocusSearch.value = focusSearch
  presetPickerOpen.value = true
}

function onPresetSelected(presetId: string): void {
  const unchanged = settings.activePresetId === presetId
  settings.activePresetId = presetId
  presetPickerOpen.value = false
  if (unchanged)
    focusInput()
}

function onPresetPickerOpenChange(open: boolean): void {
  presetPickerOpen.value = open
  if (!open)
    focusInput()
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
    if (!isActivelyTyping.value && settings.state.mode === 'shape' && !isArticleMode.value) {
      loadNewDrill()
    }
  }
}

function markCurrentCharMastered(): void {
  const ch = snapshot.value?.targetChar
  if (!ch || settings.state.mode !== 'shape')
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
    const currentId = settings.activePresetId.startsWith('article:')
      ? settings.activePresetId.slice('article:'.length)
      : ''
    const idx = allArticles.value.findIndex(item => item.id === currentId)
    const nextArticle = allArticles.value[(idx + 1) % allArticles.value.length]!
    const nextPresetId = `article:${nextArticle.id}`
    if (settings.activePresetId !== nextPresetId) {
      settings.activePresetId = nextPresetId
      return
    }
  }
  loadNewDrill()
}

function goToNextTigerChunk(): void {
  if (!nextTigerChunk.value)
    return
  settings.state.shapePresetId = nextTigerChunk.value.id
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

function switchMode(mode: PracticeMode): void {
  if (settings.state.mode === mode)
    return
  settings.state.mode = mode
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
  clearHesitateTimer()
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
    return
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
  if (nextCursor !== prevCursor && !snapshot.value?.hasErrors)
    scheduleHesitateHint()
}

function onInputKeydown(e: KeyboardEvent): void {
  if (matchesShortcut(e, 'restart') || matchesShortcut(e, 'nextGroup'))
    return
  if (!sessionRef.value)
    return
  sessionRef.value.recordKeydown(e.key, performance.now(), {
    code: e.code,
    isComposing: e.isComposing || isComposing.value,
    hasModifier: e.ctrlKey || e.metaKey || e.altKey,
  })
  if (settings.state.keySound && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey)
    playKeyClick()
  syncSnapshot()
}

function onCompositionStart(): void {
  isComposing.value = true
  compositionText.value = ''
  sessionRef.value?.recordCompositionStart()
}

function onCompositionUpdate(e: CompositionEvent): void {
  compositionText.value = e.data ?? ''
  sessionRef.value?.recordCompositionUpdate(e.data ?? '')
  syncSnapshot()
}

function onCompositionEnd(e: CompositionEvent): void {
  isComposing.value = false
  compositionText.value = ''
  const data = e.data ?? ''
  sessionRef.value?.recordCompositionEnd(data)
  if (!data)
    syncSnapshot()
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

usePracticeShortcuts({
  ignoreEditable: false,
  enabled: () => !poolDialogOpen.value && !presetPickerOpen.value,
  onEscape: () => {
    if (!optionsOpen.value)
      return false
    optionsOpen.value = false
    return true
  },
  onQuickPick: () => {
    if (poolDialogOpen.value)
      return false
    openPresetPicker(true)
    return true
  },
  onRestart: () => restartCurrent(),
  onNextGroup: () => loadNextDrill(),
  onNextStep: () => {
    if (isPoolCompleteAndSkipped.value) {
      if (nextTigerChunk.value)
        goToNextTigerChunk()
      else if (drillMasteryMeta.value && drillMasteryMeta.value.totalPoolSize > 0)
        reviewFullPoolOnce()
      return true
    }
    if (snapshot.value?.isFinished) {
      loadNextDrill()
      return true
    }
    return false
  },
})

watch([
  () => settings.state.mode,
  () => settings.activePresetId,
], () => {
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
  tickTimer = setInterval(() => {
    if (isActivelyTyping.value)
      syncSnapshot()
  }, 200)
})

onUnmounted(() => {
  clearHesitateTimer()
  if (markedFlashTimer !== null)
    clearTimeout(markedFlashTimer)
  if (tickTimer !== null)
    clearInterval(tickTimer)
})
</script>

<template>
  <div class="flex flex-col gap-3.5 sm:gap-5">
    <!-- Compact Top Control Bar (Single row on Mobile) -->
    <div
      class="flex flex-col gap-2 transition-opacity duration-200"
      :class="shouldDimChrome ? 'opacity-25 hover:opacity-100' : 'opacity-100'"
    >
      <div class="flex gap-2 items-center justify-between">
        <!-- Left: Mode switch + Content selector -->
        <div class="flex flex-1 gap-2 min-w-0 items-center">
          <div class="p-0.5 border border-border/80 rounded-full bg-muted/65 flex shrink-0 gap-0.5 items-center">
            <button
              v-for="id in PRACTICE_MODES"
              :key="id"
              type="button"
              class="text-xs font-medium px-2.5 py-1.5 rounded-full transition-all sm:text-sm sm:px-3.5"
              :class="settings.state.mode === id
                ? 'bg-background text-foreground shadow-xs keycap-chip border-border/70'
                : 'text-muted-foreground hover:text-foreground'"
              @click="switchMode(id)"
            >
              {{ MODE_META[id].shortLabel }}
            </button>
          </div>

          <button
            type="button"
            class="keycap-press text-xs px-3 border rounded-full bg-card flex flex-1 gap-2 h-9 max-w-full min-w-0 transition-colors items-center justify-between sm:text-sm hover:border-primary/50 sm:flex-none sm:w-64"
            :title="`点击切换练习内容 (${SHORTCUTS.quickPick.label})`"
            @click="openPresetPicker(false)"
          >
            <span class="truncate">{{ activePresetLabel }}</span>
            <span class="flex shrink-0 gap-1.5 items-center">
              <kbd class="text-[10px] text-muted-foreground font-mono px-1.5 py-0.5 border border-border/70 rounded bg-muted/60 hidden sm:inline">{{ SHORTCUTS.quickPick.shortLabel }}</kbd>
              <ChevronDown class="text-muted-foreground size-3.5" />
            </span>
          </button>
        </div>

        <!-- Right: Desktop quick hint pills + unified Options popover -->
        <div class="flex shrink-0 gap-1.5 items-center">
          <div class="p-0.5 border border-border/80 rounded-full bg-muted/65 gap-0.5 hidden items-center lg:flex">
            <button
              v-for="opt in HINT_OPTIONS"
              :key="opt.id"
              type="button"
              class="text-xs px-2.5 py-1 rounded-full transition-colors"
              :class="settings.state.hintMode === opt.id
                ? 'bg-background text-foreground font-medium shadow-xs'
                : 'text-muted-foreground hover:text-foreground'"
              @click="settings.state.hintMode = opt.id"
            >
              {{ opt.label }}
            </button>
          </div>

          <div
            v-if="!isArticleMode"
            class="p-0.5 border border-border/80 rounded-full bg-muted/65 gap-0.5 hidden items-center lg:flex"
          >
            <button
              v-for="n in CHAR_COUNTS"
              :key="n"
              type="button"
              class="text-xs px-2 py-1 rounded-full transition-colors tabular-nums"
              :class="settings.state.charCount === n
                ? 'bg-background text-foreground font-medium shadow-xs'
                : 'text-muted-foreground hover:text-foreground'"
              @click="settings.state.charCount = n"
            >
              {{ n }}
            </button>
          </div>

          <div ref="optionsContainerRef" class="relative">
            <Button
              variant="outline"
              size="sm"
              class="keycap-press px-3 rounded-full bg-card h-9"
              :class="optionsOpen ? 'border-primary/60 text-primary' : ''"
              aria-label="练习选项"
              @click="optionsOpen = !optionsOpen"
            >
              <SlidersHorizontal class="size-3.5" />
              <span class="text-xs hidden sm:inline">选项</span>
            </Button>

            <!-- Collapsible Options Popover -->
            <div
              v-if="optionsOpen"
              class="p-4 border border-border rounded-2xl bg-popover flex flex-col gap-3.5 w-[min(19rem,calc(100vw-1.75rem))] shadow-xl right-0 top-11 absolute z-40"
            >
              <div class="flex flex-col gap-1.5">
                <span class="text-[11px] text-muted-foreground font-medium">提示档位</span>
                <div class="gap-1.5 grid grid-cols-2">
                  <button
                    v-for="opt in HINT_OPTIONS"
                    :key="`pop-${opt.id}`"
                    type="button"
                    class="text-xs px-2.5 py-2 border rounded-lg transition-colors"
                    :class="settings.state.hintMode === opt.id
                      ? 'border-primary/60 bg-primary/10 text-primary font-medium'
                      : 'bg-background text-muted-foreground hover:text-foreground'"
                    @click="settings.state.hintMode = opt.id"
                  >
                    {{ opt.label }}
                  </button>
                </div>
              </div>

              <div v-if="!isArticleMode" class="flex flex-col gap-1.5">
                <span class="text-[11px] text-muted-foreground font-medium">每轮字数</span>
                <div class="gap-1.5 grid grid-cols-4">
                  <button
                    v-for="n in CHAR_COUNTS"
                    :key="`pop-${n}`"
                    type="button"
                    class="text-xs py-1.5 border rounded-lg transition-colors tabular-nums"
                    :class="settings.state.charCount === n
                      ? 'border-primary/60 bg-primary/10 text-primary font-medium'
                      : 'bg-background text-muted-foreground hover:text-foreground'"
                    @click="settings.state.charCount = n"
                  >
                    {{ n }}
                  </button>
                </div>
              </div>

              <div v-if="hasMultipleSegments" class="flex items-center justify-between">
                <span class="text-xs font-medium">文章模式</span>
                <Button
                  variant="outline"
                  size="sm"
                  class="text-xs rounded-lg h-7"
                  @click="toggleArticleSegmentMode"
                >
                  {{ settings.state.articleSegmentMode === 'segment' ? '自然分段' : '整篇连打' }}
                </Button>
              </div>

              <div class="pt-2.5 border-t flex flex-col gap-2">
                <div
                  v-if="settings.state.mode === 'shape' && !isArticleMode"
                  class="flex items-center justify-between"
                >
                  <span class="text-xs">跳过已会熟字</span>
                  <Button
                    :variant="settings.state.skipMasteredChars ? 'default' : 'outline'"
                    size="sm"
                    class="text-xs px-2.5 rounded-lg h-7"
                    @click="toggleSkipMastered"
                  >
                    {{ settings.state.skipMasteredChars ? '已开启' : '已关闭' }}
                  </Button>
                </div>

                <div class="flex items-center justify-between">
                  <span class="text-xs">忽略标点符号</span>
                  <Button
                    :variant="settings.state.skipPunctuation ? 'default' : 'outline'"
                    size="sm"
                    class="text-xs px-2.5 rounded-lg h-7"
                    @click="settings.state.skipPunctuation = !settings.state.skipPunctuation"
                  >
                    {{ settings.state.skipPunctuation ? '已开启' : '已关闭' }}
                  </Button>
                </div>

                <div class="flex items-center justify-between">
                  <span class="text-xs flex gap-1.5 items-center">
                    <Volume2 v-if="settings.state.keySound" class="text-primary size-3.5" />
                    <VolumeX v-else class="text-muted-foreground size-3.5" />
                    按键音效
                  </span>
                  <Button
                    :variant="settings.state.keySound ? 'default' : 'outline'"
                    size="sm"
                    class="text-xs px-2.5 rounded-lg h-7"
                    @click="settings.state.keySound = !settings.state.keySound"
                  >
                    {{ settings.state.keySound ? '已开启' : '已关闭' }}
                  </Button>
                </div>

                <div class="flex items-center justify-between">
                  <span class="text-xs flex gap-1.5 items-center">
                    <Eye class="size-3.5" :class="settings.state.zenMode ? 'text-primary' : 'text-muted-foreground'" />
                    专注禅模式
                  </span>
                  <Button
                    :variant="settings.state.zenMode ? 'default' : 'outline'"
                    size="sm"
                    class="text-xs px-2.5 rounded-lg h-7"
                    @click="settings.state.zenMode = !settings.state.zenMode"
                  >
                    {{ settings.state.zenMode ? '已开启' : '已关闭' }}
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Compact segment pager when reading multi-segment article -->
      <div v-if="hasMultipleSegments && isSegmentedActive" class="flex gap-2 items-center justify-between">
        <div class="p-0.5 border border-border/70 rounded-full bg-card flex gap-0.5 items-center">
          <Button
            variant="ghost"
            size="icon"
            class="rounded-full size-7"
            :disabled="activeSegmentIndex <= 0"
            title="上一段"
            @click="goToArticleSegment(activeSegmentIndex - 1)"
          >
            <ChevronLeft class="size-3.5" />
          </Button>
          <span class="text-xs px-2 tabular-nums">
            第 {{ activeSegmentIndex + 1 }} / {{ articleSegments.length }} 段
          </span>
          <Button
            variant="ghost"
            size="icon"
            class="rounded-full size-7"
            :disabled="activeSegmentIndex + 1 >= articleSegments.length"
            title="下一段"
            @click="goToArticleSegment(activeSegmentIndex + 1)"
          >
            <ChevronRight class="size-3.5" />
          </Button>
        </div>

        <button
          type="button"
          class="text-xs text-muted-foreground transition-colors hover:text-foreground"
          @click="toggleArticleSegmentMode"
        >
          切换整篇连打
        </button>
      </div>
    </div>

    <!-- Live Metrics Bar: Desktop spacious & Mobile ultra-compact -->
    <div v-if="snapshot" class="px-0.5">
      <!-- Mobile single-line telemetry -->
      <div class="flex gap-2 items-center justify-between sm:hidden">
        <div class="flex gap-3 min-w-0 items-baseline tabular-nums">
          <span class="text-sm text-primary font-semibold">
            {{ snapshot.cpm }}<span class="text-[10px] text-muted-foreground font-normal ml-0.5">字/分</span>
          </span>
          <span class="text-xs font-medium">{{ snapshot.accuracy }}%</span>
          <span class="text-xs text-muted-foreground">
            {{ snapshot.completedCount }}/{{ snapshot.totalTypableCount }}
          </span>
          <span class="text-xs text-muted-foreground">{{ formatElapsed }}</span>
        </div>

        <button
          v-if="settings.state.mode === 'shape' && !isArticleMode && activePoolStats && activePoolStats.total > 0"
          type="button"
          class="text-[11px] text-muted-foreground px-2 py-0.5 border rounded-full bg-card flex shrink-0 gap-1 items-center tabular-nums"
          @click="openPoolMasteryDialog"
        >
          <ListChecks class="text-primary size-3" />
          <span>{{ activePoolStats.mastered }}/{{ activePoolStats.total }}</span>
        </button>
      </div>

      <!-- Desktop telemetry -->
      <div class="gap-4 hidden items-baseline justify-between sm:flex">
        <div class="flex flex-wrap gap-6 items-baseline">
          <div class="flex gap-1.5 items-baseline">
            <span class="text-3xl text-primary tracking-tight font-semibold tabular-nums">{{ snapshot.cpm }}</span>
            <span class="text-xs text-muted-foreground">字/分</span>
          </div>
          <div class="flex gap-1 items-baseline">
            <span class="text-lg font-medium tabular-nums">{{ snapshot.kps }}</span>
            <span class="text-xs text-muted-foreground">击键/秒</span>
          </div>
          <div class="flex gap-1 items-baseline">
            <span class="text-lg font-medium tabular-nums">{{ snapshot.avgCodeLength }}</span>
            <span class="text-xs text-muted-foreground">码长</span>
          </div>
          <div class="flex gap-1 items-baseline">
            <span class="text-lg font-medium tabular-nums">{{ snapshot.accuracy }}%</span>
            <span class="text-xs text-muted-foreground">准确率</span>
          </div>
          <div class="flex gap-1 items-baseline">
            <span class="text-lg font-medium tabular-nums">{{ snapshot.backspaceCount }}</span>
            <span class="text-xs text-muted-foreground">回改</span>
          </div>
          <span class="text-xs text-muted-foreground tabular-nums">
            {{ snapshot.completedCount }} / {{ snapshot.totalTypableCount }} · {{ formatElapsed }}
          </span>
        </div>

        <div class="flex flex-wrap gap-2 items-center">
          <button
            v-if="settings.state.mode === 'shape' && !isArticleMode && activePoolStats && activePoolStats.total > 0"
            type="button"
            class="keycap-press text-xs text-muted-foreground px-2.5 py-1 border rounded-full bg-card flex gap-1.5 transition-colors items-center tabular-nums hover:text-foreground hover:border-primary/50"
            title="点击查看并管理本池熟字"
            @click="openPoolMasteryDialog"
          >
            <ListChecks class="text-primary size-3.5" />
            <span>已会 {{ activePoolStats.mastered }}/{{ activePoolStats.total }}</span>
            <span class="text-muted-foreground/70">· 剩 {{ activePoolStats.remaining }}</span>
          </button>

          <Badge variant="secondary" class="text-xs font-normal rounded-full">
            {{ currentTitle }}
          </Badge>
        </div>
      </div>
    </div>

    <!-- Empty / All-Mastered State Card -->
    <div v-if="isPoolCompleteAndSkipped" class="typing-stage-surface border rounded-2xl">
      <div class="px-5 py-12 text-center flex flex-col gap-4 items-center sm:px-8 sm:py-16">
        <div class="text-emerald-600 rounded-full bg-emerald-500/12 flex size-12 items-center justify-center dark:text-emerald-400">
          <CheckCircle2 class="size-6" />
        </div>
        <div class="flex flex-col gap-1.5">
          <h3 class="text-lg font-semibold">
            <template v-if="activePresetId === 'tiger-weak' && (drillMasteryMeta?.totalPoolSize ?? 0) === 0">
              暂无薄弱字
            </template>
            <template v-else>
              「{{ currentTitle }}」已标熟
            </template>
          </h3>
          <p v-if="!(activePresetId === 'tiger-weak' && (drillMasteryMeta?.totalPoolSize ?? 0) === 0)" class="text-sm text-muted-foreground">
            本池 {{ drillMasteryMeta?.totalPoolSize ?? 0 }} 字
          </p>
        </div>
        <div class="mt-2 flex flex-wrap gap-2.5 items-center justify-center">
          <Button
            v-if="nextTigerChunk"
            class="keycap-press"
            @click="goToNextTigerChunk"
          >
            进入下一包：{{ nextTigerChunk.label }}
            <ArrowRight class="ml-1 size-3.5" />
          </Button>
          <Button
            v-if="activePresetId === 'tiger-weak' && (drillMasteryMeta?.totalPoolSize ?? 0) === 0"
            class="keycap-press"
            @click="settings.state.shapePresetId = 'tiger-front-1'"
          >
            前往前 500 第 1 组
            <ArrowRight class="ml-1 size-3.5" />
          </Button>
          <Button
            v-if="(drillMasteryMeta?.totalPoolSize ?? 0) > 0"
            :variant="nextTigerChunk ? 'outline' : 'default'"
            class="keycap-press"
            @click="reviewFullPoolOnce"
          >
            全量复习本组（含熟字）
          </Button>
          <Button
            v-if="activePoolInfo && activePoolInfo.pool.length > 0"
            variant="outline"
            class="keycap-press"
            @click="openPoolMasteryDialog"
          >
            管理本池熟字
          </Button>
        </div>
      </div>
    </div>

    <!-- Main Immersive Follow-Typing Stage -->
    <div
      v-else-if="snapshot"
      class="typing-stage-surface border rounded-2xl transition-colors overflow-hidden"
      :class="errorFlash ? 'border-destructive/70' : ''"
      @click="focusInput"
    >
      <!-- Integrated 2px Progress Line -->
      <div class="bg-muted/60 h-[3px] w-full overflow-hidden">
        <div
          class="bg-primary h-full transition-all duration-150"
          :style="{ width: `${snapshot.isFinished ? 100 : progressPercent}%` }"
        />
      </div>

      <!-- Fixed-height Reference Hint Header -->
      <div class="px-4 py-2.5 border-b border-border/70 bg-muted/20 flex flex-wrap gap-2 min-h-[3.25rem] items-center justify-between sm:px-6 sm:py-3">
        <div class="flex flex-wrap gap-2 min-h-8 items-center">
          <template v-if="snapshot.targetHint && !snapshot.isFinished">
            <span class="keycap-chip text-lg leading-none font-semibold px-2.5 py-1.5 rounded-lg">
              {{ snapshot.targetChar }}
            </span>

            <Button
              v-if="settings.state.mode === 'shape' && snapshot.targetChar"
              variant="ghost"
              size="sm"
              class="text-xs px-2 rounded-lg h-7"
              :class="markedMasteredFlashChar === snapshot.targetChar || tigerMastery.isMastered(snapshot.targetChar)
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-muted-foreground hover:text-foreground'"
              title="手动标熟该字，后续轮次自动跳过"
              @click.stop="markCurrentCharMastered"
            >
              <Check class="mr-0.5 size-3.5" />
              {{ markedMasteredFlashChar === snapshot.targetChar ? '已标熟' : (tigerMastery.isMastered(snapshot.targetChar) ? '熟字' : '标熟') }}
            </Button>

            <template v-if="showHintBody">
              <template v-if="settings.state.mode === 'shape'">
                <RadicalGlyph
                  v-if="snapshot.targetHint.tigerRoots"
                  :glyph="snapshot.targetHint.tigerRoots"
                  class="text-sm text-foreground/90 tracking-wide"
                />
                <span v-if="showCodeText" class="keycap-chip text-xs font-mono px-2 py-1 rounded-md inline-flex items-center sm:text-sm">
                  <span class="text-primary font-semibold">{{ snapshot.targetHint.primaryCode }}</span>
                  <span
                    v-if="snapshot.targetHint.tigerOmittedSuffix"
                    class="text-muted-foreground/55"
                    title="已省略尾码（出简不出全）"
                  >({{ snapshot.targetHint.tigerOmittedSuffix }})</span>
                </span>
                <span
                  v-if="showCodeText && snapshot.targetHint.selectorHint"
                  class="text-[11px] text-amber-700 font-medium px-1.5 py-0.5 rounded-md bg-amber-500/12 dark:text-amber-300"
                >
                  {{ snapshot.targetHint.selectorHint }} 选
                </span>
              </template>

              <template v-else-if="settings.state.mode === 'ziranma'">
                <span v-if="snapshot.targetHint.ziranmaPinyin" class="text-xs text-muted-foreground font-mono">
                  {{ snapshot.targetHint.ziranmaPinyin }}
                </span>
                <span v-if="showCodeText" class="inline-flex gap-1 items-center">
                  <span class="keycap-chip text-xs text-orange-600 font-mono font-semibold px-2 py-0.5 rounded-md uppercase sm:text-sm dark:text-orange-400">
                    {{ snapshot.targetHint.ziranmaInitialKey }}
                  </span>
                  <span class="text-xs text-muted-foreground">+</span>
                  <span class="keycap-chip text-xs text-sky-600 font-mono font-semibold px-2 py-0.5 rounded-md uppercase sm:text-sm dark:text-sky-400">
                    {{ snapshot.targetHint.ziranmaFinalKey }}
                  </span>
                </span>
                <span v-else class="keycap-chip text-xs text-muted-foreground font-mono px-2 py-0.5 rounded-md uppercase">
                  首键 {{ snapshot.targetHint.ziranmaInitialKey }}
                </span>
                <span
                  v-if="showCodeText && snapshot.targetHint.acceptedCodes.length > 1"
                  class="text-[11px] text-muted-foreground font-mono hidden sm:inline"
                >
                  兼容 {{ snapshot.targetHint.acceptedCodes.slice(1).join('/') }}
                </span>
              </template>

              <template v-else>
                <span v-if="showCodeText" class="keycap-chip text-xs text-primary font-mono font-semibold px-2.5 py-1 rounded-md sm:text-sm">
                  {{ snapshot.targetHint.pinyinDisplay }}
                </span>
                <span v-else class="keycap-chip text-xs text-muted-foreground font-mono px-2 py-0.5 rounded-md">
                  首字母 {{ snapshot.targetHint.primaryCode[0]?.toUpperCase() }}
                </span>
              </template>
            </template>

            <span v-else class="text-xs text-muted-foreground">
              {{ settings.state.hintMode === 'blind' ? '盲打模式' : '停顿或出错时浮现提示' }}
            </span>

            <span
              v-if="settings.state.mode === 'shape' && settings.state.hintMode === 'full' && settings.state.skipMasteredChars"
              class="text-[11px] text-amber-600/90 hidden dark:text-amber-400/90 md:inline"
            >
              · 全显不自动标熟
            </span>
          </template>
          <span v-else-if="snapshot.isFinished" class="text-sm text-primary font-medium">
            {{ isArticleMode ? '本篇已完成！' : '本组已完成！' }}
            <span class="text-xs text-muted-foreground font-normal hidden sm:inline">按 {{ SHORTCUTS.nextStep.label }} 继续</span>
          </span>
        </div>

        <!-- Live IME Status Badge -->
        <div class="flex gap-2 items-center">
          <RouterLink
            v-if="settings.state.mode === 'ziranma'"
            to="/shuangpin"
            class="text-[11px] text-primary hover:underline"
          >
            双拼规则 / 码表 →
          </RouterLink>
          <span
            v-if="isAtEndWithErrors"
            class="text-xs text-destructive font-medium"
          >
            还有 {{ snapshot.errorCount }} 处错字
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
            {{ compositionText }}
          </Badge>
          <span v-else-if="!isInputFocused && !snapshot.isFinished" class="text-xs text-amber-600 dark:text-amber-400">
            点击输入区开始
          </span>
          <span v-else-if="!snapshot.isFinished" class="text-[11px] text-muted-foreground hidden md:inline">
            {{ SHORTCUTS.restart.label }} 重打 · {{ SHORTCUTS.nextGroup.label }} 换组
          </span>
        </div>
      </div>

      <!-- Follow-Typing Display Stream -->
      <div class="px-4 py-5 sm:px-8 sm:py-9">
        <div
          v-if="!snapshot.isFinished"
          class="font-sans pr-1 max-h-[34dvh] cursor-text select-none overflow-y-auto sm:max-h-[22rem]"
          :class="textSizeClass"
        >
          <span
            v-for="cell in snapshot.cells"
            :key="cell.index"
            :ref="cell.status === 'active' ? setActiveCharEl : undefined"
            class="px-0.5 rounded-md inline-flex flex-col transition-colors duration-75 items-center relative"
            :class="[
              showInlineZiranmaCodes ? 'pt-0.5 pb-1 min-w-[1.25em]' : '',
              {
                'typing-caret-cell bg-primary/12 text-foreground': cell.status === 'active',
                'text-emerald-700 dark:text-emerald-400': cell.status === 'correct',
                'bg-destructive/15 text-destructive': cell.status === 'error',
                'text-muted-foreground/35': cell.status === 'skipped',
                'text-foreground/78': cell.status === 'pending',
              },
            ]"
            :title="cell.status === 'error' ? `应输入「${cell.char}」，实际输入「${cell.typedChar}」` : undefined"
          >
            <span
              v-if="showInlineZiranmaCodes"
              class="text-[11px] leading-none tracking-tight font-mono mb-0.5 h-3.5 select-none"
              :class="cell.status === 'active'
                ? 'text-primary font-semibold'
                : (cell.status === 'correct'
                  ? 'text-emerald-600/60 dark:text-emerald-400/55'
                  : 'text-muted-foreground/75')"
            >
              {{ getInlineZiranmaCode(cell.char, cell.isPunctuation) }}
            </span>
            <span>{{ cell.char }}</span>
            <span
              v-if="cell.status === 'error' && cell.typedChar"
              class="text-[11px] text-destructive leading-none font-normal pb-0.5 -mt-1"
            >
              {{ cell.typedChar }}
            </span>
          </span>
        </div>

        <!-- Finished Summary (Primary hero + secondary compact grid) -->
        <div v-else class="py-1 flex flex-col gap-5 sm:py-2 sm:gap-6">
          <div class="gap-3 grid grid-cols-2 sm:gap-3.5 lg:grid-cols-6">
            <div class="p-4 border border-primary/25 rounded-2xl bg-primary/6 col-span-1 lg:col-span-2">
              <div class="text-xs text-muted-foreground">
                平均速度
              </div>
              <div class="text-3xl text-primary tracking-tight font-bold mt-1 tabular-nums sm:text-4xl">
                {{ snapshot.cpm }}
                <span class="text-xs text-muted-foreground font-normal">字/分</span>
              </div>
            </div>
            <div class="p-4 border rounded-2xl bg-muted/30 col-span-1 lg:col-span-2">
              <div class="text-xs text-muted-foreground">
                准确率
              </div>
              <div class="text-3xl tracking-tight font-bold mt-1 tabular-nums sm:text-4xl">
                {{ snapshot.accuracy }}<span class="text-lg text-muted-foreground font-normal ml-0.5">%</span>
              </div>
            </div>
            <div class="p-3.5 border rounded-xl bg-muted/20 flex flex-col justify-center">
              <div class="text-[11px] text-muted-foreground">
                平均击键
              </div>
              <div class="text-xl font-semibold mt-0.5 tabular-nums">
                {{ snapshot.kps }}<span class="text-[11px] text-muted-foreground font-normal ml-0.5">键/秒</span>
              </div>
            </div>
            <div class="p-3.5 border rounded-xl bg-muted/20 flex flex-col justify-center">
              <div class="text-[11px] text-muted-foreground">
                码长 / 回改 / 用时
              </div>
              <div class="text-base font-semibold mt-0.5 tabular-nums">
                {{ snapshot.avgCodeLength }} · {{ snapshot.backspaceCount }} · {{ formatElapsed }}
              </div>
            </div>
          </div>

          <div v-if="snapshot.weakChars.length > 0" class="flex flex-col gap-2">
            <div class="text-xs text-muted-foreground font-medium sm:text-sm">
              <template v-if="settings.state.mode === 'shape'">
                本轮不熟字（曾错 / 回改 / 思考 &gt; {{ (settings.state.tigerFastThresholdMs / 1000).toFixed(1) }}s）
              </template>
              <template v-else>
                本轮错字 / 慢字（曾出错或思考 &gt; 1.5s）
              </template>
            </div>
            <div class="flex flex-wrap gap-2">
              <div
                v-for="item in snapshot.weakChars"
                :key="item.char"
                class="keycap-chip px-2.5 py-1.5 rounded-xl flex gap-2 items-baseline"
              >
                <span class="text-base font-semibold">{{ item.char }}</span>
                <span class="text-xs text-primary font-medium font-mono">{{ item.expectedCode }}</span>
                <span class="text-[11px] text-muted-foreground font-mono">
                  {{ (item.totalMs / 1000).toFixed(1) }}s
                  <template v-if="item.hadError">
                    · 曾错
                  </template>
                  <template v-else-if="item.hadCorrection">
                    · 回改
                  </template>
                </span>
              </div>
            </div>
          </div>

          <div
            v-if="lastRunBadge"
            class="px-3.5 py-3 border rounded-xl bg-muted/25 flex flex-wrap gap-2.5 items-center justify-between sm:px-4"
          >
            <div class="text-xs text-muted-foreground flex flex-wrap gap-x-3 gap-y-1 items-center tabular-nums">
              <span>
                本组已练 <strong class="text-foreground">{{ lastRunBadge.runs }}</strong> 次
              </span>
              <span>
                最高 <strong class="text-foreground">{{ lastRunBadge.bestCpm }}</strong> 字/分
              </span>
              <span>
                最佳 <strong class="text-foreground">{{ lastRunBadge.bestAccuracy }}%</strong>
              </span>
              <span class="text-muted-foreground/80 hidden sm:inline">
                （参考线 ≥{{ DRILL_MASTERY_TARGET.minCpm }} 字/分 · ≥{{ DRILL_MASTERY_TARGET.minAccuracy }}%）
              </span>
            </div>
            <div class="flex flex-wrap gap-1.5 items-center">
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
            v-if="settings.state.mode === 'shape' && lastRunMasteryDelta"
            class="px-3.5 py-3 border border-emerald-500/25 rounded-xl bg-emerald-500/[0.05] flex flex-wrap gap-2.5 items-center justify-between sm:px-4"
          >
            <div class="text-xs text-muted-foreground flex flex-wrap gap-x-3 gap-y-1 items-center tabular-nums">
              <span v-if="lastRunMasteryDelta.newlyMastered.length > 0" class="text-emerald-700 font-medium dark:text-emerald-400">
                新标熟 +{{ lastRunMasteryDelta.newlyMastered.length }} 字
                <span class="text-muted-foreground font-normal">（{{ lastRunMasteryDelta.newlyMastered.slice(0, 8).join(' ') }}{{ lastRunMasteryDelta.newlyMastered.length > 8 ? '…' : '' }}）</span>
              </span>
              <span v-else-if="lastRunMasteryDelta.skippedAutoMasterBecauseFullHint" class="text-amber-600 dark:text-amber-400">
                全显模式不自动标熟
              </span>
              <span v-else>
                本轮暂无新标熟单字
              </span>
              <span v-if="lastRunMasteryDelta.demoted.length > 0" class="text-rose-600 dark:text-rose-400">
                回炉复习 {{ lastRunMasteryDelta.demoted.length }} 字
              </span>
              <span v-if="activePoolStats && activePoolStats.total > 0">
                剩余未会 <strong class="text-foreground">{{ activePoolStats.remaining }}</strong> / {{ activePoolStats.total }} 字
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
            v-if="isArticleLastSegmentFinished"
            class="text-xs text-emerald-700 px-3.5 py-2.5 border border-emerald-500/40 rounded-xl bg-emerald-500/[0.06] flex gap-2 items-center dark:text-emerald-400 sm:px-4"
          >
            <CheckCircle2 class="shrink-0 size-4" />
            <span>全篇 {{ articleSegments.length }} 段已全部跟打完成！</span>
          </div>

          <div class="flex flex-wrap gap-2.5 items-center">
            <Button
              v-if="nextTigerChunk && activePoolStats && activePoolStats.remaining === 0"
              class="keycap-press"
              @click="goToNextTigerChunk"
            >
              进入下一包：{{ nextTigerChunk.label }}
              <ArrowRight class="ml-1 size-3.5" />
            </Button>
            <Button
              :variant="nextTigerChunk && activePoolStats && activePoolStats.remaining === 0 ? 'outline' : 'default'"
              class="keycap-press"
              @click="loadNextDrill"
            >
              <template v-if="hasNextSegment">
                下一段（{{ activeSegmentIndex + 2 }}/{{ articleSegments.length }}）
              </template>
              <template v-else>
                {{ isArticleMode ? '下一篇文章' : '再来一组' }}
              </template>
            </Button>
            <Button
              v-if="nextTigerChunk && !(activePoolStats && activePoolStats.remaining === 0)"
              variant="secondary"
              class="keycap-press"
              @click="goToNextTigerChunk"
            >
              下一包：{{ nextTigerChunk.label }}
              <ArrowRight class="ml-1 size-3.5" />
            </Button>
            <Button
              v-if="isArticleLastSegmentFinished"
              variant="outline"
              class="keycap-press"
              @click="goToArticleSegment(0)"
            >
              从第 1 段重打
            </Button>
            <Button
              v-if="settings.state.mode === 'shape' && snapshot.weakChars.length > 0"
              variant="outline"
              class="keycap-press"
              @click="practiceWeakChars"
            >
              专练不熟字
            </Button>
            <Button variant="outline" class="keycap-press" @click="restartCurrent">
              {{ isSegmentedActive ? '重打本段' : (isArticleMode ? '重打本篇' : '重打本组') }}
            </Button>
          </div>
        </div>
      </div>

      <!-- Docked Native-IME Follow-Typing Input Bar + Touch Action Buttons -->
      <div
        v-if="!snapshot.isFinished"
        class="px-3.5 py-3 border-t border-border/70 bg-muted/20 flex gap-2 items-center sm:px-5 sm:py-3.5"
      >
        <input
          ref="imeInputRef"
          v-model="inputValue"
          type="text"
          autocomplete="off"
          autocapitalize="off"
          spellcheck="false"
          placeholder="直接使用系统输入法跟打…"
          class="text-base font-sans px-3.5 py-2.5 outline-none border rounded-xl bg-background flex-1 min-w-0 transition-colors placeholder:text-sm sm:text-lg placeholder:text-muted-foreground/70 sm:px-4 focus:border-primary focus:ring-2 focus:ring-primary/20"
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
          variant="outline"
          size="icon"
          class="keycap-press rounded-xl bg-background shrink-0 size-10 sm:size-11"
          :title="`重打本组 (${SHORTCUTS.restart.label})`"
          aria-label="重打本组"
          @click.stop="restartCurrent"
        >
          <RotateCcw class="size-4" />
        </Button>
        <Button
          variant="outline"
          size="icon"
          class="keycap-press rounded-xl bg-background shrink-0 size-10 sm:size-11"
          :title="isArticleMode ? `下一篇文章 (${SHORTCUTS.nextGroup.label})` : `换一组新内容 (${SHORTCUTS.nextGroup.label})`"
          :aria-label="isArticleMode ? '下一篇文章' : '换一组新内容'"
          @click.stop="loadNextDrill"
        >
          <RefreshCw class="size-4" />
        </Button>
      </div>
    </div>

    <PresetPickerDialog
      :open="presetPickerOpen"
      :mode="settings.state.mode"
      :model-value="settings.activePresetId"
      :index="index"
      :articles="allArticles"
      :auto-focus-search="presetPickerFocusSearch"
      @update:open="onPresetPickerOpenChange"
      @update:model-value="onPresetSelected"
    />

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
