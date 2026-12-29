<script setup lang="ts">
import type { DictionaryIndex } from '@/engine/dictionary'
import type { TigerCharStatus } from '@/engine/tiger-mastery'
import { Check, RotateCcw, Search } from '@lucide/vue'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { useTigerMasteryStore } from '@/stores/tiger-mastery'

type FilterTab = 'all' | TigerCharStatus

const props = defineProps<{
  open: boolean
  title: string
  pool: readonly string[]
  index: DictionaryIndex
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  'changed': []
}>()

const PAGE_SIZE = 200

const tigerMastery = useTigerMasteryStore()

const activeFilter = ref<FilterTab>('all')
const searchQuery = ref('')
const visibleLimit = ref(PAGE_SIZE)

const STATUS_META: Record<TigerCharStatus, { label: string, dotClass: string, cardClass: string }> = {
  unseen: {
    label: '未练',
    dotClass: 'bg-muted-foreground/40',
    cardClass: 'border-border bg-background hover:border-primary/50',
  },
  weak: {
    label: '薄弱',
    dotClass: 'bg-rose-500',
    cardClass: 'border-rose-500/40 bg-rose-500/[0.04] hover:border-rose-500/70',
  },
  learning: {
    label: '巩固中',
    dotClass: 'bg-amber-500',
    cardClass: 'border-amber-500/40 bg-amber-500/[0.04] hover:border-amber-500/70',
  },
  mastered: {
    label: '已会',
    dotClass: 'bg-emerald-500',
    cardClass: 'border-emerald-500/45 bg-emerald-500/[0.06] hover:border-emerald-500/70',
  },
}

const uniquePool = computed(() => {
  const seen = new Set<string>()
  const result: string[] = []
  for (const ch of props.pool) {
    if (seen.has(ch))
      continue
    seen.add(ch)
    result.push(ch)
  }
  return result
})

const stats = computed(() => tigerMastery.getPoolStats(uniquePool.value))

const filterTabs = computed<Array<{ id: FilterTab, label: string, count: number }>>(() => [
  { id: 'all', label: '全部', count: stats.value.total },
  { id: 'unseen', label: '未会', count: stats.value.unseen },
  { id: 'weak', label: '薄弱', count: stats.value.weak },
  { id: 'learning', label: '巩固中', count: stats.value.learning },
  { id: 'mastered', label: '已会', count: stats.value.mastered },
])

interface PoolEntry {
  char: string
  code: string
  status: TigerCharStatus
}

const isFiltered = computed(() => activeFilter.value !== 'all' || searchQuery.value.trim().length > 0)

const filteredEntries = computed<PoolEntry[]>(() => {
  const q = searchQuery.value.trim().toLowerCase()
  const filter = activeFilter.value
  const result: PoolEntry[] = []

  for (const ch of uniquePool.value) {
    const status = tigerMastery.getStatus(ch)
    if (filter !== 'all' && status !== filter)
      continue
    const code = props.index.tigerByChar.get(ch)?.codes[0] ?? ''
    if (q && !ch.includes(q) && !code.toLowerCase().includes(q))
      continue
    result.push({ char: ch, code, status })
  }

  return result
})

const visibleEntries = computed(() => filteredEntries.value.slice(0, visibleLimit.value))
const hasMore = computed(() => filteredEntries.value.length > visibleLimit.value)
const batchTargetChars = computed(() => (isFiltered.value
  ? filteredEntries.value.map(item => item.char)
  : uniquePool.value))

watch(() => props.open, (isOpen) => {
  if (isOpen) {
    activeFilter.value = 'all'
    searchQuery.value = ''
    visibleLimit.value = PAGE_SIZE
  }
})

watch([activeFilter, searchQuery], () => {
  visibleLimit.value = PAGE_SIZE
})

function handleToggleChar(char: string): void {
  tigerMastery.toggleMastered(char)
  emit('changed')
}

function handleBatchMastered(): void {
  const targets = batchTargetChars.value
  if (targets.length === 0)
    return
  tigerMastery.batchSetManualState(targets, 'mastered')
  emit('changed')
}

function handleBatchReset(): void {
  const targets = batchTargetChars.value
  if (targets.length === 0)
    return
  tigerMastery.batchSetManualState(targets, undefined)
  emit('changed')
}

function loadMore(): void {
  visibleLimit.value += PAGE_SIZE
}

function onOpenChange(val: boolean): void {
  emit('update:open', val)
}
</script>

<template>
  <Dialog :open="open" @update:open="onOpenChange">
    <DialogContent class="p-0 rounded-2xl flex flex-col gap-0 max-h-[88dvh] overflow-hidden sm:max-w-3xl">
      <DialogHeader class="px-4 pb-3.5 pt-4 border-b sm:px-6 sm:pb-4 sm:pt-5">
        <div class="pr-8 flex flex-wrap gap-2 items-center">
          <DialogTitle class="text-lg">
            {{ title }}
          </DialogTitle>
          <Badge variant="secondary" class="text-xs font-normal tabular-nums">
            已会 {{ stats.mastered }}/{{ stats.total }} · 剩 {{ stats.remaining }}
          </Badge>
        </div>
        <DialogDescription class="text-xs">
          点击单字切换熟字状态
        </DialogDescription>
      </DialogHeader>

      <!-- Filters & Search & Batch Actions -->
      <div class="px-4 py-3 border-b bg-muted/20 flex flex-col gap-3 sm:px-6">
        <div class="flex flex-wrap gap-2 items-center justify-between">
          <div class="no-scrollbar p-0.5 border rounded-lg bg-background flex flex-nowrap gap-0.5 max-w-full items-center overflow-x-auto sm:flex-wrap">
            <button
              v-for="tab in filterTabs"
              :key="tab.id"
              type="button"
              class="text-xs px-2.5 py-1 rounded-md shrink-0 transition-colors tabular-nums"
              :class="activeFilter === tab.id
                ? 'bg-primary text-primary-foreground font-medium'
                : 'text-muted-foreground hover:text-foreground hover:bg-muted/60'"
              @click="activeFilter = tab.id"
            >
              {{ tab.label }} {{ tab.count }}
            </button>
          </div>

          <div class="w-full relative sm:w-48">
            <Search class="text-muted-foreground size-3.5 pointer-events-none left-2.5 top-1/2 absolute -translate-y-1/2" />
            <Input
              v-model="searchQuery"
              placeholder="搜汉字或最简码…"
              class="text-xs pl-8 h-8"
            />
          </div>
        </div>

        <div class="flex flex-wrap gap-2 items-center justify-between">
          <span class="text-xs text-muted-foreground tabular-nums">
            <template v-if="isFiltered">
              当前筛选 {{ filteredEntries.length }} 字（批量操作仅作用于此筛选结果）
            </template>
            <template v-else>
              本池共 {{ uniquePool.length }} 字 · 薄弱 {{ stats.weak }} · 巩固中 {{ stats.learning }} · 未练 {{ stats.unseen }}
            </template>
          </span>

          <div class="flex flex-wrap gap-2 items-center">
            <Button
              size="sm"
              variant="outline"
              class="text-xs h-7"
              :disabled="batchTargetChars.length === 0"
              @click="handleBatchMastered"
            >
              <Check class="mr-1 size-3.5" />
              {{ isFiltered ? `筛选结果标熟 (${batchTargetChars.length})` : `全部标熟 (${batchTargetChars.length})` }}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              class="text-xs text-muted-foreground h-7"
              :disabled="batchTargetChars.length === 0"
              @click="handleBatchReset"
            >
              <RotateCcw class="mr-1 size-3.5" />
              {{ isFiltered ? '重置筛选状态' : '取消本池标熟' }}
            </Button>
          </div>
        </div>
      </div>

      <!-- Character Grid -->
      <div class="px-4 py-4 flex-1 overflow-y-auto sm:px-6">
        <div
          v-if="filteredEntries.length === 0"
          class="text-sm text-muted-foreground py-12 text-center"
        >
          没有匹配的单字
        </div>

        <template v-else>
          <div class="gap-2 grid grid-cols-5 md:grid-cols-10 sm:grid-cols-8">
            <button
              v-for="entry in visibleEntries"
              :key="entry.char"
              type="button"
              class="group keycap-press px-1.5 py-2 border rounded-xl flex flex-col gap-0.5 transition-all items-center relative"
              :class="STATUS_META[entry.status].cardClass"
              :title="`${entry.char} (${entry.code || '无码'}) · ${STATUS_META[entry.status].label} · 点击切换已会/未会`"
              @click="handleToggleChar(entry.char)"
            >
              <span
                class="rounded-full size-1.5 right-1.5 top-1.5 absolute"
                :class="STATUS_META[entry.status].dotClass"
              />
              <span class="text-lg leading-tight font-medium">{{ entry.char }}</span>
              <span class="text-[11px] text-muted-foreground leading-none font-mono">
                {{ entry.code }}
              </span>
            </button>
          </div>

          <div v-if="hasMore" class="mt-4 flex justify-center">
            <Button size="sm" variant="outline" @click="loadMore">
              加载更多（已显示 {{ visibleEntries.length }} / {{ filteredEntries.length }}）
            </Button>
          </div>
        </template>
      </div>

      <!-- Legend Footer -->
      <div class="text-[11px] text-muted-foreground px-4 py-2.5 border-t bg-muted/20 flex flex-wrap gap-3 items-center justify-between sm:px-6">
        <div class="flex flex-wrap gap-3 items-center">
          <span v-for="(meta, status) in STATUS_META" :key="status" class="flex gap-1.5 items-center">
            <span class="rounded-full size-2" :class="meta.dotClass" />
            <span>{{ meta.label }}</span>
          </span>
        </div>
        <span>点击单字立即生效</span>
      </div>
    </DialogContent>
  </Dialog>
</template>
