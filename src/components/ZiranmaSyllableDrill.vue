<script setup lang="ts">
import type { ZiranmaDrillSnapshot, ZiranmaSyllableSession } from '@/engine/ziranma-drill'
import type { ZiranmaRunMasteryDelta, ZiranmaSyllableInfo } from '@/engine/ziranma-mastery'
import { ArrowLeft, Check, CheckCircle2, Flame, ListChecks, RotateCcw } from '@lucide/vue'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import ZiranmaSyllableMasteryDialog from '@/components/ZiranmaSyllableMasteryDialog.vue'
import { createZiranmaSyllableSession } from '@/engine/ziranma-drill'
import { selectAdaptiveZiranmaSyllables } from '@/engine/ziranma-mastery'
import { playCommitSound, playErrorSound, playKeyClick } from '@/lib/sound'
import { useZiranmaMasteryStore } from '@/stores/ziranma-mastery'

const props = defineProps<{
  title: string
  subtitle: string
  pool: readonly ZiranmaSyllableInfo[]
}>()

const emit = defineEmits<{
  close: []
}>()

const settings = useSettingsStore()
const ziranmaMastery = useZiranmaMasteryStore()

type DrillHintMode = 'hesitate' | 'always' | 'blind'
const ROUND_COUNTS = [15, 30, 50] as const

const hintMode = ref<DrillHintMode>('hesitate')
const roundCount = ref<number>(30)
const hintRevealed = ref(false)
const feedbackState = ref<'idle' | 'correct' | 'wrong'>('idle')
const lastErrorPosition = ref<'initial' | 'final' | null>(null)
const allMasteredState = ref(false)
const dialogOpen = ref(false)
const dialogDirty = ref(false)
const forceIncludeMasteredOnce = ref(false)
const markedFlashSyllable = ref<string | null>(null)
const hasRecordedRun = ref(false)
const lastRunDelta = ref<ZiranmaRunMasteryDelta | null>(null)

const sessionRef = shallowRef<ZiranmaSyllableSession | null>(null)
const snapshot = ref<ZiranmaDrillSnapshot | null>(null)

let hesitateTimer: ReturnType<typeof setTimeout> | null = null
let flashTimer: ReturnType<typeof setTimeout> | null = null
let markedFlashTimer: ReturnType<typeof setTimeout> | null = null

const poolStats = computed(() => ziranmaMastery.getPoolStats(props.pool.map(item => item.syllable)))

const showHint = computed(() => {
  if (hintMode.value === 'always')
    return true
  if (hintMode.value === 'hesitate')
    return hintRevealed.value
  return false
})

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
    sessionRef.value?.markHintRevealed()
  }, settings.state.hesitateMs)
}

function startDeck(items: readonly ZiranmaSyllableInfo[]): void {
  clearTimers()
  hasRecordedRun.value = false
  lastRunDelta.value = null
  lastErrorPosition.value = null
  markedFlashSyllable.value = null
  allMasteredState.value = false
  sessionRef.value = createZiranmaSyllableSession(items)
  snapshot.value = sessionRef.value.getSnapshot()
  feedbackState.value = 'idle'
  scheduleHint()
}

function startAdaptiveRound(overrideIncludeMastered = false): void {
  const effectiveSkip = settings.state.skipMasteredSyllables && !overrideIncludeMastered && !forceIncludeMasteredOnce.value
  const selected = selectAdaptiveZiranmaSyllables(props.pool, roundCount.value, ziranmaMastery.records, {
    skipMastered: effectiveSkip,
    rules: ziranmaMastery.rules,
  })
  if (selected.allMastered && effectiveSkip) {
    clearTimers()
    sessionRef.value = null
    snapshot.value = null
    lastRunDelta.value = null
    allMasteredState.value = true
    return
  }
  startDeck(selected.items)
}

function reviewFullPoolOnce(): void {
  forceIncludeMasteredOnce.value = true
  startAdaptiveRound(true)
}

function nextRound(): void {
  forceIncludeMasteredOnce.value = false
  startAdaptiveRound()
}

function practiceWeak(): void {
  const weak = snapshot.value?.weakItems.map(r => r.item) ?? []
  if (weak.length === 0) {
    nextRound()
    return
  }
  startDeck(weak)
}

function markCurrentMastered(): void {
  const syl = snapshot.value?.currentItem?.syllable
  if (!syl)
    return
  ziranmaMastery.setManualState(syl, 'mastered')
  markedFlashSyllable.value = syl
  if (markedFlashTimer !== null)
    clearTimeout(markedFlashTimer)
  markedFlashTimer = setTimeout(() => {
    markedFlashSyllable.value = null
  }, 1400)
}

function toggleSkipMastered(): void {
  settings.state.skipMasteredSyllables = !settings.state.skipMasteredSyllables
  forceIncludeMasteredOnce.value = false
  startAdaptiveRound()
}

function openDialog(): void {
  dialogDirty.value = false
  dialogOpen.value = true
}

function onDialogChanged(): void {
  dialogDirty.value = true
}

function onDialogOpenChange(open: boolean): void {
  dialogOpen.value = open
  if (!open && dialogDirty.value) {
    dialogDirty.value = false
    if (!snapshot.value || snapshot.value.isFinished || allMasteredState.value) {
      startAdaptiveRound()
    }
  }
}

function recordRunIfNeeded(): void {
  const snap = snapshot.value
  if (!snap || !snap.isFinished || hasRecordedRun.value || snap.records.length === 0)
    return
  hasRecordedRun.value = true
  lastRunDelta.value = ziranmaMastery.recordDirectSession(
    snap.records.map(rec => ({
      syllable: rec.syllable,
      reactionMs: rec.reactionMs,
      wrongCount: rec.wrongCount,
      initialWrongCount: rec.initialWrongCount,
      finalWrongCount: rec.finalWrongCount,
      usedHint: rec.usedHint,
    })),
    hintMode.value === 'always',
  )
}

function onKeydown(e: KeyboardEvent): void {
  if (dialogOpen.value)
    return
  if (e.ctrlKey || e.metaKey || e.altKey)
    return

  if (allMasteredState.value && e.key === 'Enter') {
    e.preventDefault()
    if (poolStats.value.total > 0)
      reviewFullPoolOnce()
    return
  }

  if (!sessionRef.value || !snapshot.value)
    return

  if (snapshot.value.isFinished && e.key === 'Enter') {
    e.preventDefault()
    nextRound()
    return
  }

  if (e.key === 'Tab')
    e.preventDefault()

  const result = sessionRef.value.handleKey(e.key)
  snapshot.value = sessionRef.value.getSnapshot()

  if (result.event === 'noop')
    return

  if (result.event === 'compose') {
    lastErrorPosition.value = null
    if (settings.state.keySound)
      playKeyClick()
    return
  }

  if (result.event === 'correct' || result.event === 'finish') {
    lastErrorPosition.value = null
    if (settings.state.keySound)
      playCommitSound()
    feedbackState.value = 'correct'
    if (flashTimer !== null)
      clearTimeout(flashTimer)
    flashTimer = setTimeout(() => {
      feedbackState.value = 'idle'
    }, 180)
    if (result.event === 'finish') {
      clearTimers()
      recordRunIfNeeded()
      return
    }
    scheduleHint()
    return
  }

  if (result.event === 'wrong') {
    lastErrorPosition.value = result.errorPosition ?? null
    if (settings.state.keySound)
      playErrorSound()
    feedbackState.value = 'wrong'
    hintRevealed.value = true
    sessionRef.value.markHintRevealed()
    if (flashTimer !== null)
      clearTimeout(flashTimer)
    flashTimer = setTimeout(() => {
      feedbackState.value = 'idle'
    }, 260)
  }
}

watch(hintMode, () => scheduleHint())
watch(roundCount, () => nextRound())

onMounted(() => {
  startAdaptiveRound()
  window.addEventListener('keydown', onKeydown)
})

onUnmounted(() => {
  window.removeEventListener('keydown', onKeydown)
  clearTimers()
  if (markedFlashTimer !== null)
    clearTimeout(markedFlashTimer)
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
        <Button
          :variant="settings.state.skipMasteredSyllables ? 'secondary' : 'outline'"
          size="sm"
          class="text-xs h-8"
          @click="toggleSkipMastered"
        >
          {{ settings.state.skipMasteredSyllables ? '跳过已会' : '包含已会' }}
        </Button>

        <Button
          :variant="settings.state.ziranmaShowPinyinInDrill ? 'secondary' : 'outline'"
          size="sm"
          class="text-xs h-8"
          @click="settings.state.ziranmaShowPinyinInDrill = !settings.state.ziranmaShowPinyinInDrill"
        >
          {{ settings.state.ziranmaShowPinyinInDrill ? '显示拼音' : '隐藏拼音' }}
        </Button>

        <div class="p-0.5 border rounded-lg bg-muted/40 flex gap-0.5 items-center">
          <button
            v-for="n in ROUND_COUNTS"
            :key="n"
            type="button"
            class="text-xs px-2 py-1 rounded-md transition-colors tabular-nums"
            :class="roundCount === n
              ? 'bg-background text-foreground font-medium shadow-sm'
              : 'text-muted-foreground hover:text-foreground'"
            @click="roundCount = n"
          >
            {{ n }}
          </button>
        </div>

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

        <Button variant="outline" size="sm" class="text-xs h-8" @click="openDialog">
          <ListChecks class="mr-1 size-3.5" />
          音节表
        </Button>

        <Button variant="outline" size="sm" class="text-xs h-8" @click="nextRound">
          <RotateCcw class="mr-1 size-3.5" />
          换一组
        </Button>
      </div>
    </div>

    <!-- Stats Strip -->
    <div class="px-1 flex flex-wrap gap-5 items-center justify-between">
      <div v-if="snapshot" class="flex flex-wrap gap-5 items-center">
        <span class="text-sm text-muted-foreground tabular-nums">
          进度 <strong class="text-foreground">{{ Math.min(snapshot.cursor, snapshot.total) }} / {{ snapshot.total }}</strong>
        </span>
        <span class="text-sm text-muted-foreground tabular-nums">
          正确率 <strong class="text-foreground">{{ snapshot.accuracy }}%</strong>
        </span>
        <span class="text-sm text-muted-foreground tabular-nums">
          平均反应 <strong class="text-foreground">{{ snapshot.avgReactionMs }}ms</strong>
        </span>
        <span class="text-xs text-muted-foreground tabular-nums">
          声母错 {{ snapshot.totalInitialErrors }} · 韵母错 {{ snapshot.totalFinalErrors }}
        </span>
        <Badge v-if="snapshot.streak > 1" variant="secondary" class="gap-1">
          <Flame class="text-amber-500 size-3.5" />
          连对 {{ snapshot.streak }}
        </Badge>
      </div>
      <div v-else />

      <Badge variant="secondary" class="text-xs font-normal tabular-nums">
        本池已会 {{ poolStats.mastered }}/{{ poolStats.total }} · 剩 {{ poolStats.remaining }}
      </Badge>
    </div>

    <!-- All Mastered Card -->
    <Card v-if="allMasteredState" class="border shadow-sm">
      <CardContent class="px-6 py-12 text-center flex flex-col gap-4 items-center">
        <div class="text-emerald-600 rounded-full bg-emerald-500/12 flex size-12 items-center justify-center dark:text-emerald-400">
          <CheckCircle2 class="size-6" />
        </div>
        <div class="flex flex-col gap-1.5">
          <h3 class="text-lg font-semibold">
            <template v-if="poolStats.total === 0">
              目前没有需要专项攻克的音节
            </template>
            <template v-else>
              「{{ title }}」音节已全部掌握
            </template>
          </h3>
          <p class="text-sm text-muted-foreground max-w-md">
            <template v-if="poolStats.total === 0">
              太棒了！你在直测或文章跟打中出错、偏慢的音节会自动收录到这里。
            </template>
            <template v-else>
              本池 {{ poolStats.total }} 个音节已全部标熟并自动跳过，你可以全量复习或管理音节表。
            </template>
          </p>
        </div>
        <div class="mt-2 flex flex-wrap gap-3 items-center justify-center">
          <Button v-if="poolStats.total > 0" @click="reviewFullPoolOnce">
            全量复习本池（含已会）
          </Button>
          <Button v-if="poolStats.total > 0" variant="outline" @click="openDialog">
            管理音节表
          </Button>
          <Button variant="outline" @click="emit('close')">
            返回专项页
          </Button>
        </div>
      </CardContent>
    </Card>

    <!-- Active Drill Body -->
    <Card
      v-else-if="snapshot && !snapshot.isFinished && snapshot.currentItem"
      class="border shadow-sm transition-colors duration-150"
      :class="{
        'border-emerald-500/60 bg-emerald-500/5': feedbackState === 'correct',
        'border-destructive/70 bg-destructive/5': feedbackState === 'wrong',
      }"
    >
      <CardContent class="py-12 flex flex-col gap-4 items-center justify-center sm:py-16">
        <div class="flex gap-3 items-center">
          <span class="text-6xl font-semibold select-none sm:text-7xl">
            {{ snapshot.currentItem.sampleChar }}
          </span>
          <div class="flex flex-col gap-1 items-start">
            <span
              v-if="settings.state.ziranmaShowPinyinInDrill"
              class="text-2xl text-foreground/85 font-medium font-mono"
            >
              {{ snapshot.currentItem.syllable }}
            </span>
            <Button
              variant="ghost"
              size="sm"
              class="text-xs px-2 h-7"
              :class="markedFlashSyllable === snapshot.currentItem.syllable || ziranmaMastery.isMastered(snapshot.currentItem.syllable)
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-muted-foreground hover:text-foreground'"
              title="手动标熟该音节，后续自动跳过"
              @click="markCurrentMastered"
            >
              <Check class="mr-0.5 size-3.5" />
              {{ markedFlashSyllable === snapshot.currentItem.syllable ? '已标熟' : (ziranmaMastery.isMastered(snapshot.currentItem.syllable) ? '已会' : '标熟') }}
            </Button>
          </div>
        </div>

        <div class="flex flex-wrap gap-2 min-h-8 items-center justify-center">
          <span
            v-if="snapshot.buffer"
            class="text-sm text-primary font-mono px-2.5 py-0.5 border border-primary/40 rounded-md bg-primary/10 uppercase"
          >
            {{ snapshot.buffer }}_
          </span>
          <Badge v-if="showHint" variant="secondary" class="text-sm font-mono px-3 py-1 uppercase">
            {{ snapshot.currentItem.acceptedCodes.join(' / ') }}
          </Badge>
          <span
            v-if="feedbackState === 'wrong' && lastErrorPosition"
            class="text-xs text-destructive font-medium"
          >
            {{ lastErrorPosition === 'initial' ? '声母键不对' : '韵母键不对' }}
          </span>
          <span v-else-if="!showHint && !snapshot.buffer" class="text-xs text-muted-foreground">
            {{ hintMode === 'always' ? '' : (hintMode === 'blind' ? '直接敲击 2 个双拼键位（英文键盘即可）' : '卡顿或按错自动提示双拼码') }}
          </span>
        </div>

        <span
          v-if="hintMode === 'always' && settings.state.skipMasteredSyllables"
          class="text-[11px] text-amber-600/90 dark:text-amber-400/90"
        >
          「始终显示」模式不自动标熟，切换「卡顿提示」或「纯盲测」即可自动过筛
        </span>
      </CardContent>
    </Card>

    <!-- Finished Summary -->
    <Card v-else-if="snapshot && snapshot.isFinished">
      <CardContent class="py-8 flex flex-col gap-6">
        <div class="gap-4 grid lg:grid-cols-4 sm:grid-cols-2">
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
              声母错 / 韵母错
            </div>
            <div class="text-3xl font-bold mt-1 tabular-nums">
              {{ snapshot.totalInitialErrors }}
              <span class="text-lg text-muted-foreground font-normal">/ {{ snapshot.totalFinalErrors }}</span>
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

        <div
          v-if="lastRunDelta"
          class="px-4 py-3 border rounded-xl bg-emerald-500/[0.04] flex flex-wrap gap-3 items-center justify-between"
        >
          <div class="text-xs text-muted-foreground flex flex-wrap gap-x-3 gap-y-1 items-center tabular-nums">
            <span v-if="lastRunDelta.newlyMastered.length > 0" class="text-emerald-700 font-medium dark:text-emerald-400">
              新标熟 +{{ lastRunDelta.newlyMastered.length }} 音节
              <span class="text-muted-foreground font-mono font-normal">（{{ lastRunDelta.newlyMastered.slice(0, 8).join(' ') }}{{ lastRunDelta.newlyMastered.length > 8 ? '…' : '' }}）</span>
            </span>
            <span v-else-if="lastRunDelta.skippedAutoMasterBecauseFullHint" class="text-amber-600 dark:text-amber-400">
              「始终显示」模式下不自动标熟
            </span>
            <span v-else>
              本轮暂无新标熟音节
            </span>
            <span v-if="lastRunDelta.demoted.length > 0" class="text-rose-600 dark:text-rose-400">
              回炉 {{ lastRunDelta.demoted.length }} 音节
            </span>
            <span v-if="lastRunDelta.weakFinalKeys.length > 0" class="text-rose-600 dark:text-rose-400">
              薄弱韵母键：{{ lastRunDelta.weakFinalKeys.map(k => k.toUpperCase()).join(' ') }}
            </span>
            <span>
              本池剩余 <strong class="text-foreground">{{ poolStats.remaining }}</strong> / {{ poolStats.total }}
            </span>
          </div>
        </div>

        <div v-if="snapshot.weakItems.length > 0" class="flex flex-col gap-2">
          <div class="text-sm font-medium">
            本轮薄弱 / 偏慢音节
          </div>
          <div class="flex flex-wrap gap-2">
            <div
              v-for="rec in snapshot.weakItems.slice(0, 12)"
              :key="rec.syllable"
              class="px-2.5 py-1.5 border rounded-lg bg-background flex gap-2 items-baseline"
            >
              <span class="font-semibold">{{ rec.item.sampleChar }}</span>
              <span class="text-xs text-muted-foreground font-mono">{{ rec.syllable }}</span>
              <span class="text-xs text-primary font-mono font-semibold uppercase">{{ rec.item.primaryCode }}</span>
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
          <Button @click="nextRound">
            再来一组（跳过已会 · Enter）
          </Button>
          <Button v-if="snapshot.weakItems.length > 0" variant="secondary" @click="practiceWeak">
            专练本轮错慢音节
          </Button>
          <Button variant="outline" @click="openDialog">
            管理音节表
          </Button>
          <Button variant="outline" @click="emit('close')">
            返回专项列表
          </Button>
        </div>
      </CardContent>
    </Card>

    <ZiranmaSyllableMasteryDialog
      :open="dialogOpen"
      :title="title"
      :items="pool"
      @update:open="onDialogOpenChange"
      @changed="onDialogChanged"
    />
  </div>
</template>
