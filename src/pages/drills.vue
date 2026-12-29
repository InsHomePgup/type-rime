<script setup lang="ts">
import type { LoadedCoreData } from '@/engine/dictionary'
import type { TigerPoolMasteryStats } from '@/engine/tiger-mastery'
import { ArrowRight, CheckCircle2, ListChecks, Loader2, RotateCcw } from '@lucide/vue'
import TigerPoolMasteryDialog from '@/components/TigerPoolMasteryDialog.vue'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { loadCoreDictionary } from '@/engine/dictionary'
import { DRILL_MASTERY_TARGET, isDrillMastered } from '@/engine/progress'
import {
  getSpecialDrillCatalog,
  getTigerPresetPool,
  getTigerStageCatalog,
} from '@/engine/scheme'
import { useDrillProgressStore } from '@/stores/drill-progress'
import { useTigerMasteryStore } from '@/stores/tiger-mastery'

const settings = useSettingsStore()
const drillProgress = useDrillProgressStore()
const tigerMastery = useTigerMasteryStore()
const router = useRouter()

const data = shallowRef<LoadedCoreData | null>(null)
const loadError = ref<string | null>(null)

const CHAR_COUNTS = [15, 30, 50, 100] as const

const drillCatalog = computed(() => {
  if (!data.value)
    return []
  return getSpecialDrillCatalog('shape', data.value.index)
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
  settings.state.mode = 'shape'
  settings.state.shapePresetId = presetId
  router.push('/')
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

    <template v-else>
      <!-- Page header -->
      <div class="flex flex-wrap gap-2 items-center">
        <h1 class="text-2xl tracking-tight font-semibold">
          形码专项训练
        </h1>
        <Badge variant="secondary" class="text-xs">
          虎码最简码
        </Badge>
      </div>

      <!-- Section 1: Top 1500 structured cycle -->
      <section class="flex flex-col gap-4">
        <div class="p-4 border rounded-2xl bg-card flex flex-col gap-3 sm:p-5">
          <div class="flex flex-wrap gap-2 items-center justify-between">
            <h2 class="text-base tracking-tight font-semibold sm:text-lg">
              前 1500 周期训练（5×100）
            </h2>
            <span class="text-xs text-muted-foreground tabular-nums">
              达标 ≥{{ DRILL_MASTERY_TARGET.minCpm }} 字/分 · ≥{{ DRILL_MASTERY_TARGET.minAccuracy }}%
            </span>
          </div>

          <div class="pt-2 border-t border-border/60 flex flex-wrap gap-2.5 items-center justify-between">
            <div class="text-xs text-muted-foreground flex flex-wrap gap-x-3 gap-y-1.5 items-center tabular-nums">
              <span class="flex gap-1.5 items-center">
                <span class="rounded-full bg-emerald-500 size-2" />
                已会 <strong class="text-foreground">{{ tigerMastery.summary.mastered }}</strong>
              </span>
              <span class="flex gap-1.5 items-center">
                <span class="rounded-full bg-amber-500 size-2" />
                巩固 <strong class="text-foreground">{{ tigerMastery.summary.learning }}</strong>
              </span>
              <span class="flex gap-1.5 items-center">
                <span class="rounded-full bg-rose-500 size-2" />
                薄弱 <strong class="text-foreground">{{ tigerMastery.summary.weak }}</strong>
              </span>
              <span class="hidden sm:inline">·</span>
              <span>
                已练 {{ chunkProgressSummary.practiced }}/{{ chunkProgressSummary.total }} · 达标 {{ chunkProgressSummary.mastered }}/{{ chunkProgressSummary.total }}
              </span>
            </div>

            <div class="flex flex-wrap gap-2 items-center">
              <Button
                :variant="settings.state.skipMasteredChars ? 'default' : 'outline'"
                size="sm"
                class="keycap-press text-xs rounded-lg h-8"
                title="开启后训练时自动跳过已掌握的熟字"
                @click="settings.state.skipMasteredChars = !settings.state.skipMasteredChars"
              >
                {{ settings.state.skipMasteredChars ? '跳过熟字' : '包含熟字' }}
              </Button>

              <div class="flex gap-1.5 items-center" title="选 100 字可一次性无重复刷完整包">
                <span class="text-xs text-muted-foreground hidden sm:inline">每轮</span>
                <div class="p-0.5 border rounded-lg bg-muted/50 flex gap-0.5 items-center">
                  <button
                    v-for="n in CHAR_COUNTS"
                    :key="n"
                    type="button"
                    class="text-xs px-2.5 py-1 rounded-md transition-colors tabular-nums"
                    :class="settings.state.charCount === n
                      ? 'bg-background text-foreground font-medium shadow-xs'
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
                  清空
                </Button>
              </template>
            </div>
          </div>
        </div>

        <Card v-for="stage in tigerStages" :key="stage.id" class="rounded-2xl">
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
            <div class="gap-2.5 grid grid-cols-2 sm:gap-3 lg:grid-cols-5 sm:grid-cols-3">
              <div
                v-for="chunk in stage.chunks"
                :key="chunk.id"
                role="button"
                tabindex="0"
                class="group keycap-press p-3 text-left border rounded-xl bg-background flex flex-col gap-2 cursor-pointer transition-all sm:p-3.5 focus-visible:outline-none hover:border-primary/50 hover:bg-accent/40 focus-visible:ring-2 focus-visible:ring-ring"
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
        <div class="gap-4 grid lg:grid-cols-3 md:grid-cols-2">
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

    <TigerPoolMasteryDialog
      v-if="data"
      :open="poolDialogState.open"
      :title="poolDialogState.title"
      :pool="poolDialogState.pool"
      :index="data.index"
      @update:open="onPoolDialogOpenChange"
    />
  </div>
</template>
