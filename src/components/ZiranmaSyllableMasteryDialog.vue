<script setup lang="ts">
import type { ZiranmaSyllableInfo, ZiranmaSyllableStatus } from '@/engine/ziranma-mastery'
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
import { useZiranmaMasteryStore } from '@/stores/ziranma-mastery'

type FilterTab = 'all' | ZiranmaSyllableStatus

const props = defineProps<{
  open: boolean
  title: string
  items: readonly ZiranmaSyllableInfo[]
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  'changed': []
}>()

const ziranmaMastery = useZiranmaMasteryStore()

const activeFilter = ref<FilterTab>('all')
const searchQuery = ref('')

const STATUS_META: Record<ZiranmaSyllableStatus, { label: string, dotClass: string, cardClass: string }> = {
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

const uniqueItems = computed(() => {
  const seen = new Set<string>()
  const result: ZiranmaSyllableInfo[] = []
  for (const item of props.items) {
    if (seen.has(item.syllable))
      continue
    seen.add(item.syllable)
    result.push(item)
  }
  return result
})

const stats = computed(() => ziranmaMastery.getPoolStats(uniqueItems.value.map(item => item.syllable)))

const filterTabs = computed<Array<{ id: FilterTab, label: string, count: number }>>(() => [
  { id: 'all', label: '全部', count: stats.value.total },
  { id: 'unseen', label: '未会', count: stats.value.unseen },
  { id: 'weak', label: '薄弱', count: stats.value.weak },
  { id: 'learning', label: '巩固中', count: stats.value.learning },
  { id: 'mastered', label: '已会', count: stats.value.mastered },
])

const isFiltered = computed(() => activeFilter.value !== 'all' || searchQuery.value.trim().length > 0)

const filteredEntries = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  const filter = activeFilter.value
  const result: Array<ZiranmaSyllableInfo & { status: ZiranmaSyllableStatus }> = []

  for (const item of uniqueItems.value) {
    const status = ziranmaMastery.getStatus(item.syllable)
    if (filter !== 'all' && status !== filter)
      continue
    if (
      q
      && !item.syllable.includes(q)
      && !item.primaryCode.includes(q)
      && !item.sampleChar.includes(q)
    ) {
      continue
    }
    result.push({ ...item, status })
  }

  return result
})

const batchTargetSyllables = computed(() => (
  isFiltered.value
    ? filteredEntries.value.map(item => item.syllable)
    : uniqueItems.value.map(item => item.syllable)
))

watch(() => props.open, (isOpen) => {
  if (isOpen) {
    activeFilter.value = 'all'
    searchQuery.value = ''
  }
})

function handleToggleSyllable(syllable: string): void {
  ziranmaMastery.toggleMastered(syllable)
  emit('changed')
}

function handleBatchMastered(): void {
  const targets = batchTargetSyllables.value
  if (targets.length === 0)
    return
  ziranmaMastery.batchSetManualState(targets, 'mastered')
  emit('changed')
}

function handleBatchReset(): void {
  const targets = batchTargetSyllables.value
  if (targets.length === 0)
    return
  ziranmaMastery.batchSetManualState(targets, undefined)
  emit('changed')
}

function onOpenChange(val: boolean): void {
  emit('update:open', val)
}
</script>

<template>
  <Dialog :open="open" @update:open="onOpenChange">
    <DialogContent class="p-0 flex flex-col gap-0 max-h-[85vh] overflow-hidden sm:max-w-4xl">
      <DialogHeader class="px-6 pb-4 pt-5 border-b">
        <div class="pr-8 flex flex-wrap gap-2 items-center">
          <DialogTitle class="text-lg">
            {{ title }}
          </DialogTitle>
          <Badge variant="secondary" class="text-xs font-normal tabular-nums">
            已会 {{ stats.mastered }}/{{ stats.total }} · 剩 {{ stats.remaining }}
          </Badge>
        </div>
        <DialogDescription class="text-xs">
          点击任意音节可一键切换「已会 / 未会」。开启「跳过已会音节」后，已会音节不会在直测过筛中重复出现。
        </DialogDescription>
      </DialogHeader>

      <!-- Filters & Search & Batch Actions -->
      <div class="px-6 py-3 border-b bg-muted/20 flex flex-col gap-3">
        <div class="flex flex-wrap gap-2 items-center justify-between">
          <div class="p-0.5 border rounded-lg bg-background flex flex-wrap gap-0.5 items-center">
            <button
              v-for="tab in filterTabs"
              :key="tab.id"
              type="button"
              class="text-xs px-2.5 py-1 rounded-md transition-colors tabular-nums"
              :class="activeFilter === tab.id
                ? 'bg-primary text-primary-foreground font-medium'
                : 'text-muted-foreground hover:text-foreground hover:bg-muted/60'"
              @click="activeFilter = tab.id"
            >
              {{ tab.label }} {{ tab.count }}
            </button>
          </div>

          <div class="w-full relative sm:w-52">
            <Search class="text-muted-foreground size-3.5 pointer-events-none left-2.5 top-1/2 absolute -translate-y-1/2" />
            <Input
              v-model="searchQuery"
              placeholder="搜拼音、双拼码或代表字…"
              class="text-xs pl-8 h-8"
            />
          </div>
        </div>

        <div class="flex flex-wrap gap-2 items-center justify-between">
          <span class="text-xs text-muted-foreground tabular-nums">
            <template v-if="isFiltered">
              当前筛选 {{ filteredEntries.length }} 音节（批量操作仅作用于此筛选结果）
            </template>
            <template v-else>
              本池共 {{ uniqueItems.length }} 音节 · 薄弱 {{ stats.weak }} · 巩固中 {{ stats.learning }} · 未练 {{ stats.unseen }}
            </template>
          </span>

          <div class="flex flex-wrap gap-2 items-center">
            <Button
              size="sm"
              variant="outline"
              class="text-xs h-7"
              :disabled="batchTargetSyllables.length === 0"
              @click="handleBatchMastered"
            >
              <Check class="mr-1 size-3.5" />
              {{ isFiltered ? `筛选结果标熟 (${batchTargetSyllables.length})` : `全部标熟 (${batchTargetSyllables.length})` }}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              class="text-xs text-muted-foreground h-7"
              :disabled="batchTargetSyllables.length === 0"
              @click="handleBatchReset"
            >
              <RotateCcw class="mr-1 size-3.5" />
              {{ isFiltered ? '重置筛选状态' : '取消本池标熟' }}
            </Button>
          </div>
        </div>
      </div>

      <!-- Syllable Grid -->
      <div class="px-6 py-4 flex-1 overflow-y-auto">
        <div
          v-if="filteredEntries.length === 0"
          class="text-sm text-muted-foreground py-12 text-center"
        >
          没有匹配的音节
        </div>

        <div v-else class="gap-2 grid grid-cols-3 lg:grid-cols-6 md:grid-cols-5 sm:grid-cols-4">
          <button
            v-for="entry in filteredEntries"
            :key="entry.syllable"
            type="button"
            class="px-2 py-2 text-left border rounded-lg flex flex-col gap-0.5 transition-all relative"
            :class="STATUS_META[entry.status].cardClass"
            :title="`${entry.sampleChar} · ${entry.syllable} → ${entry.acceptedCodes.join('/')} · ${STATUS_META[entry.status].label} · 点击切换已会/未会`"
            @click="handleToggleSyllable(entry.syllable)"
          >
            <span
              class="rounded-full size-1.5 right-2 top-2 absolute"
              :class="STATUS_META[entry.status].dotClass"
            />
            <div class="flex gap-1.5 items-baseline">
              <span class="text-base leading-tight font-medium">{{ entry.sampleChar }}</span>
              <span class="text-xs text-foreground/80 font-mono">{{ entry.syllable }}</span>
            </div>
            <div class="text-[11px] text-primary leading-none font-mono font-semibold">
              {{ entry.acceptedCodes.join(' / ') }}
            </div>
          </button>
        </div>
      </div>

      <!-- Legend Footer -->
      <div class="text-[11px] text-muted-foreground px-6 py-2.5 border-t bg-muted/20 flex flex-wrap gap-4 items-center justify-between">
        <div class="flex flex-wrap gap-3 items-center">
          <span v-for="(meta, status) in STATUS_META" :key="status" class="flex gap-1.5 items-center">
            <span class="rounded-full size-2" :class="meta.dotClass" />
            <span>{{ meta.label }}</span>
          </span>
        </div>
        <span>点击音节立即生效</span>
      </div>
    </DialogContent>
  </Dialog>
</template>
