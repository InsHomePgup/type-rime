<script setup lang="ts">
import type { LoadedCoreData } from '@/engine/dictionary'
import type { FlashcardItem, FlashcardMode } from '@/engine/flashcard'
import type { SchemeId } from '@/engine/types'
import { ArrowRight, BookOpen, Loader2, Sparkles } from '@lucide/vue'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { loadCoreDictionary } from '@/engine/dictionary'
import {
  buildTigerSymbolsDeck,
  buildZiranmaFinalsDeck,
} from '@/engine/flashcard'
import { getSpecialDrillCatalog, SCHEME_META } from '@/engine/scheme'
import { SCHEME_IDS } from '@/engine/types'
import { ZIRANMA_KEYMAP } from '@/engine/ziranma'

const settings = useSettingsStore()
const articlesStore = useArticlesStore()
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

const allArticles = computed(() => [
  ...articlesStore.customArticles,
  ...(data.value?.articles ?? []),
])

const drillCatalog = computed(() => {
  if (!data.value)
    return []
  return getSpecialDrillCatalog(settings.state.scheme, data.value.index)
})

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

    <template v-else>
      <!-- Page header & scheme tabs -->
      <div class="flex flex-wrap gap-4 items-end justify-between">
        <div class="flex flex-col gap-1.5">
          <h1 class="text-2xl tracking-tight font-semibold">
            专项训练
          </h1>
          <p class="text-sm text-muted-foreground">
            {{ settings.state.scheme === 'tiger'
              ? '虎码支持乱序单字阶梯/专项突破与文章跟打。'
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

      <!-- Tiger quick tool + single-char catalog -->
      <template v-if="settings.state.scheme === 'tiger'">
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

        <section class="flex flex-col gap-4">
          <h2 class="text-lg tracking-tight font-semibold">
            乱序单字阶梯与专项突破
          </h2>
          <div class="gap-4 grid lg:grid-cols-3 md:grid-cols-2">
            <Card
              v-for="card in drillCatalog"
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
              <CardContent class="flex gap-2 items-center justify-between">
                <span class="text-xs text-muted-foreground font-mono">
                  词池 {{ card.poolSize.toLocaleString() }}
                </span>
                <Button size="sm" variant="outline" @click="startSpecialDrill(card.id)">
                  开始专项
                  <ArrowRight class="ml-1 size-3.5" />
                </Button>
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
                  自然码双拼键位图
                </CardTitle>
                <CardDescription>严格对齐 Rime double_pinyin.schema.yaml 拼写代数。</CardDescription>
              </div>
              <div class="flex gap-2 items-center">
                <Button size="sm" @click="startZiranmaFlashcard('all')">
                  全键位韵母闪卡
                </Button>
                <Button variant="outline" size="sm" @click="startZiranmaFlashcard('hard')">
                  高频难点闪卡
                </Button>
              </div>
            </CardHeader>
            <CardContent class="flex flex-col gap-4">
              <div class="pb-1 flex flex-col gap-1.5 overflow-x-auto">
                <div v-for="(row, rowIdx) in ROWS" :key="rowIdx" class="flex gap-1.5 min-w-max justify-center">
                  <div
                    v-for="key in row"
                    :key="key"
                    class="px-2 py-1.5 border rounded-xl bg-card flex flex-col h-16 w-[4.8rem] justify-between"
                  >
                    <div class="leading-none flex items-center justify-between">
                      <span class="text-sm font-mono font-semibold uppercase">{{ key }}</span>
                      <span
                        v-if="ziranmaMap.get(key)?.initial && ziranmaMap.get(key)!.initial!.length > 1"
                        class="text-xs text-primary font-mono font-semibold"
                      >
                        {{ ziranmaMap.get(key)?.initial }}
                      </span>
                    </div>
                    <div class="text-xs text-muted-foreground leading-tight font-mono">
                      {{ ziranmaMap.get(key)?.finals.join(' ') }}
                    </div>
                  </div>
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

        <section class="flex flex-col gap-4">
          <div class="flex flex-wrap gap-2 items-center justify-between">
            <div>
              <h2 class="text-lg tracking-tight font-semibold">
                文章跟打推荐
              </h2>
              <p class="text-xs text-muted-foreground mt-0.5">
                全拼与自然码双拼采用整句/词组输入，仅提供文章连贯跟打（不练乱序单字）。
              </p>
            </div>
            <Button variant="outline" size="sm" @click="router.push('/articles')">
              前往文章库 / 导入
              <ArrowRight class="ml-1 size-3.5" />
            </Button>
          </div>

          <div class="gap-4 grid md:grid-cols-2">
            <Card
              v-for="article in allArticles"
              :key="article.id"
              class="flex flex-col transition-colors justify-between hover:border-primary/40"
            >
              <CardHeader>
                <div class="flex gap-2 items-center justify-between">
                  <CardTitle class="text-base flex gap-2 items-center">
                    <BookOpen class="text-primary shrink-0 size-4" />
                    {{ article.title }}
                  </CardTitle>
                  <Badge variant="secondary" class="text-[11px] shrink-0">
                    {{ article.category }}
                  </Badge>
                </div>
                <CardDescription class="text-xs leading-relaxed line-clamp-2">
                  {{ article.content }}
                </CardDescription>
              </CardHeader>
              <CardContent class="flex gap-2 items-center justify-between">
                <span class="text-xs text-muted-foreground font-mono">
                  {{ [...article.content].length }} 字
                </span>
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
  </div>
</template>
