<script setup lang="ts">
import type { LoadedCoreData } from '@/engine/dictionary'
import type { FlashcardItem, FlashcardMode } from '@/engine/flashcard'
import type { TigerPoolMasteryStats } from '@/engine/tiger-mastery'
import type { SchemeId } from '@/engine/types'
import type {
  ZiranmaArticleScore,
  ZiranmaKeyMasteryStats,
  ZiranmaPoolStats,
  ZiranmaSyllableInfo,
} from '@/engine/ziranma-mastery'
import { ArrowRight, BookOpen, CheckCircle2, ListChecks, Loader2, RotateCcw, Sparkles } from '@lucide/vue'
import TigerPoolMasteryDialog from '@/components/TigerPoolMasteryDialog.vue'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import ZiranmaSyllableDrill from '@/components/ZiranmaSyllableDrill.vue'
import ZiranmaSyllableMasteryDialog from '@/components/ZiranmaSyllableMasteryDialog.vue'
import { loadCoreDictionary } from '@/engine/dictionary'
import {
  buildTigerSymbolsDeck,
  buildZiranmaFinalsDeck,
} from '@/engine/flashcard'
import { DRILL_MASTERY_TARGET, isDrillMastered } from '@/engine/progress'
import {
  getSpecialDrillCatalog,
  getTigerPresetPool,
  getTigerStageCatalog,
  SCHEME_META,
} from '@/engine/scheme'
import { SCHEME_IDS } from '@/engine/types'
import { ZIRANMA_KEYMAP } from '@/engine/ziranma'
import {
  buildZiranmaSyllableCatalog,
  computeZiranmaKeyMastery,
  getZiranmaPresetSyllables,
  scoreArticleForZiranma,
} from '@/engine/ziranma-mastery'
import { useDrillProgressStore } from '@/stores/drill-progress'
import { useTigerMasteryStore } from '@/stores/tiger-mastery'
import { useZiranmaMasteryStore } from '@/stores/ziranma-mastery'

const settings = useSettingsStore()
const articlesStore = useArticlesStore()
const drillProgress = useDrillProgressStore()
const tigerMastery = useTigerMasteryStore()
const ziranmaMastery = useZiranmaMasteryStore()
const router = useRouter()

const data = shallowRef<LoadedCoreData | null>(null)
const loadError = ref<string | null>(null)

const activeFlashcard = shallowRef<{
  title: string
  subtitle: string
  mode: FlashcardMode
  items: FlashcardItem[]
  scheme: SchemeId
} | null>(null)

const activeZiranmaDrill = shallowRef<{
  title: string
  subtitle: string
  pool: ZiranmaSyllableInfo[]
} | null>(null)

const ziranmaDialogState = ref<{
  open: boolean
  title: string
  items: ZiranmaSyllableInfo[]
}>({
  open: false,
  title: '',
  items: [],
})

const CHAR_COUNTS = [15, 30, 50, 100] as const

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
  ],
  ['z', 'x', 'c', 'v', 'b', 'n', 'm'],
] as const

const ZERO_INITIAL_RULES = [
  { py: 'a', code: 'aa' },
  { py: 'e', code: 'ee' },
  { py: 'o', code: 'oo' },
  { py: 'ang', code: 'ah' },
  { py: 'eng', code: 'eg' },
  { py: 'er', code: 'er' },
  { py: 'ai', code: 'ai / al' },
  { py: 'an', code: 'an / aj' },
  { py: 'ao', code: 'ao / ak' },
  { py: 'ei', code: 'ei / ez' },
  { py: 'en', code: 'en / ef' },
  { py: 'ou', code: 'ou / ob' },
] as const

const ziranmaMap = new Map(ZIRANMA_KEYMAP.map(item => [item.key, item]))

const ziranmaCatalog = computed<ZiranmaSyllableInfo[]>(() => {
  if (!data.value)
    return []
  return buildZiranmaSyllableCatalog(data.value.index)
})

const ziranmaKeyMasteryMap = computed<Map<string, ZiranmaKeyMasteryStats>>(() => {
  const list = computeZiranmaKeyMastery(ziranmaCatalog.value, ziranmaMastery.records, ziranmaMastery.rules)
  return new Map(list.map(item => [item.key, item]))
})

const ziranmaWeakItems = computed<ZiranmaSyllableInfo[]>(() => {
  return getZiranmaPresetSyllables('zrm-weak', ziranmaCatalog.value, ziranmaMastery.records, ziranmaMastery.rules)?.items ?? []
})

const ziranmaTotalStats = computed<ZiranmaPoolStats>(() => {
  return ziranmaMastery.getPoolStats(ziranmaCatalog.value.map(item => item.syllable))
})

const ZIRANMA_POOL_CARDS = [
  {
    id: 'zrm-transformed-top150',
    title: '高频变换音节（前 150）',
    badge: '最先攻克',
    description: '剔除与全拼一致的音节，按字频优先过筛最常用的 150 个双拼变换音节。',
  },
  {
    id: 'zrm-transformed-all',
    title: '全部双拼变换音节',
    badge: '核心全集',
    description: '覆盖所有键位与全拼不同的双拼变换音节，练透后日常打字无死角。',
  },
  {
    id: 'zrm-zero-initial',
    title: '零声母 12 音节',
    badge: '易错规则',
    description: '集中攻克 a/e/o/ang/eng/er 及双字母零声母（含 Rime 派生码）。',
  },
  {
    id: 'zrm-all',
    title: '全量 411 有效音节',
    badge: '极限验收',
    description: '覆盖全部常用汉字对应的有效音节，验收是否全部达成条件反射。',
  },
] as const

function ziranmaPoolStats(presetId: string): ZiranmaPoolStats | null {
  const info = getZiranmaPresetSyllables(presetId, ziranmaCatalog.value, ziranmaMastery.records, ziranmaMastery.rules)
  if (!info)
    return null
  return ziranmaMastery.getPoolStats(info.items.map(item => item.syllable))
}

function ziranmaProgressPercent(stats: ZiranmaPoolStats | null): number {
  if (!stats || stats.total === 0)
    return 0
  return Math.min(100, Math.round((stats.mastered / stats.total) * 100))
}

function ziranmaKeyHeatClass(key: string): string {
  const stat = ziranmaKeyMasteryMap.value.get(key)
  if (!stat || stat.total === 0)
    return 'bg-card border-border hover:border-primary/50'
  if (stat.status === 'mastered')
    return 'bg-emerald-500/10 border-emerald-500/50 hover:border-emerald-500/80'
  if (stat.status === 'weak')
    return 'bg-rose-500/10 border-rose-500/50 hover:border-rose-500/80'
  if (stat.status === 'learning')
    return 'bg-amber-500/10 border-amber-500/45 hover:border-amber-500/75'
  return 'bg-card border-border hover:border-primary/50'
}

function startZiranmaSyllableDrill(presetId: string): void {
  const info = getZiranmaPresetSyllables(presetId, ziranmaCatalog.value, ziranmaMastery.records, ziranmaMastery.rules)
  if (!info)
    return
  activeZiranmaDrill.value = {
    title: info.title,
    subtitle: '2 键直测音节过筛，自动区分声母/韵母错键，已会音节自动跳过。',
    pool: info.items,
  }
}

function openZiranmaDialog(presetId: string): void {
  const info = getZiranmaPresetSyllables(presetId, ziranmaCatalog.value, ziranmaMastery.records, ziranmaMastery.rules)
  if (!info)
    return
  ziranmaDialogState.value = {
    open: true,
    title: info.title,
    items: info.items,
  }
}

function onZiranmaDialogOpenChange(open: boolean): void {
  ziranmaDialogState.value = {
    ...ziranmaDialogState.value,
    open,
  }
}

function getArticleZiranmaScore(content: string): ZiranmaArticleScore | null {
  if (!data.value || settings.state.scheme !== 'ziranma')
    return null
  return scoreArticleForZiranma(content, data.value.index, ziranmaMastery.records, ziranmaMastery.rules)
}

const allArticles = computed(() => [
  ...articlesStore.customArticles,
  ...(data.value?.articles ?? []),
])

const recommendedArticles = computed(() => {
  const list = [...allArticles.value]
  list.sort((a, b) => {
    const favA = articlesStore.isFavorite(a.id)
      ? 1
      : 0
    const favB = articlesStore.isFavorite(b.id)
      ? 1
      : 0
    if (favA !== favB)
      return favB - favA
    if (settings.state.scheme === 'ziranma' && data.value) {
      const sa = scoreArticleForZiranma(a.content, data.value.index, ziranmaMastery.records, ziranmaMastery.rules)
      const sb = scoreArticleForZiranma(b.content, data.value.index, ziranmaMastery.records, ziranmaMastery.rules)
      if (sa.unmasteredCount !== sb.unmasteredCount)
        return sb.unmasteredCount - sa.unmasteredCount
    }
    return 0
  })
  return list.slice(0, 8)
})

const drillCatalog = computed(() => {
  if (!data.value)
    return []
  return getSpecialDrillCatalog(settings.state.scheme, data.value.index)
})

const tigerStages = computed(() => {
  if (!data.value)
    return []
  return getTigerStageCatalog(data.value.index)
})

const coreSpecialDrills = computed(() => {
  return drillCatalog.value.filter(card => card.section === 'shortcut' || card.section === 'painpoint')
})

const freq1500Card = computed(() => {
  return drillCatalog.value.find(card => card.id === 'freq-1500') ?? null
})

const advancedPoolDrills = computed(() => {
  return drillCatalog.value.filter(card => card.section === 'advanced' && card.id !== 'freq-1500')
})

const chunkProgressSummary = computed(() => {
  let practiced = 0
  let mastered = 0
  let total = 0
  for (const stage of tigerStages.value) {
    for (const chunk of stage.chunks) {
      total++
      const rec = drillProgress.getRecord(chunk.id)
      if (rec && rec.runs > 0)
        practiced++
      if (isDrillMastered(rec))
        mastered++
    }
  }
  return { practiced, mastered, total }
})

const hasAnyProgress = computed(() => Object.keys(drillProgress.records).length > 0)
const confirmingClear = ref(false)

const poolDialogState = ref<{
  open: boolean
  title: string
  pool: string[]
}>({
  open: false,
  title: '',
  pool: [],
})

const weakPoolChars = computed(() => {
  if (!data.value)
    return []
  return getTigerPresetPool('tiger-weak', data.value.index, tigerMastery.records, tigerMastery.rules)?.pool ?? []
})

function presetMasteryStats(presetId: string): TigerPoolMasteryStats | null {
  if (!data.value)
    return null
  const info = getTigerPresetPool(presetId, data.value.index, tigerMastery.records, tigerMastery.rules)
  if (!info)
    return null
  return tigerMastery.getPoolStats(info.pool)
}

function poolProgressPercent(stats: TigerPoolMasteryStats | null): number {
  if (!stats || stats.total === 0)
    return 0
  return Math.min(100, Math.round((stats.mastered / stats.total) * 100))
}

function openPoolDialog(presetId: string): void {
  if (!data.value)
    return
  const info = getTigerPresetPool(presetId, data.value.index, tigerMastery.records, tigerMastery.rules)
  if (!info)
    return
  poolDialogState.value = {
    open: true,
    title: info.title,
    pool: info.pool,
  }
}

function onPoolDialogOpenChange(open: boolean): void {
  poolDialogState.value = {
    ...poolDialogState.value,
    open,
  }
}

function stageMasteredCount(stageId: string): number {
  const stage = tigerStages.value.find(item => item.id === stageId)
  if (!stage)
    return 0
  return stage.chunks.filter(chunk => isDrillMastered(drillProgress.getRecord(chunk.id))).length
}

function stageMasteredCharsStats(stageId: string): TigerPoolMasteryStats | null {
  return presetMasteryStats(stageId)
}

function clearProgressConfirmed(): void {
  drillProgress.clearAll()
  confirmingClear.value = false
}

function startSpecialDrill(presetId: string): void {
  settings.state.presetId = presetId
  router.push('/')
}

function startArticle(articleId: string): void {
  settings.state.presetId = `article:${articleId}`
  router.push('/')
}

function startTigerSymbolsFlashcard(): void {
  if (!data.value)
    return
  activeFlashcard.value = {
    title: '虎码 `;` 快符标点闪卡',
    subtitle: '强化 `;` 引导的一键常用中文标点记忆。',
    mode: 'tiger-symbols',
    items: buildTigerSymbolsDeck(data.value.index.tigerFastSymbols),
    scheme: 'tiger',
  }
}

function startZiranmaFlashcard(scope: 'all' | 'hard'): void {
  activeFlashcard.value = {
    title: scope === 'hard'
      ? '自然码高频难点闪卡'
      : '自然码全键位韵母闪卡',
    subtitle: '看声母/韵母直接敲击对应的双拼键位。',
    mode: 'ziranma-finals',
    items: buildZiranmaFinalsDeck(scope),
    scheme: 'ziranma',
  }
}

onMounted(async () => {
  try {
    data.value = await loadCoreDictionary()
  }
  catch (err) {
    loadError.value = err instanceof Error
      ? err.message
      : '加载词库失败'
  }
})
</script>

<template>
  <div class="flex flex-col gap-8">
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
      <span>正在加载专项词库…</span>
    </div>

    <FlashcardDrill
      v-else-if="activeFlashcard"
      :title="activeFlashcard.title"
      :subtitle="activeFlashcard.subtitle"
      :mode="activeFlashcard.mode"
      :items="activeFlashcard.items"
      :scheme="activeFlashcard.scheme"
      @close="activeFlashcard = null"
    />

    <ZiranmaSyllableDrill
      v-else-if="activeZiranmaDrill"
      :title="activeZiranmaDrill.title"
      :subtitle="activeZiranmaDrill.subtitle"
      :pool="activeZiranmaDrill.pool"
      @close="activeZiranmaDrill = null"
    />

    <template v-else>
      <!-- Page header & scheme tabs -->
      <div class="flex flex-wrap gap-4 items-end justify-between">
        <div class="flex flex-col gap-1.5">
          <h1 class="text-2xl tracking-tight font-semibold">
            专项训练
          </h1>
          <p class="text-sm text-muted-foreground">
            {{ settings.state.scheme === 'tiger'
              ? '按「前 500 / 中 500 / 后 500」拆成 5×100 乱序子包，循序攻克前 1500 常用字。'
              : '全拼与自然码双拼以词组、整句上下文为主，推荐直接通过文章跟打提速。' }}
          </p>
        </div>

        <div class="p-1 border rounded-xl bg-muted/50 flex gap-1 items-center">
          <button
            v-for="id in SCHEME_IDS"
            :key="id"
            type="button"
            class="text-sm font-medium px-3 py-1.5 rounded-lg transition-all"
            :class="settings.state.scheme === id
              ? 'bg-background text-foreground shadow-sm'
              : 'text-muted-foreground hover:text-foreground'"
            @click="settings.state.scheme = id"
          >
            {{ SCHEME_META[id].shortLabel }}
          </button>
        </div>
      </div>

      <!-- Tiger structured training cycle -->
      <template v-if="settings.state.scheme === 'tiger'">
        <!-- Section 1: Top 1500 structured cycle -->
        <section class="flex flex-col gap-4">
          <div class="flex flex-wrap gap-4 items-end justify-between">
            <div class="flex flex-col gap-1">
              <h2 class="text-lg tracking-tight font-semibold">
                前 1500 周期训练（前 / 中 / 后 500 · 5×100 乱序切片）
              </h2>
              <p class="text-xs text-muted-foreground">
                按 Rime 真实字频切分，每 500 字拆成 5×100 子包；单轮内无重复洗牌，熟一包再进下一包。参考达标线：≥{{ DRILL_MASTERY_TARGET.minCpm }} 字/分 且 准确率 ≥{{ DRILL_MASTERY_TARGET.minAccuracy }}%。
              </p>
            </div>

            <div class="flex flex-wrap gap-2.5 items-center">
              <Badge variant="secondary" class="text-xs font-normal tabular-nums">
                总已会 {{ tigerMastery.summary.mastered }} 字 · 巩固中 {{ tigerMastery.summary.learning }} · 薄弱 {{ tigerMastery.summary.weak }}
              </Badge>

              <Badge variant="outline" class="text-xs font-normal tabular-nums">
                已练 {{ chunkProgressSummary.practiced }}/{{ chunkProgressSummary.total }} 组 · 达标 {{ chunkProgressSummary.mastered }}/{{ chunkProgressSummary.total }}
              </Badge>

              <Button
                :variant="settings.state.skipMasteredChars ? 'secondary' : 'outline'"
                size="sm"
                class="text-xs h-8"
                title="开启后训练时自动跳过已掌握的熟字"
                @click="settings.state.skipMasteredChars = !settings.state.skipMasteredChars"
              >
                {{ settings.state.skipMasteredChars ? '跳过熟字' : '包含熟字' }}
              </Button>

              <div class="flex gap-1.5 items-center" title="选 100 字可一次性无重复刷完整包">
                <span class="text-xs text-muted-foreground">每轮字数</span>
                <div class="p-0.5 border rounded-lg bg-muted/40 flex gap-0.5 items-center">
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

              <template v-if="hasAnyProgress">
                <div v-if="confirmingClear" class="flex gap-1 items-center">
                  <Button
                    variant="destructive"
                    size="sm"
                    class="text-xs h-8"
                    @click="clearProgressConfirmed"
                  >
                    确认清空
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    class="text-xs text-muted-foreground h-8"
                    @click="confirmingClear = false"
                  >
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
                  清空记录
                </Button>
              </template>
            </div>
          </div>

          <Card v-for="stage in tigerStages" :key="stage.id">
            <CardHeader class="pb-3 flex flex-row flex-wrap gap-3 items-start justify-between">
              <div class="flex flex-col gap-1">
                <div class="flex flex-wrap gap-2 items-center">
                  <CardTitle class="text-base">
                    {{ stage.title }}
                  </CardTitle>
                  <Badge variant="outline" class="text-[11px] font-mono">
                    #{{ stage.rangeLabel }}
                  </Badge>
                  <Badge variant="secondary" class="text-[11px]">
                    {{ stage.badge }}
                  </Badge>
                  <span class="text-xs text-muted-foreground tabular-nums">
                    {{ stageMasteredCount(stage.id) }}/5 组达标
                  </span>
                </div>
                <CardDescription class="text-xs leading-relaxed">
                  {{ stage.description }}
                </CardDescription>
              </div>

              <div class="flex flex-wrap gap-2 items-center">
                <span
                  v-if="stageMasteredCharsStats(stage.id)"
                  class="text-xs text-muted-foreground tabular-nums"
                >
                  已会 {{ stageMasteredCharsStats(stage.id)!.mastered }}/{{ stageMasteredCharsStats(stage.id)!.total }}
                </span>
                <span
                  v-if="drillProgress.getRecord(stage.id)"
                  class="text-xs text-muted-foreground tabular-nums"
                >
                  · 最高 {{ drillProgress.getRecord(stage.id)!.bestCpm }} 字/分
                </span>
                <Button size="sm" variant="ghost" class="text-xs h-8" @click="openPoolDialog(stage.id)">
                  <ListChecks class="mr-1 size-3.5" />
                  字表
                </Button>
                <Button size="sm" variant="outline" @click="startSpecialDrill(stage.id)">
                  整 500 合练
                  <ArrowRight class="ml-1 size-3.5" />
                </Button>
              </div>
            </CardHeader>

            <CardContent>
              <div class="gap-3 grid grid-cols-1 lg:grid-cols-5 sm:grid-cols-2">
                <div
                  v-for="chunk in stage.chunks"
                  :key="chunk.id"
                  role="button"
                  tabindex="0"
                  class="group p-3.5 text-left border rounded-xl bg-background flex flex-col gap-2 cursor-pointer transition-all focus-visible:outline-none hover:border-primary/50 hover:bg-accent/40 focus-visible:ring-2 focus-visible:ring-ring"
                  :class="(presetMasteryStats(chunk.id)?.remaining === 0 && (presetMasteryStats(chunk.id)?.total ?? 0) > 0) || isDrillMastered(drillProgress.getRecord(chunk.id))
                    ? 'border-emerald-500/45 bg-emerald-500/[0.03]'
                    : ''"
                  @click="startSpecialDrill(chunk.id)"
                  @keydown.enter.self="startSpecialDrill(chunk.id)"
                  @keydown.space.self.prevent="startSpecialDrill(chunk.id)"
                >
                  <div class="flex gap-2 items-center justify-between">
                    <span class="text-sm font-semibold">{{ chunk.shortLabel }}</span>
                    <div class="flex gap-1 items-center">
                      <span class="text-[11px] text-muted-foreground font-mono">
                        {{ chunk.rangeLabel }}
                      </span>
                      <CheckCircle2
                        v-if="(presetMasteryStats(chunk.id)?.remaining === 0 && (presetMasteryStats(chunk.id)?.total ?? 0) > 0) || isDrillMastered(drillProgress.getRecord(chunk.id))"
                        class="text-emerald-600 size-3.5 dark:text-emerald-400"
                      />
                    </div>
                  </div>

                  <div class="text-xs text-muted-foreground tracking-wider truncate">
                    {{ chunk.sampleChars.join(' ') }}
                  </div>

                  <template v-if="presetMasteryStats(chunk.id)">
                    <div class="rounded-full bg-muted h-1 overflow-hidden">
                      <div
                        class="h-full transition-all duration-200"
                        :class="presetMasteryStats(chunk.id)!.remaining === 0 ? 'bg-emerald-500' : 'bg-primary'"
                        :style="{ width: `${poolProgressPercent(presetMasteryStats(chunk.id))}%` }"
                      />
                    </div>
                    <div class="text-[11px] text-muted-foreground flex gap-1.5 items-center justify-between tabular-nums">
                      <span>
                        已会 {{ presetMasteryStats(chunk.id)!.mastered }}/{{ presetMasteryStats(chunk.id)!.total }}
                        <span
                          v-if="presetMasteryStats(chunk.id)!.weak > 0"
                          class="text-rose-600 ml-1 dark:text-rose-400"
                        >
                          薄弱 {{ presetMasteryStats(chunk.id)!.weak }}
                        </span>
                      </span>
                      <button
                        type="button"
                        class="text-[11px] text-muted-foreground px-1.5 py-0.5 rounded transition-colors hover:text-foreground hover:bg-muted"
                        @click.stop="openPoolDialog(chunk.id)"
                      >
                        字表
                      </button>
                    </div>
                  </template>

                  <div
                    v-if="drillProgress.getRecord(chunk.id)"
                    class="text-[11px] text-muted-foreground pt-1 border-t tabular-nums"
                  >
                    已练 {{ drillProgress.getRecord(chunk.id)!.runs }} 次 · {{ drillProgress.getRecord(chunk.id)!.bestCpm }} 字/分 · {{ drillProgress.getRecord(chunk.id)!.bestAccuracy }}%
                  </div>
                  <div
                    v-else
                    class="text-[11px] text-muted-foreground/80 pt-1 border-t group-hover:text-primary"
                  >
                    未练习 · 点击开始
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card v-if="freq1500Card" class="transition-colors hover:border-primary/40">
            <CardContent class="flex flex-wrap gap-4 items-center justify-between">
              <div class="flex flex-col gap-1">
                <div class="text-sm font-semibold flex flex-wrap gap-2 items-center">
                  {{ freq1500Card.title }}
                  <Badge variant="secondary" class="text-[11px]">
                    {{ freq1500Card.badge }}
                  </Badge>
                  <span
                    v-if="presetMasteryStats(freq1500Card.id)"
                    class="text-xs text-muted-foreground font-normal tabular-nums"
                  >
                    已会 {{ presetMasteryStats(freq1500Card.id)!.mastered }}/{{ presetMasteryStats(freq1500Card.id)!.total }}（剩 {{ presetMasteryStats(freq1500Card.id)!.remaining }}）
                  </span>
                  <span
                    v-if="drillProgress.getRecord(freq1500Card.id)"
                    class="text-xs text-muted-foreground font-normal tabular-nums"
                  >
                    · 最高 {{ drillProgress.getRecord(freq1500Card.id)!.bestCpm }} 字/分 · 最佳 {{ drillProgress.getRecord(freq1500Card.id)!.bestAccuracy }}%
                  </span>
                </div>
                <p class="text-xs text-muted-foreground">
                  {{ freq1500Card.description }}
                </p>
              </div>
              <div class="flex flex-wrap gap-2 items-center">
                <Button size="sm" variant="ghost" @click="openPoolDialog(freq1500Card.id)">
                  <ListChecks class="mr-1 size-3.5" />
                  字表
                </Button>
                <Button size="sm" @click="startSpecialDrill(freq1500Card.id)">
                  开始前 1500 合练
                  <ArrowRight class="ml-1 size-3.5" />
                </Button>
              </div>
            </CardContent>
          </Card>
        </section>

        <!-- Section 2: Shortcut codes & painpoint drills -->
        <section class="flex flex-col gap-4">
          <h2 class="text-lg tracking-tight font-semibold">
            简码与实战痛点专项
          </h2>

          <Card class="transition-colors hover:border-rose-500/40">
            <CardContent class="flex flex-wrap gap-4 items-center justify-between">
              <div class="flex flex-col gap-1">
                <div class="text-sm font-semibold flex flex-wrap gap-2 items-center">
                  累计薄弱生字专练
                  <Badge variant="secondary" class="text-[11px] tabular-nums">
                    当前 {{ weakPoolChars.length }} 字
                  </Badge>
                </div>
                <p class="text-xs text-muted-foreground">
                  自动汇总所有练习中打错、看提示或思考超时的单字，集中回炉练到连顺标熟。
                </p>
              </div>
              <div class="flex flex-wrap gap-2 items-center">
                <Button
                  size="sm"
                  variant="ghost"
                  :disabled="weakPoolChars.length === 0"
                  @click="openPoolDialog('tiger-weak')"
                >
                  <ListChecks class="mr-1 size-3.5" />
                  字表
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  :disabled="weakPoolChars.length === 0"
                  @click="startSpecialDrill('tiger-weak')"
                >
                  专练薄弱字
                  <ArrowRight class="ml-1 size-3.5" />
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent class="flex flex-wrap gap-4 items-center justify-between">
              <div class="flex flex-col gap-1">
                <div class="text-sm font-semibold flex gap-2 items-center">
                  <Sparkles class="text-primary size-4" />
                  虎码 `;` 快符标点闪卡
                </div>
                <p class="text-xs text-muted-foreground">
                  直接使用 Rime 配置里的 {{ data.index.tigerFastSymbols.length }} 个 `;` 引导常用中文标点进行速记。
                </p>
              </div>
              <Button size="sm" @click="startTigerSymbolsFlashcard">
                开始快符闪卡
              </Button>
            </CardContent>
          </Card>

          <div class="gap-4 grid lg:grid-cols-3 md:grid-cols-2">
            <Card
              v-for="card in coreSpecialDrills"
              :key="card.id"
              class="flex flex-col transition-colors justify-between hover:border-primary/40"
            >
              <CardHeader>
                <div class="flex gap-2 items-center justify-between">
                  <CardTitle class="text-base">
                    {{ card.title }}
                  </CardTitle>
                  <Badge variant="secondary" class="text-[11px] shrink-0">
                    {{ card.badge }}
                  </Badge>
                </div>
                <CardDescription class="text-xs leading-relaxed">
                  {{ card.description }}
                </CardDescription>
              </CardHeader>
              <CardContent class="flex flex-wrap gap-2 items-center justify-between">
                <div class="text-xs text-muted-foreground flex flex-col gap-0.5 tabular-nums">
                  <span v-if="presetMasteryStats(card.id)">
                    已会 {{ presetMasteryStats(card.id)!.mastered }}/{{ presetMasteryStats(card.id)!.total }}（剩 {{ presetMasteryStats(card.id)!.remaining }}）
                  </span>
                  <span v-else class="font-mono">词池 {{ card.poolSize.toLocaleString() }}</span>
                  <span
                    v-if="drillProgress.getRecord(card.id)"
                    class="text-[11px]"
                  >
                    已练 {{ drillProgress.getRecord(card.id)!.runs }} 次 · 最高 {{ drillProgress.getRecord(card.id)!.bestCpm }} 字/分
                  </span>
                </div>
                <div class="flex gap-1.5 items-center">
                  <Button size="sm" variant="ghost" class="text-xs px-2 h-8" @click="openPoolDialog(card.id)">
                    字表
                  </Button>
                  <Button size="sm" variant="outline" @click="startSpecialDrill(card.id)">
                    开始专项
                    <ArrowRight class="ml-1 size-3.5" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        </section>

        <!-- Section 3: Advanced large pools -->
        <section v-if="advancedPoolDrills.length > 0" class="flex flex-col gap-4">
          <h2 class="text-lg tracking-tight font-semibold">
            高阶大词池检验
          </h2>
          <div class="gap-4 grid md:grid-cols-2">
            <Card
              v-for="card in advancedPoolDrills"
              :key="card.id"
              class="flex flex-col transition-colors justify-between hover:border-primary/40"
            >
              <CardHeader>
                <div class="flex gap-2 items-center justify-between">
                  <CardTitle class="text-base">
                    {{ card.title }}
                  </CardTitle>
                  <Badge variant="secondary" class="text-[11px] shrink-0">
                    {{ card.badge }}
                  </Badge>
                </div>
                <CardDescription class="text-xs leading-relaxed">
                  {{ card.description }}
                </CardDescription>
              </CardHeader>
              <CardContent class="flex flex-wrap gap-2 items-center justify-between">
                <div class="text-xs text-muted-foreground flex flex-col gap-0.5 tabular-nums">
                  <span v-if="presetMasteryStats(card.id)">
                    已会 {{ presetMasteryStats(card.id)!.mastered }}/{{ presetMasteryStats(card.id)!.total }}（剩 {{ presetMasteryStats(card.id)!.remaining }}）
                  </span>
                  <span v-else class="font-mono">词池 {{ card.poolSize.toLocaleString() }}</span>
                  <span
                    v-if="drillProgress.getRecord(card.id)"
                    class="text-[11px]"
                  >
                    已练 {{ drillProgress.getRecord(card.id)!.runs }} 次 · 最高 {{ drillProgress.getRecord(card.id)!.bestCpm }} 字/分
                  </span>
                </div>
                <div class="flex gap-1.5 items-center">
                  <Button size="sm" variant="ghost" class="text-xs px-2 h-8" @click="openPoolDialog(card.id)">
                    字表
                  </Button>
                  <Button size="sm" variant="outline" @click="startSpecialDrill(card.id)">
                    开始检验
                    <ArrowRight class="ml-1 size-3.5" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        </section>
      </template>

      <!-- Ziranma & Quanpin: Reference (Ziranma) + Article-only Practice -->
      <template v-else>
        <section v-if="settings.state.scheme === 'ziranma'" class="flex flex-col gap-4">
          <Card>
            <CardHeader class="flex flex-row flex-wrap gap-3 items-center justify-between">
              <div>
                <CardTitle class="flex gap-2 items-center">
                  <Sparkles class="text-primary size-4" />
                  自然码双拼键位熟度图
                </CardTitle>
                <CardDescription>严格对齐 Rime double_pinyin.schema.yaml 拼写代数；点击任意键位可专练该键关联音节。</CardDescription>
              </div>
              <div class="flex flex-wrap gap-2 items-center">
                <Badge variant="secondary" class="text-xs font-normal tabular-nums">
                  已会 {{ ziranmaTotalStats.mastered }}/{{ ziranmaTotalStats.total }} · 巩固 {{ ziranmaTotalStats.learning }} · 薄弱 {{ ziranmaTotalStats.weak }}
                </Badge>
                <Button
                  :variant="settings.state.skipMasteredSyllables ? 'secondary' : 'outline'"
                  size="sm"
                  class="text-xs h-8"
                  @click="settings.state.skipMasteredSyllables = !settings.state.skipMasteredSyllables"
                >
                  {{ settings.state.skipMasteredSyllables ? '跳过已会' : '包含已会' }}
                </Button>
                <Button variant="outline" size="sm" class="text-xs h-8" @click="openZiranmaDialog('zrm-all')">
                  <ListChecks class="mr-1 size-3.5" />
                  音节表
                </Button>
                <Button size="sm" @click="startZiranmaFlashcard('all')">
                  韵母闪卡
                </Button>
                <Button variant="outline" size="sm" @click="startZiranmaFlashcard('hard')">
                  难点闪卡
                </Button>
              </div>
            </CardHeader>
            <CardContent class="flex flex-col gap-4">
              <div class="pb-1 flex flex-col gap-1.5 overflow-x-auto">
                <div v-for="(row, rowIdx) in ROWS" :key="rowIdx" class="flex gap-1.5 min-w-max justify-center">
                  <button
                    v-for="key in row"
                    :key="key"
                    type="button"
                    class="px-2 py-1.5 text-left border rounded-xl flex flex-col h-[4.6rem] w-[5.1rem] transition-all justify-between"
                    :class="ziranmaKeyHeatClass(key)"
                    :title="`点击专练键位 ${key.toUpperCase()} 关联音节（已会 ${ziranmaKeyMasteryMap.get(key)?.mastered ?? 0}/${ziranmaKeyMasteryMap.get(key)?.total ?? 0}）`"
                    @click="startZiranmaSyllableDrill(`zrm-key:${key}`)"
                  >
                    <div class="leading-none flex items-center justify-between">
                      <span class="text-sm font-mono font-semibold uppercase">{{ key }}</span>
                      <span
                        v-if="ziranmaMap.get(key)?.initial && ziranmaMap.get(key)!.initial!.length > 1"
                        class="text-xs text-primary font-mono font-semibold"
                      >
                        {{ ziranmaMap.get(key)?.initial }}
                      </span>
                      <span
                        v-else-if="ziranmaKeyMasteryMap.get(key)"
                        class="text-[10px] text-muted-foreground font-mono tabular-nums"
                      >
                        {{ ziranmaKeyMasteryMap.get(key)!.mastered }}/{{ ziranmaKeyMasteryMap.get(key)!.total }}
                      </span>
                    </div>
                    <div class="text-xs text-muted-foreground leading-tight font-mono truncate">
                      {{ ziranmaMap.get(key)?.finals.join(' ') }}
                    </div>
                    <div
                      v-if="ziranmaKeyMasteryMap.get(key)"
                      class="rounded-full bg-foreground/10 h-1 overflow-hidden"
                    >
                      <div
                        class="h-full transition-all"
                        :class="ziranmaKeyMasteryMap.get(key)!.status === 'mastered'
                          ? 'bg-emerald-500'
                          : (ziranmaKeyMasteryMap.get(key)!.status === 'weak' ? 'bg-rose-500' : 'bg-amber-500')"
                        :style="{ width: `${Math.round(ziranmaKeyMasteryMap.get(key)!.masteryRatio * 100)}%` }"
                      />
                    </div>
                  </button>
                </div>
              </div>

              <div class="p-3 border rounded-xl bg-muted/30 flex flex-col gap-2">
                <div class="text-xs text-muted-foreground font-medium">
                  零声母规则（含 Rime 派生码）
                </div>
                <div class="flex flex-wrap gap-2">
                  <span
                    v-for="rule in ZERO_INITIAL_RULES"
                    :key="rule.py"
                    class="text-xs font-mono px-2 py-1 border rounded-md bg-background"
                  >
                    {{ rule.py }} → <strong class="text-primary">{{ rule.code }}</strong>
                  </span>
                </div>
              </div>
            </CardContent>
          </Card>
        </section>

        <section v-if="settings.state.scheme === 'ziranma'" class="flex flex-col gap-4">
          <div>
            <h2 class="text-lg tracking-tight font-semibold">
              音节过筛训练（2 键直测 · 自动跳过已会）
            </h2>
            <p class="text-xs text-muted-foreground mt-0.5">
              用英文键盘直接敲 2 个双拼键，精准区分声母/韵母错键；达标音节自动标熟并跳过，与文章跟打共享同一份熟度表。
            </p>
          </div>

          <Card class="transition-colors hover:border-rose-500/40">
            <CardContent class="flex flex-wrap gap-4 items-center justify-between">
              <div class="flex flex-col gap-1">
                <div class="text-sm font-semibold flex flex-wrap gap-2 items-center">
                  累计薄弱音节专练
                  <Badge variant="secondary" class="text-[11px] tabular-nums">
                    当前 {{ ziranmaWeakItems.length }} 音节
                  </Badge>
                </div>
                <p class="text-xs text-muted-foreground">
                  汇总直测与文章跟打中出错、看提示或偏慢的音节，集中回炉直到全部标熟。
                </p>
              </div>
              <div class="flex flex-wrap gap-2 items-center">
                <Button
                  size="sm"
                  variant="ghost"
                  :disabled="ziranmaWeakItems.length === 0"
                  @click="openZiranmaDialog('zrm-weak')"
                >
                  <ListChecks class="mr-1 size-3.5" />
                  音节表
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  :disabled="ziranmaWeakItems.length === 0"
                  @click="startZiranmaSyllableDrill('zrm-weak')"
                >
                  开始直测
                  <ArrowRight class="ml-1 size-3.5" />
                </Button>
              </div>
            </CardContent>
          </Card>

          <div class="gap-4 grid md:grid-cols-2">
            <Card
              v-for="card in ZIRANMA_POOL_CARDS"
              :key="card.id"
              class="flex flex-col transition-colors justify-between hover:border-primary/40"
            >
              <CardHeader>
                <div class="flex gap-2 items-center justify-between">
                  <CardTitle class="text-base">
                    {{ card.title }}
                  </CardTitle>
                  <Badge variant="secondary" class="text-[11px] shrink-0">
                    {{ card.badge }}
                  </Badge>
                </div>
                <CardDescription class="text-xs leading-relaxed">
                  {{ card.description }}
                </CardDescription>
              </CardHeader>
              <CardContent class="flex flex-col gap-3">
                <div v-if="ziranmaPoolStats(card.id)" class="rounded-full bg-muted h-1 overflow-hidden">
                  <div
                    class="h-full transition-all duration-200"
                    :class="ziranmaPoolStats(card.id)!.remaining === 0 ? 'bg-emerald-500' : 'bg-primary'"
                    :style="{ width: `${ziranmaProgressPercent(ziranmaPoolStats(card.id))}%` }"
                  />
                </div>
                <div class="flex flex-wrap gap-2 items-center justify-between">
                  <span v-if="ziranmaPoolStats(card.id)" class="text-xs text-muted-foreground tabular-nums">
                    已会 {{ ziranmaPoolStats(card.id)!.mastered }}/{{ ziranmaPoolStats(card.id)!.total }}（剩 {{ ziranmaPoolStats(card.id)!.remaining }}）
                  </span>
                  <div class="flex gap-1.5 items-center">
                    <Button size="sm" variant="ghost" class="text-xs px-2 h-8" @click="openZiranmaDialog(card.id)">
                      音节表
                    </Button>
                    <Button size="sm" variant="outline" @click="startZiranmaSyllableDrill(card.id)">
                      开始直测
                      <ArrowRight class="ml-1 size-3.5" />
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </section>

        <section class="flex flex-col gap-4">
          <div class="flex flex-wrap gap-2 items-center justify-between">
            <div>
              <h2 class="text-lg tracking-tight font-semibold">
                文章跟打推荐
              </h2>
              <p class="text-xs text-muted-foreground mt-0.5">
                全拼与自然码双拼采用整句/词组输入；自然码文章结算时会自动把单音字音节熟度同步到上方键位图。
              </p>
            </div>
            <Button variant="outline" size="sm" @click="router.push('/articles')">
              查看全部 {{ allArticles.length }} 篇文章
              <ArrowRight class="ml-1 size-3.5" />
            </Button>
          </div>

          <div class="gap-4 grid md:grid-cols-2">
            <Card
              v-for="article in recommendedArticles"
              :key="article.id"
              class="flex flex-col transition-colors justify-between hover:border-primary/40"
            >
              <CardHeader>
                <div class="flex gap-2 items-center justify-between">
                  <CardTitle class="text-base flex gap-2 items-center">
                    <BookOpen class="text-primary shrink-0 size-4" />
                    {{ articlesStore.isFavorite(article.id) ? `★ ${article.title}` : article.title }}
                  </CardTitle>
                  <Badge variant="secondary" class="text-[11px] shrink-0">
                    {{ article.category }}
                  </Badge>
                </div>
                <CardDescription class="text-xs leading-relaxed line-clamp-2">
                  {{ article.content.replace(/\n+/g, ' ') }}
                </CardDescription>
              </CardHeader>
              <CardContent class="flex flex-wrap gap-2 items-center justify-between">
                <div class="text-xs text-muted-foreground flex flex-wrap gap-2 items-center tabular-nums">
                  <span class="font-mono">{{ [...article.content.replace(/\n/g, '')].length }} 字</span>
                  <template v-if="getArticleZiranmaScore(article.content)">
                    <span>· 含 {{ getArticleZiranmaScore(article.content)!.unmasteredCount }} 未会音节</span>
                    <span
                      v-if="getArticleZiranmaScore(article.content)!.weakCount > 0"
                      class="text-rose-600 dark:text-rose-400"
                    >
                      ({{ getArticleZiranmaScore(article.content)!.weakCount }} 薄弱)
                    </span>
                  </template>
                </div>
                <Button size="sm" variant="outline" @click="startArticle(article.id)">
                  开始跟打
                  <ArrowRight class="ml-1 size-3.5" />
                </Button>
              </CardContent>
            </Card>
          </div>
        </section>
      </template>
    </template>

    <TigerPoolMasteryDialog
      v-if="data"
      :open="poolDialogState.open"
      :title="poolDialogState.title"
      :pool="poolDialogState.pool"
      :index="data.index"
      @update:open="onPoolDialogOpenChange"
    />

    <ZiranmaSyllableMasteryDialog
      :open="ziranmaDialogState.open"
      :title="ziranmaDialogState.title"
      :items="ziranmaDialogState.items"
      @update:open="onZiranmaDialogOpenChange"
    />
  </div>
</template>
