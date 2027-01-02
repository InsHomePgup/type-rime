<script setup lang="ts">
import type { LoadedCoreData } from '@/engine/dictionary'
import type { ArticleMeta } from '@/engine/types'
import type {
  ZiranmaComboSession,
  ZiranmaComboSnapshot,
} from '@/engine/ziranma-drill'
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Loader2,
  RefreshCw,
  RotateCcw,
  Search,
} from '@lucide/vue'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import ZiranmaKeyboard from '@/components/ZiranmaKeyboard.vue'
import { usePracticeShortcuts } from '@/composables/usePracticeShortcuts'
import { DEFAULT_ARTICLE_ID, DEFAULT_ARTICLE_PRESET_ID } from '@/engine/articles'
import { loadCoreDictionary } from '@/engine/dictionary'
import {
  buildLessonItems,
  buildZiranmaPracticePool,
  getNextZiranmaLesson,
  getZiranmaLessonById,
  ZIRANMA_KEY_BY_CHAR,
  ZIRANMA_KEY_LESSONS,
  ZIRANMA_ROW_MNEMONICS,
} from '@/engine/ziranma'
import { createZiranmaComboSession } from '@/engine/ziranma-drill'
import { SHORTCUTS } from '@/lib/shortcuts'
import { playCommitSound, playErrorSound, playKeyClick } from '@/lib/sound'

type StepTab = 'rules' | 'practice' | 'articles'
type PracticeHintMode = 'show' | 'hesitate' | 'blind'

const RULE_ONE_EXAMPLES = [
  {
    char: '门',
    pinyin: 'men',
    split: 'm + en',
    code: 'mf',
    note: 'm 不变，en → f',
  },
  {
    char: '上',
    pinyin: 'shang',
    split: 'sh + ang',
    code: 'uh',
    note: 'sh → u，ang → h',
  },
  {
    char: '中',
    pinyin: 'zhong',
    split: 'zh + ong',
    code: 'vs',
    note: 'zh → v，ong → s',
  },
  {
    char: '想',
    pinyin: 'xiang',
    split: 'x + iang',
    code: 'xd',
    note: 'x 不变，iang → d',
  },
] as const

const RULE_TWO_PAIR_EXAMPLES = [
  {
    char: '他',
    pinyin: 'ta',
    code: 'ta',
  },
  {
    char: '你',
    pinyin: 'ni',
    code: 'ni',
  },
  {
    char: '爱',
    pinyin: 'ai',
    code: 'ai',
  },
  {
    char: '安',
    pinyin: 'an',
    code: 'an',
  },
  {
    char: '而',
    pinyin: 'er',
    code: 'er',
  },
] as const

const RULE_TWO_SINGLE_EXAMPLES = [
  {
    char: '啊',
    pinyin: 'a',
    code: 'aa',
  },
  {
    char: '哦',
    pinyin: 'o',
    code: 'oo',
  },
  {
    char: '鹅',
    pinyin: 'e',
    code: 'ee',
  },
] as const

const RULE_TWO_SPECIAL_EXAMPLES = [
  {
    char: '昂',
    pinyin: 'ang',
    code: 'ah',
    note: '首字母 a + ang(h)',
  },
  {
    char: '鞥',
    pinyin: 'eng',
    code: 'eg',
    note: '首字母 e + eng(g)，极少用',
  },
] as const

const PRACTICE_MODES_LIST = [
  ...ZIRANMA_KEY_LESSONS.map(l => ({
    id: l.id,
    label: l.stepLabel === '特殊开头'
      ? '3 个特殊开头'
      : l.stepLabel === '全表混练'
        ? '全表混练'
        : `${l.stepLabel} ${l.title}`,
    isCombo: false,
  })),
  { id: 'combo-hot', label: '两键组合实战', isCombo: true },
] as const

const HINT_OPTIONS: Array<{ id: PracticeHintMode, label: string }> = [
  { id: 'show', label: '显示提示' },
  { id: 'hesitate', label: '停顿提示' },
  { id: 'blind', label: '盲测' },
]

const settings = useSettingsStore()
const router = useRouter()

const data = shallowRef<LoadedCoreData | null>(null)
const loadError = ref<string | null>(null)

const activeTab = ref<StepTab>('rules')
const selectedRuleKey = ref<string>('u')

// Step 2: 记码表训练
const activePracticeId = ref<string>('lesson-iuv')
const activeFilterKey = ref<string | null>(null)
const hintMode = ref<PracticeHintMode>('show')
const wrongKeyFlash = ref<string | null>(null)
const errorFlash = ref(false)
const revealedByPeek = ref(false)
const revealedByTimer = ref(false)
let wrongTimer: ReturnType<typeof setTimeout> | null = null
let hesitateTimer: ReturnType<typeof setTimeout> | null = null

const drillSessionRef = shallowRef<ZiranmaComboSession | null>(null)
const drillSnap = ref<ZiranmaComboSnapshot | null>(null)

// Step 3: 文章练习
const articleSearch = ref('')
const articleCategory = ref('全部')

const isLessonMode = computed(() => activeFilterKey.value === null && activePracticeId.value !== 'combo-hot')

const activeLessonDef = computed(() => getZiranmaLessonById(activePracticeId.value))
const nextLessonDef = computed(() => isLessonMode.value
  ? getNextZiranmaLesson(activePracticeId.value)
  : null)

const selectedRuleInfo = computed(() => ZIRANMA_KEY_BY_CHAR.get(selectedRuleKey.value) ?? null)

const selectedRuleExamples = computed(() => {
  if (!data.value)
    return []
  return buildZiranmaPracticePool(data.value.index, {
    filterKey: selectedRuleKey.value,
    limit: 12,
    shuffle: false,
  })
})

const showPracticeHint = computed(() => {
  if (hintMode.value === 'show')
    return true
  if (revealedByPeek.value)
    return true
  return hintMode.value === 'hesitate' && revealedByTimer.value
})

const practiceHighlightKeys = computed<string[]>(() => {
  if (!showPracticeHint.value)
    return []
  const item = drillSnap.value?.currentItem
  if (!item)
    return []
  const buf = drillSnap.value?.buffer ?? ''
  const next = item.primaryCode[buf.length] ?? item.primaryCode[0]
  return next
    ? [next]
    : []
})

const practiceTitle = computed(() => {
  if (activeFilterKey.value) {
    const info = ZIRANMA_KEY_BY_CHAR.get(activeFilterKey.value)
    return `单键练习 · ${activeFilterKey.value.toUpperCase()}${info
      ? `（${info.mnemonic}）`
      : ''}`
  }
  if (activePracticeId.value === 'combo-hot')
    return '高频两键组合实战（30 个常用拼法）'
  return `${activeLessonDef.value.stepLabel} · ${activeLessonDef.value.title}`
})

const practiceProgressPct = computed(() => {
  const s = drillSnap.value
  if (!s || s.total === 0)
    return 0
  return s.isFinished
    ? 100
    : Math.min(100, Math.round((s.cursor / s.total) * 100))
})

const allArticles = computed<ArticleMeta[]>(() => data.value?.articles ?? [])

const articleCategories = computed(() => {
  const cats = new Set<string>()
  for (const a of allArticles.value)
    cats.add(a.category)
  return ['全部', ...cats]
})

const filteredArticles = computed(() => {
  const q = articleSearch.value.trim().toLowerCase()
  return allArticles.value.filter((a) => {
    if (articleCategory.value !== '全部' && a.category !== articleCategory.value)
      return false
    if (!q)
      return true
    return a.title.toLowerCase().includes(q)
      || (a.source?.toLowerCase().includes(q) ?? false)
      || a.excerpt.toLowerCase().includes(q)
  })
})

function clearTimers(): void {
  if (hesitateTimer !== null) {
    clearTimeout(hesitateTimer)
    hesitateTimer = null
  }
}

function scheduleHesitate(): void {
  clearTimers()
  revealedByTimer.value = false
  revealedByPeek.value = false
  if (hintMode.value !== 'hesitate')
    return
  hesitateTimer = setTimeout(() => {
    revealedByTimer.value = true
    drillSessionRef.value?.markHintRevealed()
  }, settings.state.hesitateMs)
}

function triggerWrong(wrongKey?: string): void {
  errorFlash.value = true
  wrongKeyFlash.value = wrongKey ?? null
  if (settings.state.keySound)
    playErrorSound()
  if (wrongTimer !== null)
    clearTimeout(wrongTimer)
  wrongTimer = setTimeout(() => {
    errorFlash.value = false
    wrongKeyFlash.value = null
  }, 320)
}

function startLesson(id: string): void {
  activePracticeId.value = id
  activeFilterKey.value = null

  if (id === 'combo-hot') {
    if (!data.value)
      return
    const pool = buildZiranmaPracticePool(data.value.index, { limit: 30 })
    const session = createZiranmaComboSession(pool)
    drillSessionRef.value = session
    drillSnap.value = session.getSnapshot()
    scheduleHesitate()
    return
  }

  const deck = buildLessonItems(id, data.value?.index)
  const session = createZiranmaComboSession(deck)
  drillSessionRef.value = session
  drillSnap.value = session.getSnapshot()
  scheduleHesitate()
}

function startKeyCombo(key: string): void {
  if (!data.value)
    return
  activeTab.value = 'practice'
  activeFilterKey.value = key.toLowerCase()
  activePracticeId.value = 'combo-hot'
  const pool = buildZiranmaPracticePool(data.value.index, {
    filterKey: key,
    limit: 24,
  })
  const session = createZiranmaComboSession(pool)
  drillSessionRef.value = session
  drillSnap.value = session.getSnapshot()
  scheduleHesitate()
  nextTick(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' })
  })
}

function restartPractice(): void {
  if (activeFilterKey.value)
    startKeyCombo(activeFilterKey.value)
  else
    startLesson(activePracticeId.value)
}

function goNextPractice(): void {
  if (nextLessonDef.value)
    startLesson(nextLessonDef.value.id)
  else if (isLessonMode.value)
    startLesson('combo-hot')
  else
    activeTab.value = 'articles'
}

function peekAnswer(): void {
  revealedByPeek.value = true
  drillSessionRef.value?.markHintRevealed()
}

function startArticleTyping(articleId?: string): void {
  settings.state.mode = 'ziranma'
  if (articleId)
    settings.state.ziranmaPresetId = `article:${articleId}`
  else if (!settings.state.ziranmaPresetId.startsWith('article:'))
    settings.state.ziranmaPresetId = DEFAULT_ARTICLE_PRESET_ID
  if (settings.state.hintMode === 'structure')
    settings.state.hintMode = 'full'
  router.push('/')
}

function goRecommendedArticle(): void {
  const recommended = allArticles.value.find(a => a.id === DEFAULT_ARTICLE_ID)
    ?? [...allArticles.value].sort((a, b) => a.charCount - b.charCount)[0]
  settings.state.mode = 'ziranma'
  settings.state.hintMode = 'full'
  startArticleTyping(recommended?.id)
}

usePracticeShortcuts({
  enabled: () => activeTab.value === 'practice',
  onRestart: () => restartPractice(),
  onNextGroup: () => goNextPractice(),
  onNextStep: () => {
    if (!drillSnap.value?.isFinished)
      return false
    goNextPractice()
    return true
  },
  onPeekHint: () => {
    if (!drillSnap.value || drillSnap.value.isFinished || showPracticeHint.value)
      return false
    peekAnswer()
    return true
  },
  onClearInput: () => {
    const activeSnap = drillSnap.value
    const session = drillSessionRef.value
    if (!activeSnap || activeSnap.isFinished || !session || activeSnap.buffer.length === 0)
      return false
    session.handleKey('Escape')
    drillSnap.value = session.getSnapshot()
    return true
  },
  onLetter: (letter) => {
    const activeSnap = drillSnap.value
    const session = drillSessionRef.value
    if (!activeSnap || activeSnap.isFinished || !session)
      return false
    const res = session.handleKey(letter)
    drillSnap.value = session.getSnapshot()

    if (res.event === 'wrong') {
      triggerWrong(res.wrongKey)
    }
    else if (res.event === 'compose') {
      if (settings.state.keySound)
        playKeyClick()
    }
    else if (res.event === 'correct' || res.event === 'finish') {
      if (settings.state.keySound)
        playCommitSound()
      scheduleHesitate()
    }
    return true
  },
})

watch(hintMode, () => {
  scheduleHesitate()
})

onMounted(async () => {
  try {
    const loaded = await loadCoreDictionary()
    data.value = loaded
    startLesson('lesson-iuv')
  }
  catch (err) {
    loadError.value = err instanceof Error
      ? err.message
      : '加载词库失败'
  }
})

onUnmounted(() => {
  clearTimers()
  if (wrongTimer !== null)
    clearTimeout(wrongTimer)
})
</script>

<template>
  <div class="flex flex-col gap-6">
    <!-- Header -->
    <div class="flex flex-wrap gap-3 items-center justify-between">
      <div class="flex flex-col gap-1">
        <div class="flex flex-wrap gap-2 items-center">
          <h1 class="text-2xl tracking-tight font-semibold">
            自然码双拼
          </h1>
          <Badge variant="secondary" class="text-xs">
            三步上手
          </Badge>
        </div>
        <p class="text-xs text-muted-foreground">
          会全拼就能学：1. 看懂规则 → 2. 记码表训练 → 3. 文章逐字注码跟打。
        </p>
      </div>
    </div>

    <Card v-if="loadError" class="border-destructive/50">
      <CardContent class="text-sm text-destructive py-8 text-center">
        {{ loadError }}
      </CardContent>
    </Card>

    <div
      v-else-if="!data"
      class="text-sm text-muted-foreground py-20 flex flex-col gap-3 items-center justify-center"
    >
      <Loader2 class="text-primary size-6 animate-spin" />
      <span>正在载入自然码词库…</span>
    </div>

    <Tabs v-else v-model="activeTab" class="flex flex-col gap-5">
      <TabsList class="w-fit">
        <TabsTrigger value="rules">
          1. 双拼规则
        </TabsTrigger>
        <TabsTrigger value="practice">
          2. 记码表训练
        </TabsTrigger>
        <TabsTrigger value="articles">
          3. 文章练习
        </TabsTrigger>
      </TabsList>

      <!-- STEP 1: 双拼规则 + 码表 -->
      <TabsContent value="rules" class="flex flex-col gap-5">
        <div class="px-5 py-3.5 border border-primary/25 rounded-2xl bg-primary/6 flex flex-wrap gap-2 items-center justify-between">
          <span class="text-sm text-foreground font-semibold sm:text-base">
            双拼就是用两个字母，拼出一段完整拼音。
          </span>
          <span class="text-xs text-muted-foreground">
            记下面 3 条规则 + 26 键码表就行
          </span>
        </div>

        <div class="gap-4 grid md:grid-cols-3">
          <Card class="rounded-2xl">
            <CardHeader class="pb-2">
              <CardTitle class="text-base">
                规则 1：拆成两段，首个不变，第二个查码表
              </CardTitle>
              <CardDescription class="text-xs leading-relaxed">
                把原先的全拼拆成前后两段：第一段默认不变，第二段查码表换成 1 个键。
              </CardDescription>
            </CardHeader>
            <CardContent class="flex flex-col gap-2">
              <div
                v-for="ex in RULE_ONE_EXAMPLES"
                :key="ex.char"
                class="px-3 py-1.5 border rounded-lg bg-muted/20 flex flex-col gap-0.5"
              >
                <div class="flex gap-2 items-center justify-between">
                  <span class="text-sm font-semibold">
                    {{ ex.char }}
                    <span class="text-xs text-muted-foreground font-mono font-normal">{{ ex.pinyin }}</span>
                    <span class="text-xs text-muted-foreground/80 font-mono font-normal ml-1">→ {{ ex.split }}</span>
                  </span>
                  <span class="keycap-chip text-xs text-primary font-mono font-semibold px-2 py-0.5 rounded">{{ ex.code }}</span>
                </div>
                <span class="text-[11px] text-muted-foreground">{{ ex.note }}</span>
              </div>
            </CardContent>
          </Card>

          <Card class="rounded-2xl">
            <CardHeader class="pb-2">
              <CardTitle class="text-base">
                规则 2：2 个字母不变，1 个字母重复输入
              </CardTitle>
              <CardDescription class="text-xs leading-relaxed">
                原先全拼本来就是 2 个字母的直接照打；只有 1 个字母的就重复按两下。
              </CardDescription>
            </CardHeader>
            <CardContent class="flex flex-col gap-3">
              <div class="flex flex-col gap-1.5">
                <span class="text-[11px] text-muted-foreground">原先 2 个字母：直接不变</span>
                <div class="flex flex-wrap gap-1.5">
                  <span
                    v-for="ex in RULE_TWO_PAIR_EXAMPLES"
                    :key="ex.char"
                    class="text-xs font-mono px-2 py-1 border rounded-md bg-muted/20 inline-flex gap-1 items-center"
                  >
                    <span class="font-sans">{{ ex.char }}</span>
                    <span>{{ ex.pinyin }}</span>
                    <span class="text-muted-foreground">→</span>
                    <span class="text-primary font-semibold">{{ ex.code }}</span>
                  </span>
                </div>
              </div>
              <div class="flex flex-col gap-1.5">
                <span class="text-[11px] text-muted-foreground">原先 1 个字母：重复输入两下</span>
                <div class="flex flex-wrap gap-1.5">
                  <span
                    v-for="ex in RULE_TWO_SINGLE_EXAMPLES"
                    :key="ex.char"
                    class="text-xs font-mono px-2 py-1 border rounded-md bg-muted/20 inline-flex gap-1 items-center"
                  >
                    <span class="font-sans">{{ ex.char }}</span>
                    <span>{{ ex.pinyin }}</span>
                    <span class="text-muted-foreground">→</span>
                    <span class="text-primary font-semibold">{{ ex.code }}</span>
                  </span>
                </div>
              </div>
              <div class="flex flex-col gap-1.5">
                <span class="text-[11px] text-muted-foreground">唯二特例（3 个字母、前面没有其他字母）：首字母 + 整体查码表</span>
                <div class="flex flex-col gap-1.5">
                  <div
                    v-for="ex in RULE_TWO_SPECIAL_EXAMPLES"
                    :key="ex.char"
                    class="px-3 py-1.5 border rounded-lg bg-muted/20 flex flex-col gap-0.5"
                  >
                    <div class="flex gap-2 items-center justify-between">
                      <span class="text-sm font-semibold">
                        {{ ex.char }}
                        <span class="text-xs text-muted-foreground font-mono font-normal">{{ ex.pinyin }}</span>
                      </span>
                      <span class="keycap-chip text-xs text-primary font-mono font-semibold px-2 py-0.5 rounded">{{ ex.code }}</span>
                    </div>
                    <span class="text-[11px] text-muted-foreground">{{ ex.note }}</span>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card class="rounded-2xl">
            <CardHeader class="pb-2">
              <CardTitle class="text-base">
                规则 3：只有 i · u · v 对应两个字母
              </CardTitle>
              <CardDescription class="text-xs leading-relaxed">
                其余开头默认只代表 1 个字母（和全拼一样），只有下面 3 个特殊键各对应 2 个字母：
              </CardDescription>
            </CardHeader>
            <CardContent class="flex flex-col gap-2">
              <div class="px-3 py-2 border rounded-lg bg-muted/20 flex items-center justify-between">
                <span class="text-xs flex gap-2 items-center">
                  <span class="keycap-chip text-primary font-bold font-mono px-2.5 py-0.5 rounded">i</span>
                  <span class="text-sm font-mono font-semibold">→ ch</span>
                </span>
                <span class="text-xs text-muted-foreground">吃 ii · 成 ig</span>
              </div>
              <div class="px-3 py-2 border rounded-lg bg-muted/20 flex items-center justify-between">
                <span class="text-xs flex gap-2 items-center">
                  <span class="keycap-chip text-primary font-bold font-mono px-2.5 py-0.5 rounded">u</span>
                  <span class="text-sm font-mono font-semibold">→ sh</span>
                </span>
                <span class="text-xs text-muted-foreground">上 uh · 是 ui</span>
              </div>
              <div class="px-3 py-2 border rounded-lg bg-muted/20 flex items-center justify-between">
                <span class="text-xs flex gap-2 items-center">
                  <span class="keycap-chip text-primary font-bold font-mono px-2.5 py-0.5 rounded">v</span>
                  <span class="text-sm font-mono font-semibold">→ zh</span>
                </span>
                <span class="text-xs text-muted-foreground">中 vs · 这 ve</span>
              </div>
            </CardContent>
          </Card>
        </div>

        <!-- 26-key interactive chart -->
        <Card class="rounded-2xl">
          <CardHeader class="pb-3">
            <CardTitle class="text-base">
              自然码 26 键码表
            </CardTitle>
            <CardDescription class="text-xs">
              点击任意键查看常用例字，也可以直接跳去练这个键。
            </CardDescription>
          </CardHeader>
          <CardContent class="flex flex-col gap-4">
            <ZiranmaKeyboard
              :selected-key="selectedRuleKey"
              interactive
              show-legend
              @select-key="selectedRuleKey = $event"
            />

            <div v-if="selectedRuleInfo" class="p-4 border rounded-xl bg-muted/20 flex flex-col gap-3">
              <div class="flex flex-wrap gap-3 items-center justify-between">
                <div class="flex flex-wrap gap-2.5 items-center">
                  <span class="keycap-chip text-xl font-bold font-mono rounded-xl flex size-11 uppercase items-center justify-center">
                    {{ selectedRuleInfo.key }}
                  </span>
                  <div class="flex flex-col gap-0.5">
                    <span class="text-sm font-semibold">{{ selectedRuleInfo.mnemonic }}</span>
                    <span class="text-xs text-muted-foreground">
                      {{ selectedRuleInfo.hand === 'left' ? '左手区' : '右手区' }}
                    </span>
                  </div>
                </div>
                <Button size="sm" variant="outline" @click="startKeyCombo(selectedRuleInfo.key)">
                  去练 {{ selectedRuleInfo.key.toUpperCase() }} 键
                  <ArrowRight class="ml-1 size-3.5" />
                </Button>
              </div>

              <div class="flex flex-wrap gap-1.5">
                <span
                  v-for="ex in selectedRuleExamples"
                  :key="ex.syllable"
                  class="text-xs font-mono px-2.5 py-1 border rounded-lg bg-card inline-flex gap-1.5 items-center"
                >
                  <span>{{ ex.sampleChars[0] }}</span>
                  <span class="text-muted-foreground">{{ ex.syllable }}</span>
                  <span class="text-primary font-semibold">{{ ex.primaryCode }}</span>
                </span>
              </div>
            </div>
          </CardContent>
        </Card>

        <!-- Row mnemonics -->
        <Card class="rounded-2xl">
          <CardHeader class="pb-3">
            <CardTitle class="text-base">
              三行速记口诀
            </CardTitle>
          </CardHeader>
          <CardContent class="gap-3 grid md:grid-cols-3">
            <div
              v-for="m in ZIRANMA_ROW_MNEMONICS"
              :key="m.title"
              class="p-3 border rounded-xl bg-muted/20 flex flex-col gap-1"
            >
              <div class="flex gap-2 items-center justify-between">
                <span class="text-sm font-semibold">{{ m.title }}</span>
                <Badge variant="secondary" class="text-[10px]">
                  {{ m.badge }}
                </Badge>
              </div>
              <p class="text-xs text-muted-foreground leading-relaxed">
                {{ m.text }}
              </p>
            </div>
          </CardContent>
        </Card>

        <div class="flex justify-end">
          <Button class="keycap-press" @click="activeTab = 'practice'">
            规则看懂了，去第 2 步：记码表训练
            <ArrowRight class="ml-1.5 size-4" />
          </Button>
        </div>
      </TabsContent>

      <!-- STEP 2: 记码表训练 -->
      <TabsContent value="practice" class="flex flex-col gap-5">
        <div class="flex flex-wrap gap-2 items-center justify-between">
          <div class="flex flex-wrap gap-1.5">
            <button
              v-for="modeItem in PRACTICE_MODES_LIST"
              :key="modeItem.id"
              type="button"
              class="keycap-press text-xs px-3 py-1.5 border rounded-full transition-colors"
              :class="activeFilterKey === null && activePracticeId === modeItem.id
                ? 'border-primary bg-primary text-primary-foreground font-medium'
                : 'border-border bg-card text-muted-foreground hover:text-foreground'"
              @click="startLesson(modeItem.id)"
            >
              {{ modeItem.label }}
            </button>
          </div>

          <div class="p-0.5 border border-border/80 rounded-lg bg-muted/50 flex gap-0.5 items-center">
            <button
              v-for="opt in HINT_OPTIONS"
              :key="opt.id"
              type="button"
              class="text-xs px-2.5 py-1 rounded-md transition-colors"
              :class="hintMode === opt.id
                ? 'bg-background text-foreground font-medium shadow-xs'
                : 'text-muted-foreground hover:text-foreground'"
              @click="hintMode = opt.id"
            >
              {{ opt.label }}
            </button>
          </div>
        </div>

        <div
          class="typing-stage-surface border rounded-2xl transition-colors overflow-hidden"
          :class="errorFlash ? 'border-rose-500/70' : ''"
        >
          <div class="bg-muted/60 h-[3px] w-full overflow-hidden">
            <div class="bg-primary h-full transition-all duration-150" :style="{ width: `${practiceProgressPct}%` }" />
          </div>

          <div class="px-5 py-3 border-b border-border/70 bg-muted/20 flex flex-wrap gap-2 items-center justify-between">
            <div class="flex flex-wrap gap-2 items-center">
              <span class="text-sm font-semibold">{{ practiceTitle }}</span>
              <span v-if="drillSnap" class="text-xs text-muted-foreground tabular-nums">
                {{ Math.min(drillSnap.cursor + (drillSnap.isFinished ? 0 : 1), drillSnap.total) }} / {{ drillSnap.total }} · 准确率 {{ drillSnap.accuracy }}%
              </span>
            </div>

            <div class="flex gap-1.5 items-center">
              <Button
                v-if="!showPracticeHint && drillSnap && !drillSnap.isFinished"
                size="sm"
                variant="ghost"
                class="text-xs h-7"
                @click="peekAnswer"
              >
                看提示 ({{ SHORTCUTS.peekHint.label }})
              </Button>
              <Button size="sm" variant="ghost" class="text-xs h-7" @click="restartPractice">
                <RotateCcw class="mr-1 size-3.5" />
                重练 ({{ SHORTCUTS.restart.label }})
              </Button>
              <Button size="sm" variant="ghost" class="text-xs h-7" @click="goNextPractice">
                <RefreshCw class="mr-1 size-3.5" />
                下一组 ({{ SHORTCUTS.nextGroup.label }})
              </Button>
            </div>
          </div>

          <!-- Active Unified 2-Key Practice -->
          <div
            v-if="drillSnap && !drillSnap.isFinished && drillSnap.currentItem"
            class="px-5 py-8 flex flex-col gap-6 items-center sm:py-10"
          >
            <div class="flex flex-col gap-2 items-center">
              <span v-if="drillSnap.currentItem.subLabel" class="text-xs text-muted-foreground">
                {{ drillSnap.currentItem.subLabel }}
              </span>
              <div class="flex gap-4 items-baseline">
                <span class="text-5xl font-semibold sm:text-6xl">
                  {{ drillSnap.currentItem.char }}
                </span>
                <span class="text-2xl text-primary font-mono font-semibold">
                  {{ drillSnap.currentItem.syllable }}
                </span>
              </div>
              <span v-if="drillSnap.currentItem.sampleChars.length > 1" class="text-xs text-muted-foreground">
                常用字：{{ drillSnap.currentItem.sampleChars.join(' · ') }}
              </span>
            </div>

            <div class="flex gap-2.5 items-center">
              <div
                v-for="idx in 2"
                :key="idx"
                class="text-xl font-mono font-semibold border-2 rounded-xl flex size-13 uppercase transition-all items-center justify-center"
                :class="drillSnap.buffer[idx - 1]
                  ? 'border-primary bg-primary/10 text-primary'
                  : (showPracticeHint ? 'border-dashed border-primary/50 bg-muted/40 text-foreground' : 'border-dashed border-border bg-muted/30 text-muted-foreground')"
              >
                {{ drillSnap.buffer[idx - 1] ?? (showPracticeHint ? drillSnap.currentItem.primaryCode[idx - 1] : '?') }}
              </div>
            </div>

            <div class="text-xs text-muted-foreground text-center flex min-h-5 items-center justify-center">
              <span v-if="showPracticeHint" class="text-foreground/85 font-mono">
                {{ drillSnap.currentItem.mnemonic }}
              </span>
              <span v-else>直接按键盘输入完整 2 个字母（按空格可偷看提示）</span>
            </div>

            <ZiranmaKeyboard
              :highlight-keys="practiceHighlightKeys"
              :wrong-key="wrongKeyFlash"
              compact
              show-legend
            />
          </div>

          <!-- Finished Summary -->
          <div v-else class="px-6 py-10 text-center flex flex-col gap-5 items-center">
            <div class="text-emerald-600 rounded-full bg-emerald-500/12 flex size-12 items-center justify-center dark:text-emerald-400">
              <CheckCircle2 class="size-6" />
            </div>
            <div class="flex flex-col gap-1">
              <h3 class="text-lg font-semibold">
                本轮完成！
              </h3>
              <p v-if="drillSnap" class="text-sm text-muted-foreground tabular-nums">
                准确率 {{ drillSnap.accuracy }}% · 平均 {{ (drillSnap.avgReactionMs / 1000).toFixed(2) }}s · 最高连对 {{ drillSnap.bestStreak }}
              </p>
            </div>

            <div
              v-if="drillSnap?.weakItems.length"
              class="flex flex-wrap gap-2 max-w-xl justify-center"
            >
              <Badge
                v-for="w in drillSnap.weakItems.slice(0, 10)"
                :key="`${w.item.id}-${w.reactionMs}`"
                variant="outline"
                class="text-xs font-mono"
              >
                {{ w.item.char }} {{ w.item.syllable }} → {{ w.item.primaryCode }}
              </Badge>
            </div>

            <div class="flex flex-wrap gap-2.5 items-center justify-center">
              <Button variant="outline" class="keycap-press" @click="restartPractice">
                <RefreshCw class="mr-1 size-3.5" />
                再练一遍 ({{ SHORTCUTS.restart.label }})
              </Button>
              <Button class="keycap-press" @click="goNextPractice">
                <template v-if="nextLessonDef">
                  下一组：{{ nextLessonDef.stepLabel }} {{ nextLessonDef.title }} ({{ SHORTCUTS.nextStep.label }})
                </template>
                <template v-else-if="isLessonMode">
                  下一组：两键组合实战 ({{ SHORTCUTS.nextStep.label }})
                </template>
                <template v-else>
                  去第 3 步：文章练习 ({{ SHORTCUTS.nextStep.label }})
                </template>
                <ArrowRight class="ml-1 size-3.5" />
              </Button>
            </div>
          </div>
        </div>
      </TabsContent>

      <!-- STEP 3: 文章练习 -->
      <TabsContent value="articles" class="flex flex-col gap-5">
        <Card class="rounded-2xl">
          <CardContent class="p-5 flex flex-wrap gap-4 items-center justify-between">
            <div class="flex flex-col gap-1">
              <div class="text-base font-semibold">
                选一篇文章，直接用自然码双拼跟打
              </div>
              <p class="text-xs text-muted-foreground">
                练习台选「全显」时，整篇文章每个字上方都会标出 2 位双拼码，看着打就能把码表练成肌肉记忆。
              </p>
            </div>
            <Button class="keycap-press" @click="goRecommendedArticle">
              直接开始短文（全显注码）
              <ArrowRight class="ml-1.5 size-4" />
            </Button>
          </CardContent>
        </Card>

        <div class="flex flex-wrap gap-2.5 items-center justify-between">
          <div class="flex flex-wrap gap-1.5">
            <button
              v-for="cat in articleCategories"
              :key="cat"
              type="button"
              class="text-xs px-3 py-1 border rounded-full transition-colors"
              :class="articleCategory === cat
                ? 'border-primary bg-primary text-primary-foreground font-medium'
                : 'border-border bg-card text-muted-foreground hover:text-foreground'"
              @click="articleCategory = cat"
            >
              {{ cat }}
            </button>
          </div>
          <div class="w-full relative sm:w-60">
            <Search class="text-muted-foreground size-3.5 pointer-events-none left-3 top-1/2 absolute -translate-y-1/2" />
            <Input
              v-model="articleSearch"
              placeholder="搜文章标题或作者…"
              class="text-xs pl-8 rounded-full bg-card h-9"
            />
          </div>
        </div>

        <div class="gap-3 grid md:grid-cols-2">
          <Card
            v-for="article in filteredArticles.slice(0, 20)"
            :key="article.id"
            class="rounded-2xl flex flex-col transition-colors justify-between hover:border-primary/45"
          >
            <CardHeader class="pb-2">
              <div class="flex gap-2 items-center justify-between">
                <CardTitle class="text-base flex gap-2 min-w-0 items-center">
                  <BookOpen class="text-primary shrink-0 size-4" />
                  <span class="truncate">{{ article.title }}</span>
                </CardTitle>
                <span class="text-xs text-muted-foreground font-mono shrink-0 tabular-nums">
                  {{ article.charCount }} 字
                </span>
              </div>
              <CardDescription class="text-xs leading-relaxed line-clamp-2">
                {{ article.excerpt }}
              </CardDescription>
            </CardHeader>
            <CardContent class="flex items-center justify-between">
              <Badge variant="secondary" class="text-[11px]">
                {{ article.category }}
              </Badge>
              <Button size="sm" variant="outline" @click="startArticleTyping(article.id)">
                开始双拼跟打
              </Button>
            </CardContent>
          </Card>
        </div>
      </TabsContent>
    </Tabs>
  </div>
</template>
