<script setup lang="ts">
import type { LoadedCoreData } from '@/engine/dictionary'
import type { FlashcardItem, FlashcardMode, KeyboardScope } from '@/engine/flashcard'
import type { SchemeId } from '@/engine/types'
import { ArrowRight, Loader2, Sparkles } from '@lucide/vue'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { loadCoreDictionary } from '@/engine/dictionary'
import {
  buildTigerRootsDeck,
  buildTigerSymbolsDeck,
  buildZiranmaFinalsDeck,
} from '@/engine/flashcard'
import { getSpecialDrillCatalog, SCHEME_META } from '@/engine/scheme'
import { TIGER_KEYMAP } from '@/engine/tiger'
import { SCHEME_IDS } from '@/engine/types'
import { ZIRANMA_KEYMAP } from '@/engine/ziranma'

const settings = useSettingsStore()
const router = useRouter()

const data = shallowRef<LoadedCoreData | null>(null)
const loadError = ref<string | null>(null)

const tigerScope = ref<KeyboardScope>('all')
const selectedTigerKey = ref<string | null>('e')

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

const SCOPE_OPTIONS: Array<{ id: KeyboardScope, label: string }> = [
  { id: 'all', label: '全键盘' },
  { id: 'left', label: '左手' },
  { id: 'right', label: '右手' },
  { id: 'top', label: '上排' },
  { id: 'middle', label: '中排' },
  { id: 'bottom', label: '下排' },
]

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

const QUANPIN_CONFUSABLES = [
  { title: '平翘舌', pairs: 'z / zh · c / ch · s / sh', tip: '留意舌尖位置，避免多打或漏打 h。' },
  { title: '前后鼻音', pairs: 'in / ing · en / eng', tip: '巩固尾键 g 的敲击节奏。' },
  { title: '边鼻音', pairs: 'n / l', tip: '常见南方口音易混声母，强化首键直觉。' },
] as const

const tigerMap = new Map(TIGER_KEYMAP.map(item => [item.key, item]))
const ziranmaMap = new Map(ZIRANMA_KEYMAP.map(item => [item.key, item]))

const selectedTigerInfo = computed(() => {
  if (!selectedTigerKey.value)
    return null
  return tigerMap.get(selectedTigerKey.value) ?? null
})

const selectedTigerSamples = computed(() => {
  if (!data.value || !selectedTigerKey.value)
    return []
  const key = selectedTigerKey.value
  return data.value.index.tigerEntries
    .filter(([, codes]) => codes[0]?.startsWith(key))
    .slice(0, 8)
    .map(([char, codes]) => ({ char, code: codes[0] ?? '' }))
})

const drillCatalog = computed(() => {
  if (!data.value)
    return []
  return getSpecialDrillCatalog(settings.state.scheme, data.value.index)
})

function startSpecialDrill(presetId: string): void {
  settings.state.presetId = presetId
  router.push('/')
}

function startTigerRootsFlashcard(): void {
  const scopeLabel = SCOPE_OPTIONS.find(s => s.id === tigerScope.value)?.label ?? '全键盘'
  activeFlashcard.value = {
    title: `虎码字根闪卡 · ${scopeLabel}`,
    subtitle: '看字根直接敲击所属键位，支持卡顿提示与盲测。',
    mode: 'tiger-roots',
    items: buildTigerRootsDeck(tigerScope.value),
    scheme: 'tiger',
  }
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
            专项训练与速记图谱
          </h1>
          <p class="text-sm text-muted-foreground">
            先用图谱与闪卡把字根 / 双拼韵母刻进肌肉记忆，再刷阶梯关卡与重码专项。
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

      <!-- Tiger Reference & Flashcard -->
      <section v-if="settings.state.scheme === 'tiger'" class="flex flex-col gap-4">
        <Card>
          <CardHeader class="flex flex-row flex-wrap gap-3 items-center justify-between">
            <div>
              <CardTitle class="flex gap-2 items-center">
                <Sparkles class="text-primary size-4" />
                虎码 26 键字根图谱
              </CardTitle>
              <CardDescription>点击任意键位查看一简字、主字根及高频例字。</CardDescription>
            </div>
            <div class="flex flex-wrap gap-2 items-center">
              <div class="p-0.5 border rounded-lg bg-muted/40 flex gap-0.5 items-center">
                <button
                  v-for="s in SCOPE_OPTIONS"
                  :key="s.id"
                  type="button"
                  class="text-xs px-2 py-1 rounded-md transition-colors"
                  :class="tigerScope === s.id
                    ? 'bg-background text-foreground font-medium shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'"
                  @click="tigerScope = s.id"
                >
                  {{ s.label }}
                </button>
              </div>
              <Button size="sm" @click="startTigerRootsFlashcard">
                开始字根闪卡
              </Button>
              <Button variant="outline" size="sm" @click="startTigerSymbolsFlashcard">
                `;` 快符闪卡 ({{ data.index.tigerFastSymbols.length }})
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
                  class="px-2 py-1.5 text-left border rounded-xl flex flex-col h-16 w-[4.8rem] transition-all justify-between"
                  :class="selectedTigerKey === key
                    ? 'border-primary bg-primary/10 ring-2 ring-primary/30'
                    : 'bg-card hover:bg-accent/50'"
                  @click="selectedTigerKey = key"
                >
                  <div class="leading-none flex items-center justify-between">
                    <span class="text-sm font-mono font-semibold uppercase">{{ key }}</span>
                    <span class="text-xs text-primary font-medium">{{ tigerMap.get(key)?.oneKeyChar }}</span>
                  </div>
                  <div class="text-xs text-muted-foreground truncate">
                    {{ tigerMap.get(key)?.mainRoots.join(' ') }}
                  </div>
                </button>
              </div>
            </div>

            <div
              v-if="selectedTigerInfo"
              class="p-3 border rounded-xl bg-muted/30 flex flex-wrap gap-3 items-center justify-between"
            >
              <div class="flex flex-wrap gap-3 items-center">
                <Badge class="text-sm font-mono uppercase">
                  {{ selectedTigerInfo.key }}
                </Badge>
                <span class="text-sm">
                  一简：<strong class="text-primary">{{ selectedTigerInfo.oneKeyChar }}</strong>
                </span>
                <span class="text-sm text-muted-foreground">
                  主字根：{{ selectedTigerInfo.mainRoots.join(' · ') }}
                </span>
              </div>
              <div class="flex flex-wrap gap-1.5 items-center">
                <span
                  v-for="sample in selectedTigerSamples"
                  :key="sample.char"
                  class="text-xs px-2 py-0.5 border rounded-md bg-background flex gap-1 items-baseline"
                >
                  <span class="font-medium">{{ sample.char }}</span>
                  <span class="text-primary font-mono">{{ sample.code }}</span>
                </span>
              </div>
            </div>
          </CardContent>
        </Card>
      </section>

      <!-- Ziranma Reference & Flashcard -->
      <section v-else-if="settings.state.scheme === 'ziranma'" class="flex flex-col gap-4">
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

      <!-- Quanpin Confusables Reference -->
      <section v-else class="gap-4 grid md:grid-cols-3">
        <Card v-for="item in QUANPIN_CONFUSABLES" :key="item.title">
          <CardHeader>
            <CardTitle class="text-base">
              {{ item.title }}
            </CardTitle>
            <CardDescription class="text-primary font-mono">
              {{ item.pairs }}
            </CardDescription>
          </CardHeader>
          <CardContent class="text-xs text-muted-foreground leading-relaxed">
            {{ item.tip }}
          </CardContent>
        </Card>
      </section>

      <!-- Tiered & Special Drills Catalog -->
      <section class="flex flex-col gap-4">
        <h2 class="text-lg tracking-tight font-semibold">
          阶梯关卡与专项突破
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
  </div>
</template>
