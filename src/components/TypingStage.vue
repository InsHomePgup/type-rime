<script setup lang="ts">
import type { DictionaryIndex } from '@/engine/dictionary'
import type { ArticleItem, SchemeId } from '@/engine/types'
import type { HintMode, TypingSession, TypingSnapshot } from '@/engine/typing-session'
import {
  Eye,
  Keyboard,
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
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  buildDrillText,
  getCandidateSelectorLabel,
  getPresetOptions,
  SCHEME_META,
} from '@/engine/scheme'
import { SCHEME_IDS } from '@/engine/types'
import { createTypingSession } from '@/engine/typing-session'
import { playCommitSound, playErrorSound, playKeyClick } from '@/lib/sound'

const props = defineProps<{
  index: DictionaryIndex
  articles: ArticleItem[]
}>()

const settings = useSettingsStore()
const articlesStore = useArticlesStore()

const HINT_OPTIONS: Array<{ id: HintMode, label: string }> = [
  { id: 'full', label: '全显' },
  { id: 'structure', label: '拆解·注音' },
  { id: 'hesitate', label: '卡顿浮现' },
  { id: 'blind', label: '盲打' },
]

const CHAR_COUNTS = [15, 30, 60] as const

const sessionRef = shallowRef<TypingSession | null>(null)
const snapshot = ref<TypingSnapshot | null>(null)
const currentTitle = ref('')
const currentText = ref('')
const isArticleMode = ref(false)
const pressedKey = ref<string | null>(null)
const errorFlash = ref(false)
const hintRevealedByHesitate = ref(false)
const imeInputRef = useTemplateRef<HTMLInputElement>('imeInputRef')
const imeDraft = ref('')
const isComposingIme = ref(false)

let hesitateTimer: ReturnType<typeof setTimeout> | null = null
let pressedTimer: ReturnType<typeof setTimeout> | null = null
let tickTimer: ReturnType<typeof setInterval> | null = null

const allArticles = computed(() => [
  ...articlesStore.customArticles,
  ...props.articles,
])

const presetOptions = computed(() => getPresetOptions(settings.state.scheme, allArticles.value))

const isActivelyTyping = computed(() => {
  return Boolean(snapshot.value && snapshot.value.elapsedMs > 0 && !snapshot.value.isFinished)
})

const shouldDimChrome = computed(() => settings.state.zenMode && isActivelyTyping.value)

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
}

function startSession(text: string, title: string, isArticle: boolean): void {
  currentText.value = text
  currentTitle.value = title
  isArticleMode.value = isArticle
  sessionRef.value = createTypingSession(text, props.index, {
    scheme: settings.state.scheme,
    inputMode: settings.state.inputMode,
    tigerAutoCommit4: settings.state.tigerAutoCommit4,
    skipPunctuation: settings.state.skipPunctuation,
  })
  errorFlash.value = false
  imeDraft.value = ''
  syncSnapshot()
  scheduleHesitateHint()
  if (settings.state.inputMode === 'ime') {
    nextTick(() => imeInputRef.value?.focus())
  }
}

function loadNewDrill(): void {
  const validPreset = presetOptions.value.some(opt => opt.id === settings.state.presetId)
  if (!validPreset)
    settings.state.presetId = 'freq-100'
  const drill = buildDrillText(
    settings.state.scheme,
    settings.state.presetId,
    settings.state.charCount,
    props.index,
    allArticles.value,
  )
  startSession(drill.text, drill.title, drill.isArticle)
}

function restartCurrent(): void {
  if (!currentText.value) {
    loadNewDrill()
    return
  }
  startSession(currentText.value, currentTitle.value, isArticleMode.value)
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
  startSession(repeated.join(''), '本轮错慢字强化', false)
}

function switchScheme(scheme: SchemeId): void {
  if (settings.state.scheme === scheme)
    return
  settings.state.scheme = scheme
  if (scheme !== 'tiger' && settings.state.presetId === 'tiger-one') {
    settings.state.presetId = 'freq-100'
  }
  loadNewDrill()
}

function triggerErrorFlash(): void {
  errorFlash.value = true
  hintRevealedByHesitate.value = true
  sessionRef.value?.markHintRevealed()
  setTimeout(() => {
    errorFlash.value = false
  }, 240)
}

function handleFeedback(event: string): void {
  if (!settings.state.keySound) {
    if (event === 'commit-wrong')
      triggerErrorFlash()
    return
  }
  if (event === 'compose' || event === 'backspace' || event === 'clear') {
    playKeyClick()
  }
  else if (event === 'commit-correct' || event === 'finish') {
    playCommitSound()
  }
  else if (event === 'commit-wrong') {
    playErrorSound()
    triggerErrorFlash()
  }
}

function onGlobalKeydown(e: KeyboardEvent): void {
  if (e.ctrlKey || e.metaKey || e.altKey)
    return

  const target = e.target as HTMLElement | null
  const isFormField = Boolean(
    target && (
      target.tagName === 'INPUT'
      || target.tagName === 'TEXTAREA'
      || target.tagName === 'SELECT'
      || target.getAttribute('role') === 'combobox'
    ),
  )

  if (snapshot.value?.isFinished && e.key === 'Enter' && !isFormField) {
    e.preventDefault()
    loadNewDrill()
    return
  }

  if (settings.state.inputMode === 'ime')
    return

  if (isFormField)
    return

  if (!sessionRef.value)
    return

  if (e.key === ' ' || e.key === 'Tab')
    e.preventDefault()

  pressedKey.value = e.key
  if (pressedTimer !== null)
    clearTimeout(pressedTimer)
  pressedTimer = setTimeout(() => {
    pressedKey.value = null
  }, 110)

  const beforeCursor = snapshot.value?.cursor ?? 0
  const beforeWrong = snapshot.value
    ? snapshot.value.totalKeystrokes
    : 0
  const result = sessionRef.value.handleKey(e.key)
  syncSnapshot()

  if (result.event === 'noop')
    return

  handleFeedback(result.event)

  // 如果敲错了字母但未触发 commit-wrong，则在卡顿浮现模式下立即浮现提示
  const after = snapshot.value
  if (
    after
    && result.event === 'compose'
    && after.totalKeystrokes > beforeWrong
    && after.nextExpectedKey === 'Backspace'
  ) {
    hintRevealedByHesitate.value = true
    sessionRef.value.markHintRevealed()
    if (settings.state.keySound)
      playErrorSound()
  }

  if (after && after.cursor !== beforeCursor) {
    scheduleHesitateHint()
  }
  else if (after?.isFinished) {
    clearHesitateTimer()
  }
}

function onImeCompositionEnd(e: CompositionEvent): void {
  isComposingIme.value = false
  if (!sessionRef.value || !e.data)
    return
  const result = sessionRef.value.commitImeText(e.data)
  imeDraft.value = ''
  syncSnapshot()
  handleFeedback(result.event)
  scheduleHesitateHint()
}

function onImeInput(e: Event): void {
  if (isComposingIme.value || !sessionRef.value)
    return
  const input = e.target as HTMLInputElement
  const value = input.value
  if (!value)
    return
  const result = sessionRef.value.commitImeText(value)
  imeDraft.value = ''
  input.value = ''
  syncSnapshot()
  handleFeedback(result.event)
  scheduleHesitateHint()
}

function focusStage(): void {
  if (settings.state.inputMode === 'ime') {
    imeInputRef.value?.focus()
  }
}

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

const formatElapsed = computed(() => {
  const ms = snapshot.value?.elapsedMs ?? 0
  const totalSec = Math.floor(ms / 1000)
  const min = Math.floor(totalSec / 60)
  const sec = totalSec % 60
  return min > 0
    ? `${min}:${String(sec).padStart(2, '0')}`
    : `${sec}s`
})

watch(() => settings.state.presetId, () => loadNewDrill())
watch(() => settings.state.charCount, () => {
  if (!isArticleMode.value)
    loadNewDrill()
})
watch(() => [settings.state.inputMode, settings.state.tigerAutoCommit4, settings.state.skipPunctuation], () => {
  restartCurrent()
})
watch(() => settings.state.hintMode, () => {
  scheduleHesitateHint()
})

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
  if (pressedTimer !== null)
    clearTimeout(pressedTimer)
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
      <!-- Scheme switcher -->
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
          <SelectTrigger class="text-xs h-9 w-48 sm:text-sm">
            <SelectValue placeholder="选择练习内容" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem v-for="opt in presetOptions" :key="opt.id" :value="opt.id">
              {{ opt.label }}
            </SelectItem>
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

      <!-- Hint & Engine Controls -->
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
          variant="outline"
          size="sm"
          class="text-xs h-8"
          @click="settings.state.inputMode = settings.state.inputMode === 'simulator' ? 'ime' : 'simulator'"
        >
          {{ settings.state.inputMode === 'simulator' ? '模拟引擎' : '系统真打' }}
        </Button>

        <div class="flex gap-0.5 items-center">
          <Button
            variant="ghost"
            size="icon"
            class="size-8"
            :class="settings.state.showKeyboard ? 'text-primary' : 'text-muted-foreground'"
            title="显示/隐藏虚拟键盘"
            @click="settings.state.showKeyboard = !settings.state.showKeyboard"
          >
            <Keyboard class="size-4" />
          </Button>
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
            title="重打本组"
            @click="restartCurrent"
          >
            <RotateCcw class="size-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            class="size-8"
            title="换一组新内容"
            @click="loadNewDrill"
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
          <span class="text-xl font-medium tabular-nums">{{ snapshot.accuracy }}%</span>
          <span class="text-xs text-muted-foreground">准确率</span>
        </div>
        <div class="flex gap-1.5 items-baseline">
          <span class="text-xl font-medium tabular-nums">{{ snapshot.avgCodeLength }}</span>
          <span class="text-xs text-muted-foreground">均码</span>
        </div>
        <div class="flex gap-1.5 items-baseline">
          <span class="text-sm text-muted-foreground tabular-nums">
            {{ snapshot.completedCount }} / {{ snapshot.totalTypableCount }} · {{ formatElapsed }}
          </span>
        </div>
      </div>

      <Badge variant="secondary" class="text-xs">
        {{ currentTitle }}
      </Badge>
    </div>

    <!-- Main Stage Card -->
    <Card
      v-if="snapshot"
      class="border shadow-sm transition-colors overflow-hidden"
      :class="errorFlash ? 'border-destructive/70 bg-destructive/5' : ''"
      @click="focusStage"
    >
      <!-- Fixed-height Hint & Candidate Bar -->
      <div class="px-5 py-2.5 border-b bg-muted/25 flex flex-wrap gap-3 min-h-14 items-center justify-between">
        <!-- Progressive Hint -->
        <div class="flex flex-wrap gap-2.5 min-h-8 items-center">
          <template v-if="snapshot.targetHint && !snapshot.isFinished">
            <span class="text-lg leading-none font-semibold px-2 py-1 border rounded-md bg-background">
              {{ snapshot.targetChar }}
            </span>

            <template v-if="showHintBody">
              <!-- Tiger hint -->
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

              <!-- Ziranma hint -->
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

              <!-- Quanpin hint -->
              <template v-else>
                <span v-if="showCodeText" class="text-sm text-primary font-mono font-semibold">
                  {{ snapshot.targetHint.pinyinDisplay }}
                </span>
                <span v-else class="text-xs text-muted-foreground font-mono">
                  首字母 {{ snapshot.targetHint.primaryCode[0]?.toUpperCase() }}
                </span>
                <span
                  v-if="showCodeText && snapshot.targetHint.selectorHint"
                  class="text-xs text-amber-600 px-1.5 py-0.5 rounded bg-amber-500/10 dark:text-amber-400"
                >
                  {{ snapshot.targetHint.selectorHint }} 选
                </span>
              </template>
            </template>

            <span v-else class="text-xs text-muted-foreground">
              {{ settings.state.hintMode === 'blind' ? '盲打中' : '卡顿或打错自动浮现提示' }}
            </span>
          </template>
          <span v-else-if="snapshot.isFinished" class="text-sm text-primary font-medium">
            本组已完成！按 Enter 再来一组
          </span>
        </div>

        <!-- Simulator Candidate Bar -->
        <div
          v-if="settings.state.inputMode === 'simulator'"
          class="flex flex-wrap gap-2 min-h-8 items-center"
        >
          <span
            v-if="snapshot.buffer"
            class="text-sm font-mono px-2 py-0.5 border rounded"
            :class="snapshot.candidates.length === 0
              ? 'border-destructive text-destructive bg-destructive/10'
              : 'border-primary/40 text-primary bg-primary/10'"
          >
            {{ snapshot.buffer }}
          </span>
          <span
            v-else
            class="text-xs text-muted-foreground"
          >
            直接敲击键盘开始输入…
          </span>

          <div v-if="snapshot.buffer && snapshot.candidates.length > 0" class="flex flex-wrap gap-1.5 items-center">
            <span
              v-for="(cand, idx) in snapshot.candidates.slice(0, 6)"
              :key="`${cand}-${idx}`"
              class="text-sm px-1.5 py-0.5 rounded flex gap-1 items-baseline"
              :class="cand === snapshot.targetChar
                ? 'bg-primary/15 text-primary font-semibold'
                : 'text-foreground/80'"
            >
              <span class="text-[10px] text-muted-foreground font-mono">
                {{ getCandidateSelectorLabel(settings.state.scheme, idx) }}
              </span>
              <span>{{ cand }}</span>
            </span>
          </div>
          <span
            v-else-if="snapshot.buffer && snapshot.candidates.length === 0"
            class="text-xs text-destructive"
          >
            空码（按空格或 Tab 清屏）
          </span>
        </div>

        <!-- System IME Mode Input -->
        <div v-else class="flex gap-2 items-center">
          <input
            ref="imeInputRef"
            v-model="imeDraft"
            type="text"
            placeholder="切到系统输入法直接输入…"
            class="text-sm px-3 py-1 outline-none border rounded-lg bg-background w-56 focus:border-primary"
            @compositionstart="isComposingIme = true"
            @compositionend="onImeCompositionEnd"
            @input="onImeInput"
          >
        </div>
      </div>

      <!-- Text Stream -->
      <CardContent class="px-6 py-8 sm:px-8 sm:py-10">
        <div
          v-if="!snapshot.isFinished"
          class="text-2xl leading-[2.2] tracking-[0.08em] font-normal select-none sm:text-3xl"
        >
          <span
            v-for="(ch, i) in snapshot.chars"
            :key="`${i}-${ch}`"
            class="px-0.5 rounded-md transition-colors duration-75"
            :class="{
              'bg-primary text-primary-foreground shadow-sm': snapshot.statuses[i] === 'active',
              'text-emerald-600 dark:text-emerald-400': snapshot.statuses[i] === 'correct',
              'text-amber-600 dark:text-amber-400 underline decoration-amber-500/60 underline-offset-4': snapshot.statuses[i] === 'error',
              'text-muted-foreground/45': snapshot.statuses[i] === 'skipped',
              'text-foreground/75': snapshot.statuses[i] === 'pending',
            }"
          >{{ ch }}</span>
        </div>

        <!-- Finished Summary -->
        <div v-else class="py-4 flex flex-col gap-6">
          <div class="gap-4 grid md:grid-cols-4 sm:grid-cols-2">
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
                准确率
              </div>
              <div class="text-3xl font-bold mt-1 tabular-nums">
                {{ snapshot.accuracy }}%
              </div>
            </div>
            <div class="p-4 border rounded-xl bg-muted/30">
              <div class="text-xs text-muted-foreground">
                平均码长 / 用时
              </div>
              <div class="text-3xl font-bold mt-1 tabular-nums">
                {{ snapshot.avgCodeLength }}
                <span class="text-xs text-muted-foreground font-normal">/ {{ formatElapsed }}</span>
              </div>
            </div>
          </div>

          <div v-if="snapshot.weakChars.length > 0" class="flex flex-col gap-2.5">
            <div class="text-sm font-medium">
              本轮错字 / 慢字（思考 &gt; 1.5s 或按错）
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
                  <template v-if="item.wrongAttempts > 0">
                    · 错{{ item.wrongAttempts }}
                  </template>
                </span>
              </div>
            </div>
          </div>

          <div class="flex flex-wrap gap-3 items-center">
            <Button @click="loadNewDrill">
              再来一组 (Enter)
            </Button>
            <Button
              v-if="snapshot.weakChars.length > 0"
              variant="secondary"
              @click="practiceWeakChars"
            >
              专练本轮错/慢字
            </Button>
            <Button variant="outline" @click="restartCurrent">
              重打本组
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>

    <!-- Collapsible Virtual Keyboard -->
    <VirtualKeyboard
      v-if="settings.state.showKeyboard && settings.state.inputMode === 'simulator'"
      :scheme="settings.state.scheme"
      :highlight-key="snapshot?.nextExpectedKey ?? null"
      :pressed-key="pressedKey"
    />
  </div>
</template>
