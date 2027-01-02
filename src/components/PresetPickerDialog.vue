<script setup lang="ts">
import type { DictionaryIndex } from '@/engine/dictionary'
import type { SpecialDrillCard } from '@/engine/scheme'
import type { TigerPoolMasteryStats } from '@/engine/tiger-mastery'
import type { ArticleItem, ArticleMeta, PracticeMode } from '@/engine/types'
import {
  Check,
  CheckCircle2,
  Search,
  Star,
  X,
} from '@lucide/vue'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  getSpecialDrillCatalog,
  getTigerPresetPool,
  getTigerStageCatalog,
  MODE_META,
} from '@/engine/scheme'
import { SHORTCUTS } from '@/lib/shortcuts'
import { useArticlesStore } from '@/stores/articles'
import { useTigerMasteryStore } from '@/stores/tiger-mastery'

type PickerTab = 'stages' | 'special' | 'pools' | 'articles'

const props = defineProps<{
  open: boolean
  mode: PracticeMode
  modelValue: string
  index: DictionaryIndex
  articles: Array<ArticleMeta | ArticleItem>
  autoFocusSearch?: boolean
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  'update:modelValue': [value: string]
}>()

const SPECIAL_IDS = new Set([
  'tiger-weak',
  'tiger-one',
  'tiger-two',
  'tiger-three',
  'tiger-four',
  'tiger-collision',
  'tiger-multi',
])

const tigerMastery = useTigerMasteryStore()
const articlesStore = useArticlesStore()

const activeTab = ref<PickerTab>('stages')
const searchQuery = ref('')
const searchInputRef = useTemplateRef<HTMLInputElement>('searchInputRef')

const isSearching = computed(() => searchQuery.value.trim().length > 0)

const stageCatalog = computed(() => {
  if (props.mode !== 'shape')
    return []
  return getTigerStageCatalog(props.index)
})

const specialCatalog = computed(() => {
  if (props.mode !== 'shape')
    return []
  return getSpecialDrillCatalog('shape', props.index)
})

const coreSpecialDrills = computed<SpecialDrillCard[]>(() => {
  return specialCatalog.value.filter(card => card.section === 'shortcut' || card.section === 'painpoint')
})

const largePoolDrills = computed<SpecialDrillCard[]>(() => {
  return specialCatalog.value.filter(card => card.section === 'advanced')
})

const weakPoolSize = computed(() => {
  if (!props.open || props.mode !== 'shape')
    return 0
  return getTigerPresetPool('tiger-weak', props.index, tigerMastery.records, tigerMastery.rules)?.pool.length ?? 0
})

// Gate mastery aggregation on dialog visibility so zero work runs while typing
const statsByPresetId = computed(() => {
  const map = new Map<string, TigerPoolMasteryStats>()
  if (!props.open || props.mode !== 'shape')
    return map

  const ids: string[] = [
    ...stageCatalog.value.flatMap(stage => [
      stage.id,
      ...stage.chunks.map(chunk => chunk.id),
    ]),
    ...coreSpecialDrills.value.map(card => card.id),
    ...largePoolDrills.value.map(card => card.id),
  ]

  for (const id of ids) {
    const info = getTigerPresetPool(id, props.index, tigerMastery.records, tigerMastery.rules)
    if (info)
      map.set(id, tigerMastery.getPoolStats(info.pool))
  }
  return map
})

const sortedArticles = computed(() => {
  const favs: Array<ArticleMeta | ArticleItem> = []
  const others: Array<ArticleMeta | ArticleItem> = []
  for (const article of props.articles) {
    if (articlesStore.isFavorite(article.id))
      favs.push(article)
    else
      others.push(article)
  }
  return [
    ...favs,
    ...others,
  ]
})

const tabs = computed<Array<{ id: PickerTab, label: string, count?: number }>>(() => {
  if (props.mode !== 'shape') {
    return [
      { id: 'articles', label: '文章跟打', count: props.articles.length },
    ]
  }
  return [
    { id: 'stages', label: '单字阶梯' },
    { id: 'special', label: '简码专项' },
    { id: 'pools', label: '大词池' },
    { id: 'articles', label: '文章跟打', count: props.articles.length },
  ]
})

interface SearchResultItem {
  id: string
  category: string
  label: string
  meta?: string
  keywords: string
  isFavorite?: boolean
}

const searchResults = computed<SearchResultItem[]>(() => {
  const q = searchQuery.value.trim().toLowerCase()
  if (!q)
    return []

  const items: SearchResultItem[] = []
  if (props.mode === 'shape') {
    for (const stage of stageCatalog.value) {
      for (const chunk of stage.chunks) {
        const stats = statsByPresetId.value.get(chunk.id)
        items.push({
          id: chunk.id,
          category: stage.title,
          label: chunk.label,
          meta: stats
            ? `已会 ${stats.mastered}/${stats.total}`
            : chunk.rangeLabel,
          keywords: `${stage.title} ${chunk.label} ${chunk.shortLabel} ${chunk.rangeLabel} ${chunk.sampleChars.join('')}`.toLowerCase(),
        })
      }
      const stageStats = statsByPresetId.value.get(stage.id)
      items.push({
        id: stage.id,
        category: '整段合练',
        label: `${stage.title} 合练 (${stage.rangeLabel})`,
        meta: stageStats
          ? `已会 ${stageStats.mastered}/${stageStats.total}`
          : undefined,
        keywords: `${stage.title} 合练 ${stage.rangeLabel} ${stage.badge}`.toLowerCase(),
      })
    }

    items.push({
      id: 'tiger-weak',
      category: '简码专项',
      label: '虎码 · 累计薄弱生字',
      meta: `当前 ${weakPoolSize.value} 字`,
      keywords: '虎码 累计 薄弱 生字 weak'.toLowerCase(),
    })

    for (const card of coreSpecialDrills.value) {
      const stats = statsByPresetId.value.get(card.id)
      items.push({
        id: card.id,
        category: '简码专项',
        label: card.title,
        meta: stats
          ? `已会 ${stats.mastered}/${stats.total}`
          : `词池 ${card.poolSize}`,
        keywords: `${card.title} ${card.badge} ${card.description}`.toLowerCase(),
      })
    }

    for (const card of largePoolDrills.value) {
      const stats = statsByPresetId.value.get(card.id)
      items.push({
        id: card.id,
        category: '大词池',
        label: card.title,
        meta: stats
          ? `已会 ${stats.mastered}/${stats.total}`
          : `词池 ${card.poolSize}`,
        keywords: `${card.id} ${card.title} ${card.badge} ${card.description}`.toLowerCase(),
      })
    }
  }

  for (const article of sortedArticles.value) {
    const progressText = getArticleProgressLabel(article.id)
    items.push({
      id: `article:${article.id}`,
      category: article.category || '文章',
      label: article.title,
      meta: progressText ?? ('source' in article && article.source
        ? article.source
        : undefined),
      isFavorite: articlesStore.isFavorite(article.id),
      keywords: `${article.title} ${article.category ?? ''} ${'source' in article
        ? (article.source ?? '')
        : ''} 文章`.toLowerCase(),
    })
  }

  return items.filter(item => item.keywords.includes(q))
})

function resolveInitialTab(): PickerTab {
  if (props.mode !== 'shape' || props.modelValue.startsWith('article:'))
    return 'articles'
  if (props.modelValue.startsWith('freq-'))
    return 'pools'
  if (SPECIAL_IDS.has(props.modelValue))
    return 'special'
  return 'stages'
}

function getPoolProgressPercent(id: string): number {
  const stats = statsByPresetId.value.get(id)
  if (!stats || stats.total === 0)
    return 0
  return Math.min(100, Math.round((stats.mastered / stats.total) * 100))
}

function getArticleProgressLabel(articleId: string): string | null {
  const prog = articlesStore.getProgress(articleId)
  if (!prog || prog.totalSegments <= 0)
    return null
  const done = prog.completedSegments.length
  if (done <= 0)
    return null
  if (done >= prog.totalSegments)
    return '已打完'
  return `已完 ${done}/${prog.totalSegments} 段`
}

function selectPreset(id: string): void {
  emit('update:modelValue', id)
  emit('update:open', false)
}

function onSearchEnter(): void {
  if (!isSearching.value)
    return
  const first = searchResults.value[0]
  if (first)
    selectPreset(first.id)
}

function onOpenChange(val: boolean): void {
  emit('update:open', val)
}

watch(() => props.open, (isOpen) => {
  if (!isOpen)
    return
  searchQuery.value = ''
  activeTab.value = resolveInitialTab()
  if (props.autoFocusSearch) {
    nextTick(() => {
      searchInputRef.value?.focus()
    })
  }
})
</script>

<template>
  <Dialog :open="open" @update:open="onOpenChange">
    <DialogContent class="p-0 rounded-2xl flex flex-col gap-0 max-h-[85dvh] overflow-hidden sm:max-w-3xl">
      <DialogHeader class="px-4 pb-3 pt-4 border-b gap-3 sm:px-6 sm:pt-5">
        <div class="pr-8 flex flex-wrap gap-2 items-center">
          <DialogTitle class="text-lg">
            选择练习内容
          </DialogTitle>
          <Badge variant="secondary" class="text-xs font-normal">
            {{ MODE_META[mode].label }}
          </Badge>
        </div>
        <DialogDescription class="sr-only">
          按分类浏览或搜索切换练习题库与文章
        </DialogDescription>

        <div class="relative">
          <Search class="text-muted-foreground size-4 pointer-events-none left-3 top-1/2 absolute -translate-y-1/2" />
          <input
            ref="searchInputRef"
            v-model="searchQuery"
            type="text"
            autocomplete="off"
            spellcheck="false"
            :placeholder="mode === 'shape' ? '搜分组、专项、字数（如 3500 / 重码）或文章名…' : '搜索文章标题、分类或作者…'"
            class="text-sm pl-9 pr-9 border rounded-xl bg-muted/35 h-10 w-full transition-colors focus:outline-none focus:border-primary/70 focus:bg-background focus:ring-2 focus:ring-primary/15"
            @keydown.enter.prevent="onSearchEnter"
          >
          <button
            v-if="searchQuery"
            type="button"
            class="text-muted-foreground p-1 rounded-md right-2 top-1/2 absolute hover:text-foreground hover:bg-muted -translate-y-1/2"
            aria-label="清空搜索"
            @click="searchQuery = ''"
          >
            <X class="size-3.5" />
          </button>
        </div>

        <div
          v-if="mode === 'shape' && !isSearching"
          class="no-scrollbar p-0.5 border border-border/80 rounded-xl bg-muted/50 flex flex-nowrap gap-0.5 items-center overflow-x-auto"
        >
          <button
            v-for="tab in tabs"
            :key="tab.id"
            type="button"
            class="text-xs px-3 py-1.5 rounded-lg flex flex-1 shrink-0 gap-1.5 whitespace-nowrap transition-colors items-center justify-center sm:text-sm"
            :class="activeTab === tab.id
              ? 'bg-background text-foreground font-medium shadow-xs'
              : 'text-muted-foreground hover:text-foreground'"
            @click="activeTab = tab.id"
          >
            <span>{{ tab.label }}</span>
            <span
              v-if="tab.count !== undefined"
              class="text-[11px] opacity-70 tabular-nums"
            >
              {{ tab.count }}
            </span>
          </button>
        </div>
      </DialogHeader>

      <!-- Scrollable Body -->
      <div class="px-4 py-4 flex-1 overflow-y-auto sm:px-6">
        <!-- Unified Search Results -->
        <div v-if="isSearching" class="flex flex-col gap-1.5">
          <div
            v-if="searchResults.length === 0"
            class="text-sm text-muted-foreground py-12 text-center"
          >
            未找到匹配「{{ searchQuery }}」的练习内容
          </div>
          <button
            v-for="item in searchResults"
            :key="item.id"
            type="button"
            class="px-3.5 py-2.5 text-left border rounded-xl flex gap-3 transition-colors items-center justify-between"
            :class="modelValue === item.id
              ? 'border-primary/60 bg-primary/8'
              : 'border-border/80 bg-background hover:border-primary/40 hover:bg-muted/35'"
            @click="selectPreset(item.id)"
          >
            <div class="flex flex-1 gap-2 min-w-0 items-center">
              <Badge variant="outline" class="text-[11px] font-normal shrink-0">
                {{ item.category }}
              </Badge>
              <Star
                v-if="item.isFavorite"
                class="text-amber-500 shrink-0 size-3.5 fill-amber-500"
              />
              <span class="text-sm font-medium truncate">{{ item.label }}</span>
            </div>
            <div class="flex shrink-0 gap-2 items-center">
              <span v-if="item.meta" class="text-xs text-muted-foreground tabular-nums">
                {{ item.meta }}
              </span>
              <Check v-if="modelValue === item.id" class="text-primary size-4" />
            </div>
          </button>
        </div>

        <!-- Tab 1: Single-char frequency stages -->
        <div v-else-if="mode === 'shape' && activeTab === 'stages'" class="flex flex-col gap-5">
          <div
            v-for="stage in stageCatalog"
            :key="stage.id"
            class="flex flex-col gap-2.5"
          >
            <div class="flex flex-wrap gap-2 items-center justify-between">
              <div class="flex flex-wrap gap-2 items-center">
                <span class="text-sm font-semibold">{{ stage.title }}</span>
                <Badge variant="outline" class="text-[11px] font-mono">
                  #{{ stage.rangeLabel }}
                </Badge>
                <span
                  v-if="statsByPresetId.get(stage.id)"
                  class="text-xs text-muted-foreground tabular-nums"
                >
                  已会 {{ statsByPresetId.get(stage.id)!.mastered }}/{{ statsByPresetId.get(stage.id)!.total }}
                </span>
              </div>
              <Button
                size="sm"
                :variant="modelValue === stage.id ? 'default' : 'outline'"
                class="text-xs rounded-lg h-7"
                @click="selectPreset(stage.id)"
              >
                <Check v-if="modelValue === stage.id" class="mr-1 size-3" />
                整 500 合练
              </Button>
            </div>

            <div class="gap-2 grid grid-cols-2 sm:grid-cols-5">
              <button
                v-for="chunk in stage.chunks"
                :key="chunk.id"
                type="button"
                class="keycap-press p-2.5 text-left border rounded-xl flex flex-col gap-1.5 transition-all"
                :class="modelValue === chunk.id
                  ? 'border-primary bg-primary/8 ring-1 ring-primary/30'
                  : (statsByPresetId.get(chunk.id)?.remaining === 0 && (statsByPresetId.get(chunk.id)?.total ?? 0) > 0
                    ? 'border-emerald-500/45 bg-emerald-500/[0.04] hover:border-emerald-500/70'
                    : 'border-border bg-background hover:border-primary/50 hover:bg-accent/40')"
                @click="selectPreset(chunk.id)"
              >
                <div class="flex gap-1 items-center justify-between">
                  <span class="text-xs font-semibold">{{ chunk.shortLabel }}</span>
                  <CheckCircle2
                    v-if="statsByPresetId.get(chunk.id)?.remaining === 0 && (statsByPresetId.get(chunk.id)?.total ?? 0) > 0"
                    class="text-emerald-600 shrink-0 size-3.5 dark:text-emerald-400"
                  />
                  <span v-else class="text-[10px] text-muted-foreground font-mono">
                    {{ chunk.rangeLabel }}
                  </span>
                </div>
                <div class="text-[11px] text-muted-foreground tracking-wider truncate">
                  {{ chunk.sampleChars.slice(0, 4).join(' ') }}
                </div>
                <div class="rounded-full bg-muted h-1 w-full overflow-hidden">
                  <div
                    class="h-full transition-all"
                    :class="statsByPresetId.get(chunk.id)?.remaining === 0 ? 'bg-emerald-500' : 'bg-primary'"
                    :style="{ width: `${getPoolProgressPercent(chunk.id)}%` }"
                  />
                </div>
                <span
                  v-if="statsByPresetId.get(chunk.id)"
                  class="text-[10px] text-muted-foreground tabular-nums"
                >
                  已会 {{ statsByPresetId.get(chunk.id)!.mastered }}/{{ statsByPresetId.get(chunk.id)!.total }}
                </span>
              </button>
            </div>
          </div>
        </div>

        <!-- Tab 2: Special drills -->
        <div v-else-if="mode === 'shape' && activeTab === 'special'" class="flex flex-col gap-3">
          <button
            type="button"
            class="keycap-press p-3.5 text-left border rounded-xl flex gap-3 transition-all items-center justify-between"
            :class="modelValue === 'tiger-weak'
              ? 'border-primary bg-primary/8 ring-1 ring-primary/30'
              : 'border-rose-500/35 bg-rose-500/[0.03] hover:border-rose-500/60'"
            @click="selectPreset('tiger-weak')"
          >
            <div class="flex flex-col gap-0.5">
              <div class="flex flex-wrap gap-2 items-center">
                <span class="text-sm font-semibold">累计薄弱生字</span>
                <Badge variant="secondary" class="text-[11px] tabular-nums">
                  当前 {{ weakPoolSize }} 字
                </Badge>
              </div>
              <span class="text-xs text-muted-foreground">
                {{ weakPoolSize > 0 ? '自动按出错与回改次数从高到低汇总强化' : '暂无薄弱字，练习出错或回改后会自动收集到这里' }}
              </span>
            </div>
            <Check v-if="modelValue === 'tiger-weak'" class="text-primary shrink-0 size-4" />
          </button>

          <div class="gap-2.5 grid grid-cols-1 sm:grid-cols-2">
            <button
              v-for="card in coreSpecialDrills"
              :key="card.id"
              type="button"
              class="keycap-press p-3.5 text-left border rounded-xl flex flex-col gap-2 transition-all"
              :class="modelValue === card.id
                ? 'border-primary bg-primary/8 ring-1 ring-primary/30'
                : 'border-border bg-background hover:border-primary/50 hover:bg-accent/35'"
              @click="selectPreset(card.id)"
            >
              <div class="flex gap-2 items-center justify-between">
                <span class="text-sm font-semibold">{{ card.title }}</span>
                <div class="flex shrink-0 gap-1.5 items-center">
                  <Badge variant="secondary" class="text-[10px]">
                    {{ card.badge }}
                  </Badge>
                  <Check v-if="modelValue === card.id" class="text-primary size-4" />
                </div>
              </div>
              <p class="text-xs text-muted-foreground line-clamp-2">
                {{ card.description }}
              </p>
              <div
                v-if="statsByPresetId.get(card.id)"
                class="mt-auto pt-1 flex flex-col gap-1"
              >
                <div class="rounded-full bg-muted h-1 w-full overflow-hidden">
                  <div
                    class="h-full transition-all"
                    :class="statsByPresetId.get(card.id)!.remaining === 0 ? 'bg-emerald-500' : 'bg-primary'"
                    :style="{ width: `${getPoolProgressPercent(card.id)}%` }"
                  />
                </div>
                <span class="text-[11px] text-muted-foreground tabular-nums">
                  已会 {{ statsByPresetId.get(card.id)!.mastered }}/{{ statsByPresetId.get(card.id)!.total }} · 剩 {{ statsByPresetId.get(card.id)!.remaining }}
                </span>
              </div>
            </button>
          </div>
        </div>

        <!-- Tab 3: Smooth large pools -->
        <div v-else-if="mode === 'shape' && activeTab === 'pools'" class="flex flex-col gap-3">
          <div class="text-xs text-muted-foreground px-3.5 py-2.5 border border-border/70 rounded-xl bg-muted/30">
            开启「跳过已会熟字」时，大词池会按字频从高到低循序推进，常用字优先出现。
          </div>

          <div class="gap-2.5 grid grid-cols-1 sm:grid-cols-2">
            <button
              v-for="card in largePoolDrills"
              :key="card.id"
              type="button"
              class="keycap-press p-3.5 text-left border rounded-xl flex flex-col gap-2 transition-all"
              :class="modelValue === card.id
                ? 'border-primary bg-primary/8 ring-1 ring-primary/30'
                : 'border-border bg-background hover:border-primary/50 hover:bg-accent/35'"
              @click="selectPreset(card.id)"
            >
              <div class="flex gap-2 items-center justify-between">
                <span class="text-sm font-semibold">{{ card.title }}</span>
                <div class="flex shrink-0 gap-1.5 items-center">
                  <Badge variant="secondary" class="text-[10px]">
                    {{ card.badge }}
                  </Badge>
                  <Check v-if="modelValue === card.id" class="text-primary size-4" />
                </div>
              </div>
              <p class="text-xs text-muted-foreground line-clamp-2">
                {{ card.description }}
              </p>
              <div
                v-if="statsByPresetId.get(card.id)"
                class="mt-auto pt-1 flex flex-col gap-1"
              >
                <div class="rounded-full bg-muted h-1 w-full overflow-hidden">
                  <div
                    class="h-full transition-all"
                    :class="statsByPresetId.get(card.id)!.remaining === 0 ? 'bg-emerald-500' : 'bg-primary'"
                    :style="{ width: `${getPoolProgressPercent(card.id)}%` }"
                  />
                </div>
                <span class="text-[11px] text-muted-foreground tabular-nums">
                  已会 {{ statsByPresetId.get(card.id)!.mastered }}/{{ statsByPresetId.get(card.id)!.total }} · 剩 {{ statsByPresetId.get(card.id)!.remaining }}
                </span>
              </div>
            </button>
          </div>
        </div>

        <!-- Tab 4: Articles (also default view in pinyin mode) -->
        <div v-else class="gap-2 grid grid-cols-1 sm:grid-cols-2">
          <div
            v-if="sortedArticles.length === 0"
            class="text-sm text-muted-foreground py-12 text-center col-span-full"
          >
            暂无文章
          </div>
          <button
            v-for="article in sortedArticles"
            :key="article.id"
            type="button"
            class="keycap-press px-3.5 py-3 text-left border rounded-xl flex gap-2.5 transition-all items-center justify-between"
            :class="modelValue === `article:${article.id}`
              ? 'border-primary bg-primary/8 ring-1 ring-primary/30'
              : 'border-border bg-background hover:border-primary/50 hover:bg-accent/35'"
            @click="selectPreset(`article:${article.id}`)"
          >
            <div class="flex flex-1 flex-col gap-1 min-w-0">
              <div class="flex gap-1.5 min-w-0 items-center">
                <Star
                  v-if="articlesStore.isFavorite(article.id)"
                  class="text-amber-500 shrink-0 size-3.5 fill-amber-500"
                />
                <span class="text-sm font-medium truncate">{{ article.title }}</span>
              </div>
              <div class="flex flex-wrap gap-1.5 items-center">
                <Badge variant="outline" class="text-[10px] font-normal px-1.5 py-0">
                  {{ article.category || '未分类' }}
                </Badge>
                <span
                  v-if="'source' in article && article.source"
                  class="text-[11px] text-muted-foreground truncate"
                >
                  {{ article.source }}
                </span>
              </div>
            </div>
            <div class="flex shrink-0 gap-1.5 items-center">
              <Badge
                v-if="getArticleProgressLabel(article.id)"
                variant="secondary"
                class="text-[10px] font-normal tabular-nums"
                :class="getArticleProgressLabel(article.id) === '已打完'
                  ? 'text-emerald-700 bg-emerald-500/12 dark:text-emerald-400'
                  : ''"
              >
                {{ getArticleProgressLabel(article.id) }}
              </Badge>
              <Check v-if="modelValue === `article:${article.id}`" class="text-primary size-4" />
            </div>
          </button>
        </div>
      </div>

      <!-- Footer -->
      <div class="text-[11px] text-muted-foreground px-4 py-2.5 border-t bg-muted/20 flex gap-3 items-center justify-between sm:px-6">
        <span>点击条目立即切换</span>
        <span class="hidden sm:inline">{{ SHORTCUTS.clearInput.shortLabel }} 关闭 · {{ SHORTCUTS.quickPick.label }} 快速搜索</span>
      </div>
    </DialogContent>
  </Dialog>
</template>
