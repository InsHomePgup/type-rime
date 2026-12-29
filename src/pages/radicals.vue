<script setup lang="ts">
import type {
  RadicalAttemptResult,
  RadicalDrillItem,
  RadicalHintMode,
  RadicalMasteryStatus,
  RadicalPoolStats,
  RadicalRunDelta,
} from '@/engine/tiger-radicals'
import type { TigerRadicalsFile } from '@/engine/types'
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Keyboard,
  Loader2,
  RefreshCw,
  RotateCcw,
  Search,
} from '@lucide/vue'
import RadicalGlyph from '@/components/RadicalGlyph.vue'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { loadTigerRadicals } from '@/engine/dictionary'
import {
  buildDisplayExamples,
  getNextRadicalChunk,
  getRadicalChunks,
  getRadicalGroupPool,
  highlightRootSegments,
  QWERTY_KEYS,
  QWERTY_ROWS,
  selectAdaptiveRadicalQueue,
  toDrillItems,
} from '@/engine/tiger-radicals'
import { playCommitSound, playErrorSound, playKeyClick } from '@/lib/sound'
import { useTigerRadicalsStore } from '@/stores/tiger-radicals'

type RefFilterTab = 'all' | RadicalMasteryStatus

const HINT_OPTIONS: Array<{ id: RadicalHintMode, label: string }> = [
  { id: 'examples', label: '初印象' },
  { id: 'hesitate', label: '卡顿浮现' },
  { id: 'blind', label: '盲测' },
]

const ROUND_SIZE_OPTIONS = [
  { value: 25, label: '25' },
  { value: 50, label: '50' },
  { value: 0, label: '全组' },
] as const

const STATUS_META: Record<RadicalMasteryStatus, { label: string, dotClass: string, badgeClass: string, chipClass: string }> = {
  unseen: {
    label: '未练',
    dotClass: 'bg-muted-foreground/40',
    badgeClass: 'bg-muted text-muted-foreground',
    chipClass: 'border-border bg-background hover:border-primary/50',
  },
  weak: {
    label: '薄弱',
    dotClass: 'bg-rose-500',
    badgeClass: 'bg-rose-500/12 text-rose-700 dark:text-rose-400',
    chipClass: 'border-rose-500/40 bg-rose-500/[0.04] hover:border-rose-500/70',
  },
  learning: {
    label: '巩固中',
    dotClass: 'bg-amber-500',
    badgeClass: 'bg-amber-500/12 text-amber-700 dark:text-amber-400',
    chipClass: 'border-amber-500/40 bg-amber-500/[0.04] hover:border-amber-500/70',
  },
  mastered: {
    label: '已会',
    dotClass: 'bg-emerald-500',
    badgeClass: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-400',
    chipClass: 'border-emerald-500/45 bg-emerald-500/[0.06] hover:border-emerald-500/70',
  },
}

const settings = useSettingsStore()
const radicalsStore = useTigerRadicalsStore()

const data = shallowRef<TigerRadicalsFile | null>(null)
const loadError = ref<string | null>(null)
const activeTab = ref<'practice' | 'reference'>('practice')

// Practice session state
const queue = ref<RadicalDrillItem[]>([])
const currentIndex = ref(0)
const isFinished = ref(false)
const allMasteredSkipped = ref(false)
const forceIncludeMasteredOnce = ref(false)
const typedFirstKey = ref<string | null>(null)
const focusedGlyph = ref<string | null>(null)
const answerRevealed = ref(false)
const examplesRevealedByTimer = ref(false)
const errorFlash = ref(false)
const wrongKeyFlash = ref<string | null>(null)
const markedFlashId = ref<string | null>(null)
const attempts = ref<RadicalAttemptResult[]>([])
const lastRunDelta = ref<RadicalRunDelta | null>(null)
const sessionPoolStats = ref<RadicalPoolStats | null>(null)
const sessionStartedAt = ref<number | null>(null)
const sessionEndedAt = ref<number | null>(null)
let itemStartedAt = 0
let currentHadError = false
let currentUsedHint = false
let hesitateTimer: ReturnType<typeof setTimeout> | null = null
let errorFlashTimer: ReturnType<typeof setTimeout> | null = null
let markedFlashTimer: ReturnType<typeof setTimeout> | null = null

// Reference tab state
const refSearch = ref('')
const refFilter = ref<RefFilterTab>('all')
const refSelectedKey = ref<string | null>(null)
const confirmingClear = ref(false)

const mainEntries = computed(() => data.value?.entries ?? [])
const chunks = computed(() => getRadicalChunks(mainEntries.value.length))

const allItemsById = computed(() => {
  const map = new Map<string, RadicalDrillItem>()
  for (const item of toDrillItems(mainEntries.value, 'all')) {
    map.set(item.id, item)
  }
  return map
})

const currentItem = computed<RadicalDrillItem | null>(() => {
  if (isFinished.value || allMasteredSkipped.value)
    return null
  return queue.value[currentIndex.value] ?? null
})

interface HeroTile {
  glyph: string
  isVariant: boolean
  label: '主' | '变'
}

const heroTiles = computed<HeroTile[]>(() => {
  const item = currentItem.value
  if (!item)
    return []
  if (item.isVariant) {
    return [
      { glyph: item.glyph, isVariant: true, label: '变' },
    ]
  }
  return [
    { glyph: item.glyph, isVariant: false, label: '主' },
    ...item.variantPreviews.map(v => ({
      glyph: v.glyph,
      isVariant: true,
      label: '变' as const,
    })),
  ]
})

const heroTileSizeClass = computed(() => {
  const count = heroTiles.value.length
  if (count <= 1)
    return 'text-6xl px-6 py-4 min-h-26 min-w-26 sm:text-7xl sm:min-h-30 sm:min-w-30'
  if (count <= 4)
    return 'text-5xl px-4 py-3 min-h-22 min-w-22 sm:text-6xl sm:min-h-26 sm:min-w-26'
  return 'text-3xl px-3 py-2.5 min-h-16 min-w-16 sm:text-4xl sm:min-h-20 sm:min-w-20'
})

const displayExamples = computed(() => {
  if (!currentItem.value)
    return []
  return buildDisplayExamples(currentItem.value, focusedGlyph.value, 4)
})

const activeGroupInfo = computed(() => {
  if (!data.value)
    return { title: '字根练习', items: [] as RadicalDrillItem[] }
  return getRadicalGroupPool(
    radicalsStore.prefs.activeGroupId,
    data.value.entries,
    radicalsStore.prefs.scope,
    radicalsStore.records,
    radicalsStore.rules,
  )
})

const activeGroupStats = computed(() => {
  if (!data.value)
    return null
  return radicalsStore.getPoolStats(activeGroupInfo.value.items)
})

const nextChunk = computed(() => {
  if (!data.value)
    return null
  return getNextRadicalChunk(radicalsStore.prefs.activeGroupId, data.value.entries.length)
})

const scopeStats = computed(() => {
  if (!data.value)
    return null
  return radicalsStore.getPoolStats(toDrillItems(data.value.entries, radicalsStore.prefs.scope))
})

const currentStatus = computed<RadicalMasteryStatus>(() => {
  if (!currentItem.value)
    return 'unseen'
  return radicalsStore.getStatus(currentItem.value.id)
})

const showExamples = computed(() => {
  const mode = radicalsStore.prefs.hintMode
  if (mode === 'examples')
    return true
  if (answerRevealed.value)
    return true
  if (mode === 'hesitate')
    return examplesRevealedByTimer.value
  return false
})

const expectedNextKey = computed<string | null>(() => {
  const item = currentItem.value
  if (!item)
    return null
  if (radicalsStore.prefs.codeMode === 'main')
    return item.mainKey
  return typedFirstKey.value
    ? item.subKey
    : item.mainKey
})

const shouldHighlightKey = computed(() => {
  if (!currentItem.value)
    return false
  return answerRevealed.value || (radicalsStore.prefs.hintMode === 'hesitate' && examplesRevealedByTimer.value)
})

const progressPercent = computed(() => {
  if (queue.value.length === 0)
    return 0
  if (isFinished.value)
    return 100
  return Math.min(100, Math.round((currentIndex.value / queue.value.length) * 100))
})

const runMetrics = computed(() => {
  const list = attempts.value
  const total = list.length
  if (total === 0) {
    return {
      total: 0,
      cleanCount: 0,
      accuracy: 100,
      avgMs: 0,
      totalMs: 0,
      rpm: 0,
    }
  }
  const cleanCount = list.filter(a => !a.hadError).length
  const totalMs = sessionStartedAt.value !== null && sessionEndedAt.value !== null
    ? Math.max(0, sessionEndedAt.value - sessionStartedAt.value)
    : list.reduce((sum, a) => sum + a.elapsedMs, 0)
  const avgMs = Math.round(list.reduce((sum, a) => sum + a.elapsedMs, 0) / total)
  const minutes = totalMs / 60000
  return {
    total,
    cleanCount,
    accuracy: Number(((cleanCount / total) * 100).toFixed(1)),
    avgMs,
    totalMs,
    rpm: minutes > 0.01
      ? Math.round(total / minutes)
      : 0,
  }
})

const weakAttemptItems = computed(() => {
  const seen = new Set<string>()
  const result: Array<{ item: RadicalDrillItem, hadError: boolean, elapsedMs: number }> = []
  for (const a of attempts.value) {
    const isSlow = a.elapsedMs > radicalsStore.rules.fastThresholdMs && a.elapsedMs <= radicalsStore.rules.afkThresholdMs
    if (!a.hadError && !a.usedHint && !isSlow)
      continue
    if (seen.has(a.id))
      continue
    const item = allItemsById.value.get(a.id)
    if (!item)
      continue
    seen.add(a.id)
    result.push({ item, hadError: a.hadError || a.usedHint, elapsedMs: a.elapsedMs })
  }
  return result.sort((a, b) => Number(b.hadError) - Number(a.hadError) || b.elapsedMs - a.elapsedMs)
})

// Reference table computed
const refFilterCounts = computed(() => {
  const counts: Record<RefFilterTab, number> = {
    all: mainEntries.value.length,
    unseen: 0,
    weak: 0,
    learning: 0,
    mastered: 0,
  }
  for (const entry of mainEntries.value) {
    const status = radicalsStore.getStatus(entry.id)
    counts[status]++
  }
  return counts
})

const refKeyGroups = computed(() => {
  const q = refSearch.value.trim().toLowerCase()
  const filter = refFilter.value
  const keys = refSelectedKey.value
    ? [refSelectedKey.value]
    : QWERTY_KEYS

  return keys.map((key) => {
    const allOnKey = mainEntries.value.filter(entry => entry.mainKey === key)
    const masteredOnKey = allOnKey.filter(entry => radicalsStore.isMastered(entry.id)).length
    const filtered = allOnKey.filter((entry) => {
      if (filter !== 'all' && radicalsStore.getStatus(entry.id) !== filter)
        return false
      if (!q)
        return true
      const variantMatch = entry.variants.some(v => v.glyph.includes(q) || v.code.includes(q))
      const exampleMatch = entry.examples.some(ex => ex.char.includes(q))
      return entry.glyph.includes(q) || entry.code.includes(q) || variantMatch || exampleMatch
    })
    return {
      key,
      total: allOnKey.length,
      mastered: masteredOnKey,
      entries: filtered,
    }
  }).filter(group => group.entries.length > 0 || (!q && filter === 'all' && Boolean(refSelectedKey.value)))
})

const keyStatsMap = computed(() => {
  const map = new Map<string, { total: number, mastered: number }>()
  for (const key of QWERTY_KEYS) {
    map.set(key, { total: 0, mastered: 0 })
  }
  for (const entry of mainEntries.value) {
    const stat = map.get(entry.mainKey)
    if (!stat)
      continue
    stat.total++
    if (radicalsStore.isMastered(entry.id))
      stat.mastered++
  }
  return map
})

function clearTimers(): void {
  if (hesitateTimer !== null) {
    clearTimeout(hesitateTimer)
    hesitateTimer = null
  }
  if (errorFlashTimer !== null) {
    clearTimeout(errorFlashTimer)
    errorFlashTimer = null
  }
}

function scheduleHesitate(): void {
  if (hesitateTimer !== null) {
    clearTimeout(hesitateTimer)
    hesitateTimer = null
  }
  examplesRevealedByTimer.value = false
  if (radicalsStore.prefs.hintMode !== 'hesitate' || !currentItem.value)
    return
  hesitateTimer = setTimeout(() => {
    examplesRevealedByTimer.value = true
    currentUsedHint = true
  }, settings.state.hesitateMs)
}

function prepareCurrentItem(): void {
  typedFirstKey.value = null
  focusedGlyph.value = null
  answerRevealed.value = false
  wrongKeyFlash.value = null
  currentHadError = false
  currentUsedHint = false
  itemStartedAt = performance.now()
  scheduleHesitate()
}

function toggleFocusedGlyph(glyph: string, e: MouseEvent): void {
  if (heroTiles.value.length <= 1)
    return
  focusedGlyph.value = focusedGlyph.value === glyph
    ? null
    : glyph
  const btn = e.currentTarget as HTMLElement | null
  btn?.blur()
}

function startQueue(items: RadicalDrillItem[], stats: RadicalPoolStats | null): void {
  clearTimers()
  queue.value = items
  currentIndex.value = 0
  attempts.value = []
  lastRunDelta.value = null
  sessionPoolStats.value = stats
  isFinished.value = false
  allMasteredSkipped.value = false
  sessionStartedAt.value = null
  sessionEndedAt.value = null
  if (items.length > 0)
    prepareCurrentItem()
}

function loadNewRound(overrideIncludeMastered = false): void {
  if (!data.value)
    return
  const effectiveIncludeMastered = overrideIncludeMastered || forceIncludeMasteredOnce.value
  const poolInfo = activeGroupInfo.value
  const selected = selectAdaptiveRadicalQueue(
    poolInfo.items,
    radicalsStore.prefs.roundSize,
    radicalsStore.records,
    {
      skipMastered: radicalsStore.prefs.skipMastered && !effectiveIncludeMastered,
      rules: radicalsStore.rules,
    },
  )

  sessionPoolStats.value = selected.stats
  if (selected.allMastered && (radicalsStore.prefs.skipMastered || poolInfo.items.length === 0) && !effectiveIncludeMastered) {
    clearTimers()
    queue.value = []
    currentIndex.value = 0
    isFinished.value = false
    allMasteredSkipped.value = true
    lastRunDelta.value = null
    return
  }

  startQueue(selected.items, selected.stats)
}

function restartRound(): void {
  if (queue.value.length === 0) {
    loadNewRound()
    return
  }
  startQueue([...queue.value], sessionPoolStats.value)
}

function practiceWeakInRun(): void {
  const list = weakAttemptItems.value.map(entry => entry.item)
  if (list.length === 0) {
    loadNewRound()
    return
  }
  startQueue(list, null)
}

function reviewFullGroupOnce(): void {
  forceIncludeMasteredOnce.value = true
  loadNewRound(true)
}

function goToNextChunk(): void {
  if (!nextChunk.value)
    return
  forceIncludeMasteredOnce.value = false
  radicalsStore.prefs.activeGroupId = nextChunk.value.id
}

function practiceKey(key: string): void {
  forceIncludeMasteredOnce.value = false
  radicalsStore.prefs.activeGroupId = `key:${key}`
  activeTab.value = 'practice'
}

function finishRound(): void {
  clearTimers()
  isFinished.value = true
  sessionEndedAt.value = performance.now()
  lastRunDelta.value = radicalsStore.recordAttempts(attempts.value)
  if (data.value) {
    sessionPoolStats.value = radicalsStore.getPoolStats(activeGroupInfo.value.items)
  }
}

function triggerErrorFeedback(key: string): void {
  currentHadError = true
  answerRevealed.value = true
  errorFlash.value = true
  wrongKeyFlash.value = key
  if (settings.state.keySound)
    playErrorSound()
  if (errorFlashTimer !== null)
    clearTimeout(errorFlashTimer)
  errorFlashTimer = setTimeout(() => {
    errorFlash.value = false
    wrongKeyFlash.value = null
  }, 280)
}

function advanceCurrentItem(now: number): void {
  const item = currentItem.value
  if (!item)
    return
  attempts.value.push({
    id: item.id,
    glyph: item.glyph,
    code: item.code,
    elapsedMs: Math.max(0, now - itemStartedAt),
    hadError: currentHadError,
    usedHint: currentUsedHint,
  })
  if (settings.state.keySound)
    playCommitSound()

  if (currentIndex.value + 1 >= queue.value.length) {
    finishRound()
    return
  }
  currentIndex.value++
  prepareCurrentItem()
}

function handleLetterInput(rawLetter: string): void {
  const item = currentItem.value
  if (!item || activeTab.value !== 'practice')
    return
  const key = rawLetter.toLowerCase()
  if (!/^[a-z]$/.test(key))
    return

  const now = performance.now()
  if (sessionStartedAt.value === null)
    sessionStartedAt.value = now

  if (radicalsStore.prefs.codeMode === 'main') {
    if (key === item.mainKey)
      advanceCurrentItem(now)
    else
      triggerErrorFeedback(key)
    return
  }

  if (typedFirstKey.value === null) {
    if (key === item.mainKey) {
      typedFirstKey.value = key
      if (settings.state.keySound)
        playKeyClick()
    }
    else {
      triggerErrorFeedback(key)
    }
    return
  }

  if (key === item.subKey) {
    advanceCurrentItem(now)
  }
  else {
    triggerErrorFeedback(key)
  }
}

function handleClearSlot(): void {
  if (typedFirstKey.value === null)
    return
  typedFirstKey.value = null
  currentHadError = true
  answerRevealed.value = true
}

function markCurrentMastered(): void {
  const item = currentItem.value
  if (!item)
    return
  radicalsStore.setManualState(item.id, 'mastered')
  markedFlashId.value = item.id
  if (markedFlashTimer !== null)
    clearTimeout(markedFlashTimer)
  markedFlashTimer = setTimeout(() => {
    markedFlashId.value = null
  }, 1200)
}

function chunkStatsLabel(chunkStart: number, chunkEnd: number): string {
  if (!data.value)
    return ''
  const items = toDrillItems(data.value.entries.slice(chunkStart, chunkEnd), radicalsStore.prefs.scope)
  const stats = radicalsStore.getPoolStats(items)
  return `${stats.mastered}/${stats.total}`
}

function extractPhysicalLetter(e: KeyboardEvent): string | null {
  if (e.code && /^Key[A-Z]$/.test(e.code))
    return e.code[3]!.toLowerCase()
  if (e.key.length === 1 && /^[a-z]$/i.test(e.key))
    return e.key.toLowerCase()
  return null
}

function onGlobalKeydown(e: KeyboardEvent): void {
  if (activeTab.value !== 'practice')
    return
  const target = e.target as HTMLElement | null
  const tag = target?.tagName
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable)
    return

  if (e.key === 'F4') {
    e.preventDefault()
    restartRound()
    return
  }
  if (e.key === 'F5') {
    e.preventDefault()
    loadNewRound()
    return
  }
  if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey && !e.altKey) {
    if (allMasteredSkipped.value) {
      e.preventDefault()
      if (nextChunk.value)
        goToNextChunk()
      else if (activeGroupInfo.value.items.length > 0)
        reviewFullGroupOnce()
      return
    }
    if (isFinished.value) {
      e.preventDefault()
      loadNewRound()
      return
    }
  }

  if (e.ctrlKey || e.metaKey || e.altKey)
    return

  if (e.key === 'Backspace' || e.key === 'Escape') {
    if (typedFirstKey.value !== null) {
      e.preventDefault()
      handleClearSlot()
    }
    return
  }

  const letter = extractPhysicalLetter(e)
  if (letter && currentItem.value) {
    e.preventDefault()
    handleLetterInput(letter)
  }
}

function formatDuration(ms: number): string {
  const sec = Math.floor(ms / 1000)
  const min = Math.floor(sec / 60)
  const rem = sec % 60
  return min > 0
    ? `${min}:${String(rem).padStart(2, '0')}`
    : `${rem}s`
}

function clearMasteryConfirmed(): void {
  radicalsStore.clearAll()
  confirmingClear.value = false
  if (activeTab.value === 'practice')
    loadNewRound()
}

function keyButtonClass(key: string): string {
  if (wrongKeyFlash.value === key)
    return 'border-destructive bg-destructive/20 text-destructive'
  if (typedFirstKey.value === key && radicalsStore.prefs.codeMode === 'full')
    return 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-semibold'
  if (shouldHighlightKey.value && expectedNextKey.value === key)
    return 'border-primary bg-primary/18 text-primary font-semibold ring-2 ring-primary/30'
  return 'border-border bg-background hover:border-primary/45 hover:bg-accent/50'
}

watch([
  () => radicalsStore.prefs.activeGroupId,
  () => radicalsStore.prefs.scope,
  () => radicalsStore.prefs.roundSize,
  () => radicalsStore.prefs.skipMastered,
], () => {
  forceIncludeMasteredOnce.value = false
  loadNewRound()
})

watch(() => radicalsStore.prefs.codeMode, () => {
  if (currentItem.value)
    prepareCurrentItem()
})

watch(() => radicalsStore.prefs.hintMode, () => {
  scheduleHesitate()
})

onMounted(async () => {
  window.addEventListener('keydown', onGlobalKeydown)
  try {
    data.value = await loadTigerRadicals()
    loadNewRound()
  }
  catch (err) {
    loadError.value = err instanceof Error
      ? err.message
      : '加载字根词库失败'
  }
})

onUnmounted(() => {
  window.removeEventListener('keydown', onGlobalKeydown)
  clearTimers()
  if (markedFlashTimer !== null)
    clearTimeout(markedFlashTimer)
})
</script>

<template>
  <div class="flex flex-col gap-5 sm:gap-6">
    <div
      v-if="loadError"
      class="text-sm text-destructive p-6 text-center border border-destructive/50 rounded-xl"
    >
      {{ loadError }}
    </div>

    <div
      v-else-if="!data"
      class="text-sm text-muted-foreground py-20 flex flex-col gap-3 items-center justify-center"
    >
      <Loader2 class="text-primary size-6 animate-spin" />
      <span>正在加载虎码字根库…</span>
    </div>

    <template v-else>
      <!-- Header -->
      <div class="flex flex-wrap gap-3 items-center justify-between">
        <div class="flex flex-wrap gap-2.5 items-center">
          <h1 class="text-2xl tracking-tight font-semibold">
            虎码字根
          </h1>
          <Badge variant="secondary" class="text-xs font-normal tabular-nums">
            {{ data.mainCount }} 主根 · {{ data.variantCount }} 变形
          </Badge>
        </div>

        <div v-if="scopeStats" class="text-xs text-muted-foreground flex flex-wrap gap-3 items-center tabular-nums">
          <span class="flex gap-1.5 items-center">
            <span class="rounded-full bg-emerald-500 size-2" />
            已会 <strong class="text-foreground">{{ scopeStats.mastered }}</strong>/{{ scopeStats.total }}
          </span>
          <span class="flex gap-1.5 items-center">
            <span class="rounded-full bg-amber-500 size-2" />
            巩固 <strong class="text-foreground">{{ scopeStats.learning }}</strong>
          </span>
          <span class="flex gap-1.5 items-center">
            <span class="rounded-full bg-rose-500 size-2" />
            薄弱 <strong class="text-foreground">{{ scopeStats.weak }}</strong>
          </span>
        </div>
      </div>

      <Tabs v-model="activeTab" class="flex flex-col gap-4 sm:gap-5">
        <TabsList class="w-fit">
          <TabsTrigger value="practice">
            练习台
          </TabsTrigger>
          <TabsTrigger value="reference">
            26 键速查表
          </TabsTrigger>
        </TabsList>

        <!-- Tab 1: Practice Stage -->
        <TabsContent value="practice" class="mt-0 flex flex-col gap-4">
          <!-- Controls Bar -->
          <div class="flex flex-wrap gap-2 items-center justify-between">
            <div class="flex flex-wrap gap-2 items-center">
              <Select v-model="radicalsStore.prefs.activeGroupId">
                <SelectTrigger class="text-xs rounded-full bg-card h-9 w-52 sm:text-sm sm:w-56">
                  <SelectValue placeholder="选择字根分组" />
                </SelectTrigger>
                <SelectContent class="max-h-96">
                  <SelectGroup>
                    <SelectLabel class="text-xs text-muted-foreground">
                      高频切片（每组 25 根）
                    </SelectLabel>
                    <SelectItem v-for="c in chunks" :key="c.id" :value="c.id">
                      {{ c.label }} · {{ chunkStatsLabel(c.start, c.end) }}
                    </SelectItem>
                  </SelectGroup>
                  <SelectGroup>
                    <SelectLabel class="text-xs text-muted-foreground">
                      专项与全量
                    </SelectLabel>
                    <SelectItem value="rad-weak">
                      累计薄弱字根
                    </SelectItem>
                    <SelectItem value="rad-all">
                      全量字根
                    </SelectItem>
                  </SelectGroup>
                  <SelectGroup>
                    <SelectLabel class="text-xs text-muted-foreground">
                      按 26 键位
                    </SelectLabel>
                    <SelectItem v-for="k in QWERTY_KEYS" :key="`key:${k}`" :value="`key:${k}`">
                      {{ k.toUpperCase() }} 键字根（{{ keyStatsMap.get(k)?.mastered ?? 0 }}/{{ keyStatsMap.get(k)?.total ?? 0 }}）
                    </SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>

              <!-- Code mode toggle -->
              <div class="p-0.5 border border-border/80 rounded-full bg-muted/65 flex gap-0.5 items-center">
                <button
                  type="button"
                  class="text-xs px-2.5 py-1 rounded-full transition-colors"
                  :class="radicalsStore.prefs.codeMode === 'full'
                    ? 'bg-background text-foreground font-medium shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'"
                  @click="radicalsStore.prefs.codeMode = 'full'"
                >
                  大+小码
                </button>
                <button
                  type="button"
                  class="text-xs px-2.5 py-1 rounded-full transition-colors"
                  :class="radicalsStore.prefs.codeMode === 'main'
                    ? 'bg-background text-foreground font-medium shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'"
                  @click="radicalsStore.prefs.codeMode = 'main'"
                >
                  仅大码
                </button>
              </div>

              <!-- Scope toggle -->
              <div class="p-0.5 border border-border/80 rounded-full bg-muted/65 flex gap-0.5 items-center">
                <button
                  type="button"
                  class="text-xs px-2.5 py-1 rounded-full transition-colors"
                  :class="radicalsStore.prefs.scope === 'main'
                    ? 'bg-background text-foreground font-medium shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'"
                  @click="radicalsStore.prefs.scope = 'main'"
                >
                  241 主根
                </button>
                <button
                  type="button"
                  class="text-xs px-2.5 py-1 rounded-full transition-colors"
                  :class="radicalsStore.prefs.scope === 'all'
                    ? 'bg-background text-foreground font-medium shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'"
                  @click="radicalsStore.prefs.scope = 'all'"
                >
                  含变形
                </button>
              </div>
            </div>

            <div class="flex flex-wrap gap-2 items-center">
              <!-- Hint mode pills -->
              <div class="p-0.5 border border-border/80 rounded-full bg-muted/65 flex gap-0.5 items-center">
                <button
                  v-for="opt in HINT_OPTIONS"
                  :key="opt.id"
                  type="button"
                  class="text-xs px-2.5 py-1 rounded-full transition-colors"
                  :class="radicalsStore.prefs.hintMode === opt.id
                    ? 'bg-background text-foreground font-medium shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'"
                  @click="radicalsStore.prefs.hintMode = opt.id"
                >
                  {{ opt.label }}
                </button>
              </div>

              <!-- Round size -->
              <div class="p-0.5 border border-border/80 rounded-full bg-muted/65 flex gap-0.5 items-center">
                <button
                  v-for="opt in ROUND_SIZE_OPTIONS"
                  :key="opt.value"
                  type="button"
                  class="text-xs px-2 py-1 rounded-full transition-colors tabular-nums"
                  :class="radicalsStore.prefs.roundSize === opt.value
                    ? 'bg-background text-foreground font-medium shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'"
                  @click="radicalsStore.prefs.roundSize = opt.value"
                >
                  {{ opt.label }}
                </button>
              </div>

              <Button
                :variant="radicalsStore.prefs.skipMastered ? 'default' : 'outline'"
                size="sm"
                class="text-xs px-2.5 rounded-full h-8"
                @click="radicalsStore.prefs.skipMastered = !radicalsStore.prefs.skipMastered"
              >
                {{ radicalsStore.prefs.skipMastered ? '跳过熟根' : '含熟根' }}
              </Button>
            </div>
          </div>

          <!-- Empty / All-Mastered State -->
          <div v-if="allMasteredSkipped" class="typing-stage-surface border rounded-2xl">
            <div class="px-5 py-12 text-center flex flex-col gap-4 items-center sm:px-8 sm:py-16">
              <div class="text-emerald-600 rounded-full bg-emerald-500/12 flex size-12 items-center justify-center dark:text-emerald-400">
                <CheckCircle2 class="size-6" />
              </div>
              <div class="flex flex-col gap-1.5">
                <h3 class="text-lg font-semibold">
                  <template v-if="radicalsStore.prefs.activeGroupId === 'rad-weak' && activeGroupInfo.items.length === 0">
                    暂无薄弱字根
                  </template>
                  <template v-else>
                    「{{ activeGroupInfo.title }}」已全部标熟
                  </template>
                </h3>
                <p v-if="activeGroupStats && activeGroupStats.total > 0" class="text-sm text-muted-foreground tabular-nums">
                  本组 {{ activeGroupStats.total }} 根已掌握
                </p>
              </div>
              <div class="mt-2 flex flex-wrap gap-2.5 items-center justify-center">
                <Button v-if="nextChunk" class="keycap-press" @click="goToNextChunk">
                  进入下一组：{{ nextChunk.label }}
                  <ArrowRight class="ml-1 size-3.5" />
                </Button>
                <Button
                  v-if="radicalsStore.prefs.activeGroupId === 'rad-weak' && activeGroupInfo.items.length === 0"
                  class="keycap-press"
                  @click="radicalsStore.prefs.activeGroupId = 'rad-1'"
                >
                  前往第 1 组
                  <ArrowRight class="ml-1 size-3.5" />
                </Button>
                <Button
                  v-if="activeGroupInfo.items.length > 0"
                  :variant="nextChunk ? 'outline' : 'default'"
                  class="keycap-press"
                  @click="reviewFullGroupOnce"
                >
                  全量复习本组（含熟根）
                </Button>
              </div>
            </div>
          </div>

          <!-- Active Flashcard Stage -->
          <div
            v-else-if="currentItem"
            class="typing-stage-surface border rounded-2xl transition-colors overflow-hidden"
            :class="errorFlash ? 'border-destructive/75' : ''"
          >
            <!-- Top progress bar -->
            <div class="bg-muted/60 h-[3px] w-full overflow-hidden">
              <div
                class="bg-primary h-full transition-all duration-150"
                :style="{ width: `${progressPercent}%` }"
              />
            </div>

            <!-- Stage Header -->
            <div class="px-4 py-2.5 border-b border-border/70 bg-muted/20 flex flex-wrap gap-2 items-center justify-between sm:px-6">
              <div class="flex flex-wrap gap-2 items-center">
                <Badge variant="secondary" class="text-xs font-normal tabular-nums">
                  {{ currentIndex + 1 }} / {{ queue.length }}
                </Badge>
                <span class="text-[11px] font-medium px-2 py-0.5 rounded-full" :class="STATUS_META[currentStatus].badgeClass">
                  {{ STATUS_META[currentStatus].label }}
                </span>
                <span v-if="activeGroupStats" class="text-xs text-muted-foreground hidden tabular-nums sm:inline">
                  {{ activeGroupInfo.title }} · 剩 {{ activeGroupStats.remaining }}/{{ activeGroupStats.total }}
                </span>
              </div>

              <div class="flex gap-1.5 items-center">
                <Button
                  variant="ghost"
                  size="sm"
                  class="text-xs px-2 rounded-lg h-7"
                  :class="markedFlashId === currentItem.id || radicalsStore.isMastered(currentItem.id)
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-muted-foreground hover:text-foreground'"
                  @click="markCurrentMastered"
                >
                  <Check class="mr-0.5 size-3.5" />
                  {{ markedFlashId === currentItem.id ? '已标熟' : '标熟' }}
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  class="rounded-lg size-7"
                  title="重练本轮 (F4)"
                  @click="restartRound"
                >
                  <RotateCcw class="size-3.5" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  class="rounded-lg size-7"
                  title="换一组新字根 (F5)"
                  @click="loadNewRound()"
                >
                  <RefreshCw class="size-3.5" />
                </Button>
              </div>
            </div>

            <!-- Hero Glyph + Keycap Slots + Example Characters -->
            <div class="px-4 py-6 flex flex-col gap-5 items-center sm:px-8 sm:py-8 sm:gap-6">
              <div class="flex flex-col gap-2.5 items-center">
                <div class="flex flex-wrap gap-2.5 items-center justify-center sm:gap-3">
                  <button
                    v-for="tile in heroTiles"
                    :key="`${tile.label}-${tile.glyph}`"
                    type="button"
                    class="leading-none font-normal border rounded-2xl flex transition-all items-center justify-center relative"
                    :class="[
                      heroTileSizeClass,
                      heroTiles.length > 1 ? 'cursor-pointer keycap-press' : 'cursor-default',
                      tile.isVariant
                        ? (focusedGlyph === tile.glyph
                          ? 'border-amber-500 border-solid bg-amber-500/[0.08] ring-2 ring-amber-500/35'
                          : 'border-amber-500/45 border-dashed bg-amber-500/[0.04] hover:border-amber-500/75')
                        : (focusedGlyph === tile.glyph
                          ? 'border-primary bg-primary/[0.06] ring-2 ring-primary/35'
                          : 'border-primary/30 bg-background shadow-xs hover:border-primary/60'),
                    ]"
                    :title="heroTiles.length > 1
                      ? (focusedGlyph === tile.glyph ? '点击取消聚焦，恢复显示主根与变形示例' : `点击仅查看「${tile.glyph}」示例字`)
                      : undefined"
                    @click="toggleFocusedGlyph(tile.glyph, $event)"
                  >
                    <span
                      v-if="heroTiles.length > 1 || currentItem.isVariant"
                      class="text-[10px] leading-none font-medium px-1.5 py-0.5 rounded-md left-1.5 top-1.5 absolute"
                      :class="tile.isVariant
                        ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                        : 'bg-primary/12 text-primary'"
                    >
                      {{ tile.label }}
                    </span>
                    <RadicalGlyph :glyph="tile.glyph" />
                  </button>
                </div>

                <div class="flex flex-wrap gap-1.5 items-center justify-center">
                  <Badge v-if="currentItem.isVariant" variant="outline" class="text-[11px] font-normal">
                    变形 · 属主根「{{ currentItem.parentGlyph }}」
                  </Badge>
                  <Badge v-else variant="outline" class="text-[11px] text-muted-foreground font-normal tabular-nums">
                    高频第 {{ currentItem.rank }} 根
                  </Badge>
                  <span v-if="currentItem.note" class="text-xs text-muted-foreground">
                    {{ currentItem.note }}
                  </span>
                </div>
              </div>

              <!-- Keycap Input Slots -->
              <div class="flex flex-col gap-2 items-center">
                <div class="flex gap-3 items-center">
                  <!-- Slot 1: Main key -->
                  <div class="flex flex-col gap-1 items-center">
                    <div
                      class="text-2xl font-mono font-semibold border-2 rounded-xl flex size-14 uppercase transition-all items-center justify-center sm:text-3xl sm:size-16"
                      :class="typedFirstKey
                        ? 'border-emerald-500 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                        : (errorFlash && typedFirstKey === null
                          ? 'border-destructive bg-destructive/12 text-destructive'
                          : 'border-primary/60 bg-primary/8 text-foreground')"
                    >
                      <template v-if="typedFirstKey">
                        {{ typedFirstKey }}
                      </template>
                      <span v-else-if="answerRevealed" class="text-primary/80">
                        {{ currentItem.mainKey }}
                      </span>
                      <span v-else class="text-muted-foreground/40">?</span>
                    </div>
                    <span class="text-[11px] text-muted-foreground">大码</span>
                  </div>

                  <!-- Slot 2: Sub key -->
                  <template v-if="radicalsStore.prefs.codeMode === 'full'">
                    <span class="text-muted-foreground/40 pb-5">+</span>
                    <div class="flex flex-col gap-1 items-center">
                      <div
                        class="text-2xl font-mono font-semibold border-2 rounded-xl flex size-14 uppercase transition-all items-center justify-center sm:text-3xl sm:size-16"
                        :class="typedFirstKey !== null
                          ? (errorFlash
                            ? 'border-destructive bg-destructive/12 text-destructive'
                            : 'border-primary/60 bg-primary/8 text-foreground')
                          : 'border-border bg-muted/30 text-muted-foreground/40'"
                      >
                        <span v-if="answerRevealed" class="text-primary/80">
                          {{ currentItem.subKey }}
                        </span>
                        <span v-else>?</span>
                      </div>
                      <span class="text-[11px] text-muted-foreground">小码</span>
                    </div>
                  </template>
                </div>

                <p class="text-[11px] text-muted-foreground">
                  <template v-if="answerRevealed">
                    答案：<strong class="text-primary font-mono uppercase">{{ radicalsStore.prefs.codeMode === 'full' ? currentItem.code : currentItem.mainKey }}</strong> · 请按正确键继续
                  </template>
                  <template v-else>
                    直接敲击键盘字母（中文输入法开启亦可）· 一次敲对算掌握
                  </template>
                </p>
              </div>

              <!-- Example Characters Strip (初印象) -->
              <div class="flex flex-col gap-2 max-w-xl w-full">
                <template v-if="showExamples && displayExamples.length > 0">
                  <div
                    v-if="heroTiles.length > 1"
                    class="text-[11px] text-muted-foreground flex flex-wrap gap-x-3 gap-y-1 items-center justify-center"
                  >
                    <template v-if="focusedGlyph">
                      <span>当前聚焦「<RadicalGlyph :glyph="focusedGlyph" />」示例字</span>
                      <button
                        type="button"
                        class="text-primary underline-offset-2 hover:underline"
                        @click="focusedGlyph = null"
                      >
                        显示全部
                      </button>
                    </template>
                    <template v-else>
                      <span class="flex gap-1 items-center">
                        <span class="rounded-full bg-primary size-1.5" />主根示例
                      </span>
                      <span class="flex gap-1 items-center">
                        <span class="rounded-full bg-amber-500 size-1.5" />变形示例
                      </span>
                      <span class="hidden sm:inline">· 点击上方字根可单独筛选</span>
                    </template>
                  </div>

                  <div class="gap-2 grid grid-cols-2 sm:gap-2.5 sm:grid-cols-4">
                    <div
                      v-for="ex in displayExamples"
                      :key="ex.char"
                      class="px-3 py-2.5 border rounded-xl flex flex-col gap-1 items-center relative"
                      :class="ex.isVariantExample
                        ? 'border-amber-500/35 bg-amber-500/[0.05]'
                        : 'border-border bg-muted/25'"
                    >
                      <span
                        v-if="heroTiles.length > 1 || ex.isVariantExample"
                        class="text-[10px] leading-none font-medium px-1.5 py-0.5 rounded-md flex gap-0.5 items-center right-1.5 top-1.5 absolute"
                        :class="ex.isVariantExample
                          ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                          : 'bg-primary/10 text-primary'"
                      >
                        <span>{{ ex.isVariantExample ? '变' : '主' }}</span>
                        <span class="opacity-60">·</span>
                        <RadicalGlyph :glyph="ex.sourceGlyph" />
                      </span>

                      <span class="text-xl leading-tight font-semibold mt-1">{{ ex.char }}</span>
                      <span class="text-xs tracking-wide flex gap-0.5 items-center">
                        <span
                          v-for="(seg, idx) in highlightRootSegments(ex.roots, ex.sourceGlyph)"
                          :key="`${ex.char}-${idx}`"
                          :class="seg.match
                            ? (ex.isVariantExample
                              ? 'text-amber-600 dark:text-amber-400 font-semibold'
                              : 'text-primary font-semibold')
                            : 'text-muted-foreground'"
                        >
                          <RadicalGlyph :glyph="seg.text" />
                        </span>
                      </span>
                      <span class="text-[11px] text-muted-foreground font-mono">
                        {{ ex.code }}<span v-if="ex.fullCode && ex.fullCode !== ex.code" class="opacity-60"> / {{ ex.fullCode }}</span>
                      </span>
                    </div>
                  </div>
                </template>
                <div
                  v-else-if="showExamples"
                  class="text-xs text-muted-foreground py-4 text-center border rounded-xl border-dashed bg-muted/15"
                >
                  该字根暂无常用示例字
                </div>
                <div
                  v-else
                  class="text-xs text-muted-foreground py-4 text-center border rounded-xl border-dashed bg-muted/15"
                >
                  {{ radicalsStore.prefs.hintMode === 'blind' ? '盲测模式：按错时显示示例字与答案' : '停顿或按错时浮现示例字' }}
                </div>
              </div>

              <!-- Mini Interactive QWERTY Keyboard -->
              <div class="pt-1 flex flex-col gap-2 max-w-lg w-full items-center">
                <div v-if="radicalsStore.prefs.showKeyboard" class="flex flex-col gap-1.5 w-full select-none">
                  <div
                    v-for="(row, rIdx) in QWERTY_ROWS"
                    :key="rIdx"
                    class="flex gap-1 justify-center sm:gap-1.5"
                    :class="rIdx === 1 ? 'px-3 sm:px-5' : (rIdx === 2 ? 'px-7 sm:px-10' : '')"
                  >
                    <button
                      v-for="k in row"
                      :key="k"
                      type="button"
                      class="keycap-press text-xs font-mono border rounded-lg flex flex-1 h-9 max-w-11 uppercase transition-all items-center justify-center sm:text-sm sm:h-10"
                      :class="keyButtonClass(k)"
                      @click="handleLetterInput(k)"
                    >
                      {{ k }}
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  class="text-[11px] text-muted-foreground flex gap-1 transition-colors items-center hover:text-foreground"
                  @click="radicalsStore.prefs.showKeyboard = !radicalsStore.prefs.showKeyboard"
                >
                  <Keyboard class="size-3.5" />
                  <span>{{ radicalsStore.prefs.showKeyboard ? '隐藏软键盘' : '显示软键盘' }}</span>
                </button>
              </div>
            </div>
          </div>

          <!-- Round Finished Summary -->
          <div v-else-if="isFinished" class="typing-stage-surface border rounded-2xl">
            <div class="px-5 py-6 flex flex-col gap-5 sm:px-8 sm:py-7">
              <div class="flex flex-wrap gap-2 items-center justify-between">
                <span class="text-sm text-primary font-medium">
                  本轮已完成！
                  <span class="text-xs text-muted-foreground font-normal hidden sm:inline">按 Enter 继续</span>
                </span>
                <Badge variant="secondary" class="text-xs font-normal">
                  {{ activeGroupInfo.title }}
                </Badge>
              </div>

              <div class="gap-3 grid grid-cols-2 lg:grid-cols-4">
                <div class="p-4 border border-primary/25 rounded-2xl bg-primary/6">
                  <div class="text-xs text-muted-foreground">
                    速度
                  </div>
                  <div class="text-3xl text-primary tracking-tight font-bold mt-1 tabular-nums">
                    {{ runMetrics.rpm }} <span class="text-xs text-muted-foreground font-normal">根/分</span>
                  </div>
                </div>
                <div class="p-4 border rounded-2xl bg-muted/30">
                  <div class="text-xs text-muted-foreground">
                    一次正确率
                  </div>
                  <div class="text-3xl tracking-tight font-bold mt-1 tabular-nums">
                    {{ runMetrics.accuracy }}<span class="text-lg text-muted-foreground font-normal ml-0.5">%</span>
                  </div>
                </div>
                <div class="p-4 border rounded-2xl bg-muted/20">
                  <div class="text-xs text-muted-foreground">
                    平均耗时
                  </div>
                  <div class="text-2xl font-semibold mt-1 tabular-nums">
                    {{ (runMetrics.avgMs / 1000).toFixed(1) }}<span class="text-xs text-muted-foreground font-normal ml-0.5">s/根</span>
                  </div>
                </div>
                <div class="p-4 border rounded-2xl bg-muted/20">
                  <div class="text-xs text-muted-foreground">
                    总用时 / 根数
                  </div>
                  <div class="text-xl font-semibold mt-1 tabular-nums">
                    {{ formatDuration(runMetrics.totalMs) }} · {{ runMetrics.total }}
                  </div>
                </div>
              </div>

              <div
                v-if="lastRunDelta"
                class="text-xs text-muted-foreground px-3.5 py-3 border border-emerald-500/25 rounded-xl bg-emerald-500/[0.05] flex flex-wrap gap-x-3 gap-y-1 items-center tabular-nums"
              >
                <span v-if="lastRunDelta.newlyMastered.length > 0" class="text-emerald-700 font-medium dark:text-emerald-400">
                  新标熟 +{{ lastRunDelta.newlyMastered.length }} 根
                </span>
                <span v-else>
                  本轮暂无新标熟字根
                </span>
                <span v-if="lastRunDelta.demoted.length > 0" class="text-rose-600 dark:text-rose-400">
                  回炉复习 {{ lastRunDelta.demoted.length }} 根
                </span>
                <span v-if="sessionPoolStats && sessionPoolStats.total > 0">
                  本组剩余未会 <strong class="text-foreground">{{ sessionPoolStats.remaining }}</strong> / {{ sessionPoolStats.total }} 根
                </span>
              </div>

              <div v-if="weakAttemptItems.length > 0" class="flex flex-col gap-2">
                <div class="text-xs text-muted-foreground font-medium">
                  本轮不熟字根（曾错 / 提示 / 思考偏慢）
                </div>
                <div class="flex flex-wrap gap-2">
                  <div
                    v-for="entry in weakAttemptItems"
                    :key="entry.item.id"
                    class="keycap-chip px-2.5 py-1.5 rounded-xl flex gap-2 items-center"
                  >
                    <span class="text-lg"><RadicalGlyph :glyph="entry.item.glyph" /></span>
                    <span class="text-xs text-primary font-mono font-semibold uppercase">
                      {{ radicalsStore.prefs.codeMode === 'full' ? entry.item.code : entry.item.mainKey }}
                    </span>
                    <span class="text-xs text-muted-foreground">
                      {{ entry.item.examples.slice(0, 2).map(e => e.char).join('·') }}
                    </span>
                    <span class="text-[11px] text-muted-foreground font-mono">
                      {{ (entry.elapsedMs / 1000).toFixed(1) }}s
                      <template v-if="entry.hadError">
                        · 错
                      </template>
                    </span>
                  </div>
                </div>
              </div>

              <div class="flex flex-wrap gap-2.5 items-center">
                <Button
                  v-if="nextChunk && sessionPoolStats && sessionPoolStats.remaining === 0"
                  class="keycap-press"
                  @click="goToNextChunk"
                >
                  进入下一组：{{ nextChunk.label }}
                  <ArrowRight class="ml-1 size-3.5" />
                </Button>
                <Button
                  :variant="nextChunk && sessionPoolStats && sessionPoolStats.remaining === 0 ? 'outline' : 'default'"
                  class="keycap-press"
                  @click="loadNewRound()"
                >
                  再来一组
                </Button>
                <Button
                  v-if="weakAttemptItems.length > 0"
                  variant="outline"
                  class="keycap-press"
                  @click="practiceWeakInRun"
                >
                  专练不熟字根 ({{ weakAttemptItems.length }})
                </Button>
                <Button variant="outline" class="keycap-press" @click="restartRound">
                  重练本轮
                </Button>
              </div>
            </div>
          </div>
        </TabsContent>

        <!-- Tab 2: 26-Key Reference Table -->
        <TabsContent value="reference" class="mt-0 flex flex-col gap-4">
          <div class="p-3.5 border rounded-2xl bg-card flex flex-col gap-3 sm:p-4">
            <div class="flex flex-wrap gap-2.5 items-center justify-between">
              <div class="no-scrollbar p-0.5 border rounded-lg bg-background flex flex-nowrap gap-0.5 max-w-full items-center overflow-x-auto sm:flex-wrap">
                <button
                  v-for="tab in ([
                    { id: 'all', label: '全部' },
                    { id: 'unseen', label: '未练' },
                    { id: 'weak', label: '薄弱' },
                    { id: 'learning', label: '巩固' },
                    { id: 'mastered', label: '已会' },
                  ] as const)"
                  :key="tab.id"
                  type="button"
                  class="text-xs px-2.5 py-1 rounded-md shrink-0 transition-colors tabular-nums"
                  :class="refFilter === tab.id
                    ? 'bg-primary text-primary-foreground font-medium'
                    : 'text-muted-foreground hover:text-foreground hover:bg-muted/60'"
                  @click="refFilter = tab.id"
                >
                  {{ tab.label }} {{ refFilterCounts[tab.id] }}
                </button>
              </div>

              <div class="flex flex-1 gap-2 items-center justify-end sm:flex-none">
                <div class="flex-1 relative sm:w-52">
                  <Search class="text-muted-foreground size-3.5 pointer-events-none left-2.5 top-1/2 absolute -translate-y-1/2" />
                  <Input
                    v-model="refSearch"
                    placeholder="搜字根、编码或示例字…"
                    class="text-xs pl-8 h-8"
                  />
                </div>

                <template v-if="radicalsStore.summary.tracked > 0">
                  <div v-if="confirmingClear" class="flex gap-1 items-center">
                    <Button variant="destructive" size="sm" class="text-xs h-8" @click="clearMasteryConfirmed">
                      确认清空
                    </Button>
                    <Button variant="ghost" size="sm" class="text-xs text-muted-foreground h-8" @click="confirmingClear = false">
                      取消
                    </Button>
                  </div>
                  <Button
                    v-else
                    variant="ghost"
                    size="sm"
                    class="text-xs text-muted-foreground h-8"
                    @click="confirmingClear = true"
                  >
                    <RotateCcw class="mr-1 size-3.5" />
                    清空
                  </Button>
                </template>
              </div>
            </div>

            <!-- QWERTY quick filter strip -->
            <div class="flex flex-wrap gap-1 items-center">
              <button
                type="button"
                class="text-[11px] px-2 py-1 border rounded-md transition-colors"
                :class="refSelectedKey === null
                  ? 'border-primary/60 bg-primary/10 text-primary font-medium'
                  : 'border-border bg-background text-muted-foreground hover:text-foreground'"
                @click="refSelectedKey = null"
              >
                全部键
              </button>
              <button
                v-for="k in QWERTY_KEYS"
                :key="`jump-${k}`"
                type="button"
                class="text-[11px] font-mono px-2 py-1 border rounded-md uppercase transition-colors"
                :class="refSelectedKey === k
                  ? 'border-primary/60 bg-primary/10 text-primary font-semibold'
                  : 'border-border bg-background text-muted-foreground hover:text-foreground'"
                @click="refSelectedKey = refSelectedKey === k ? null : k"
              >
                {{ k }}
              </button>
            </div>
          </div>

          <div
            v-if="refKeyGroups.length === 0"
            class="text-sm text-muted-foreground py-12 text-center border rounded-2xl bg-card"
          >
            没有匹配的字根
          </div>

          <div v-else class="gap-3.5 grid lg:grid-cols-3 md:grid-cols-2">
            <Card v-for="group in refKeyGroups" :key="group.key" class="rounded-2xl">
              <CardHeader class="pb-2.5 flex flex-row gap-2 items-center justify-between">
                <div class="flex gap-2 items-center">
                  <span class="keycap-chip text-sm text-primary font-bold font-mono rounded-lg flex size-7 uppercase items-center justify-center">
                    {{ group.key }}
                  </span>
                  <CardTitle class="text-sm font-medium tabular-nums">
                    {{ group.mastered }}/{{ group.total }} 已会
                  </CardTitle>
                </div>
                <Button size="sm" variant="outline" class="text-xs px-2.5 h-7" @click="practiceKey(group.key)">
                  练此键
                  <ArrowRight class="ml-1 size-3" />
                </Button>
              </CardHeader>
              <CardContent class="flex flex-col gap-1.5">
                <button
                  v-for="entry in group.entries"
                  :key="entry.id"
                  type="button"
                  class="px-2.5 py-2 text-left border rounded-xl flex gap-2.5 transition-all items-center justify-between"
                  :class="STATUS_META[radicalsStore.getStatus(entry.id)].chipClass"
                  :title="`${entry.glyph} (${entry.code.toUpperCase()}) · ${STATUS_META[radicalsStore.getStatus(entry.id)].label} · 点击切换熟根`"
                  @click="radicalsStore.toggleMastered(entry.id)"
                >
                  <div class="flex gap-2 min-w-0 items-center">
                    <span
                      class="rounded-full shrink-0 size-1.5"
                      :class="STATUS_META[radicalsStore.getStatus(entry.id)].dotClass"
                    />
                    <span class="text-lg shrink-0"><RadicalGlyph :glyph="entry.glyph" /></span>
                    <span class="text-xs text-primary font-mono font-semibold shrink-0 uppercase">
                      {{ entry.code }}
                    </span>
                    <span v-if="entry.variants.length > 0" class="text-xs text-muted-foreground/80 truncate">
                      ({{ entry.variants.slice(0, 3).map(v => v.glyph).join('') }})
                    </span>
                  </div>
                  <span class="text-xs text-muted-foreground shrink-0">
                    {{ entry.examples.slice(0, 3).map(e => e.char).join(' ') }}
                  </span>
                </button>
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>
    </template>
  </div>
</template>
