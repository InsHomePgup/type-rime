<script setup lang="ts">
import type { SchemeId } from '@/engine/types'
import type { FontSizeOption, HintMode } from '@/engine/typing-session'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Separator } from '@/components/ui/separator'
import { Switch } from '@/components/ui/switch'
import { SCHEME_META } from '@/engine/scheme'
import { SCHEME_IDS } from '@/engine/types'
import { playKeyClick } from '@/lib/sound'
import { useTigerMasteryStore } from '@/stores/tiger-mastery'
import { useZiranmaMasteryStore } from '@/stores/ziranma-mastery'

const settings = useSettingsStore()
const tigerMastery = useTigerMasteryStore()
const ziranmaMastery = useZiranmaMasteryStore()

const STREAK_OPTIONS: Array<{ value: 1 | 2 | 3, label: string }> = [
  { value: 1, label: '1 次即标熟' },
  { value: 2, label: '连顺 2 次（推荐）' },
  { value: 3, label: '连顺 3 次' },
]

const FAST_THRESHOLD_OPTIONS = [1000, 1500, 2000] as const
const ZIRANMA_FAST_OPTIONS = [700, 1000, 1500] as const

const confirmingClearMastery = ref(false)
const confirmingClearZiranma = ref(false)

function clearTigerMasteryConfirmed(): void {
  tigerMastery.clearAll()
  confirmingClearMastery.value = false
}

function clearZiranmaMasteryConfirmed(): void {
  ziranmaMastery.clearAll()
  confirmingClearZiranma.value = false
}

const HINT_MODES: Array<{ id: HintMode, label: string }> = [
  { id: 'full', label: '全显' },
  { id: 'structure', label: '拆解·注音' },
  { id: 'hesitate', label: '卡顿浮现' },
  { id: 'blind', label: '纯盲打' },
]

const FONT_SIZES: Array<{ id: FontSizeOption, label: string, previewClass: string }> = [
  { id: 'md', label: '标准 24px', previewClass: 'text-2xl' },
  { id: 'lg', label: '偏大 28px', previewClass: 'text-[28px]' },
  { id: 'xl', label: '超大 34px', previewClass: 'text-[34px]' },
]

const HESITATE_OPTIONS = [600, 1200, 2000] as const

const activePreviewClass = computed(() => {
  return FONT_SIZES.find(item => item.id === settings.state.fontSize)?.previewClass ?? 'text-[28px]'
})

function setScheme(id: SchemeId): void {
  settings.state.scheme = id
}

function testSound(): void {
  playKeyClick()
}
</script>

<template>
  <div class="flex flex-col gap-6 max-w-2xl">
    <div class="flex flex-col gap-1.5">
      <h1 class="text-2xl tracking-tight font-semibold">
        偏好设置
      </h1>
      <p class="text-sm text-muted-foreground">
        TypeRime 直接使用你的系统输入法进行跟打；所有偏好设置自动保存在本地浏览器。
      </p>
    </div>

    <Card>
      <CardHeader>
        <CardTitle>外观与排版（MiSans）</CardTitle>
        <CardDescription>全局采用小米 MiSans 字体，支持浅色 / 深色 / 跟随系统。</CardDescription>
      </CardHeader>
      <CardContent class="flex flex-col gap-5">
        <div class="flex flex-col gap-2">
          <Label>主题</Label>
          <ThemeToggle />
        </div>

        <Separator />

        <div class="flex flex-col gap-2.5">
          <Label>跟打字号</Label>
          <div class="flex flex-wrap gap-2">
            <Button
              v-for="item in FONT_SIZES"
              :key="item.id"
              :variant="settings.state.fontSize === item.id ? 'default' : 'outline'"
              size="sm"
              @click="settings.state.fontSize = item.id"
            >
              {{ item.label }}
            </Button>
          </div>
          <div class="px-4 py-3 border rounded-xl bg-muted/30">
            <span class="tracking-[0.06em]" :class="activePreviewClass">
              慢就是稳，稳就是快。
            </span>
          </div>
        </div>
      </CardContent>
    </Card>

    <Card>
      <CardHeader>
        <CardTitle>输入方案与跟打规则</CardTitle>
        <CardDescription>选择方案用于驱动编码提示与专项字库，实际输入由你的系统输入法完成。</CardDescription>
      </CardHeader>
      <CardContent class="flex flex-col gap-5">
        <div class="flex flex-col gap-2">
          <Label>当前参考方案</Label>
          <div class="flex flex-wrap gap-2">
            <Button
              v-for="id in SCHEME_IDS"
              :key="id"
              :variant="settings.state.scheme === id ? 'default' : 'outline'"
              size="sm"
              @click="setScheme(id)"
            >
              {{ SCHEME_META[id].label }}
            </Button>
          </div>
        </div>

        <Separator />

        <div class="flex gap-4 items-center justify-between">
          <div class="flex flex-col gap-1">
            <Label for="skip-punct">跟打忽略标点</Label>
            <p class="text-xs text-muted-foreground">
              开启后自动跳过文章中的中英文标点，且不小心多打了标点也不会错位。
            </p>
          </div>
          <Switch id="skip-punct" v-model="settings.state.skipPunctuation" />
        </div>
      </CardContent>
    </Card>

    <Card>
      <CardHeader>
        <CardTitle>虎码熟字过滤与判定</CardTitle>
        <CardDescription>跨轮次、跨专项共享逐字掌握状态，避免反复练习已经会的字。</CardDescription>
      </CardHeader>
      <CardContent class="flex flex-col gap-5">
        <div class="flex gap-4 items-center justify-between">
          <div class="flex flex-col gap-1">
            <Label for="skip-mastered">跳过已会熟字</Label>
            <p class="text-xs text-muted-foreground">
              开启后优先抽取薄弱字、未练字与巩固中单字，自动跳过已掌握字。
            </p>
          </div>
          <Switch id="skip-mastered" v-model="settings.state.skipMasteredChars" />
        </div>

        <Separator />

        <div class="flex flex-col gap-2">
          <Label>自动标熟连顺次数</Label>
          <p class="text-xs text-muted-foreground">
            无错、未看提示且在顺手阈值内连续打对指定次数后，自动标记为已会（全显提示模式不计入）。
          </p>
          <div class="flex flex-wrap gap-2">
            <Button
              v-for="item in STREAK_OPTIONS"
              :key="item.value"
              :variant="settings.state.tigerStreakToMaster === item.value ? 'default' : 'outline'"
              size="sm"
              @click="settings.state.tigerStreakToMaster = item.value"
            >
              {{ item.label }}
            </Button>
          </div>
        </div>

        <div class="flex flex-col gap-2">
          <Label>顺手耗时阈值</Label>
          <p class="text-xs text-muted-foreground">
            单字耗时超过此阈值记为慢字/薄弱字（超过 10s 视为中断离开，不影响连顺计数）。
          </p>
          <div class="flex flex-wrap gap-2">
            <Button
              v-for="ms in FAST_THRESHOLD_OPTIONS"
              :key="ms"
              :variant="settings.state.tigerFastThresholdMs === ms ? 'default' : 'outline'"
              size="sm"
              @click="settings.state.tigerFastThresholdMs = ms"
            >
              {{ (ms / 1000).toFixed(1) }}s
            </Button>
          </div>
        </div>

        <Separator />

        <div class="flex flex-wrap gap-3 items-center justify-between">
          <div class="text-xs text-muted-foreground flex flex-wrap gap-3 items-center tabular-nums">
            <span>已会 <strong class="text-emerald-600 dark:text-emerald-400">{{ tigerMastery.summary.mastered }}</strong></span>
            <span>巩固中 <strong class="text-amber-600 dark:text-amber-400">{{ tigerMastery.summary.learning }}</strong></span>
            <span>薄弱 <strong class="text-rose-600 dark:text-rose-400">{{ tigerMastery.summary.weak }}</strong></span>
          </div>

          <div v-if="tigerMastery.summary.tracked > 0" class="flex gap-2 items-center">
            <template v-if="confirmingClearMastery">
              <Button
                variant="destructive"
                size="sm"
                class="text-xs h-8"
                @click="clearTigerMasteryConfirmed"
              >
                确认清空
              </Button>
              <Button
                variant="ghost"
                size="sm"
                class="text-xs text-muted-foreground h-8"
                @click="confirmingClearMastery = false"
              >
                取消
              </Button>
            </template>
            <Button
              v-else
              variant="outline"
              size="sm"
              class="text-xs text-destructive h-8"
              @click="confirmingClearMastery = true"
            >
              清空虎码熟字记录
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>

    <Card>
      <CardHeader>
        <CardTitle>自然码双拼 · 音节熟度判定</CardTitle>
        <CardDescription>直测过筛与文章跟打（仅单音字）共享同一份音节熟度表，自动反推到 26 键位图。</CardDescription>
      </CardHeader>
      <CardContent class="flex flex-col gap-5">
        <div class="flex gap-4 items-center justify-between">
          <div class="flex flex-col gap-1">
            <Label for="skip-mastered-syllables">跳过已会音节</Label>
            <p class="text-xs text-muted-foreground">
              开启后在音节直测中自动跳过已标熟音节，优先练习薄弱、未练与巩固中音节。
            </p>
          </div>
          <Switch id="skip-mastered-syllables" v-model="settings.state.skipMasteredSyllables" />
        </div>

        <Separator />

        <div class="flex flex-col gap-2">
          <Label>自动标熟连顺次数</Label>
          <div class="flex flex-wrap gap-2">
            <Button
              v-for="item in STREAK_OPTIONS"
              :key="`zrm-${item.value}`"
              :variant="settings.state.ziranmaStreakToMaster === item.value ? 'default' : 'outline'"
              size="sm"
              @click="settings.state.ziranmaStreakToMaster = item.value"
            >
              {{ item.label }}
            </Button>
          </div>
        </div>

        <div class="flex flex-col gap-2">
          <Label>直测顺手耗时阈值</Label>
          <p class="text-xs text-muted-foreground">
            2 键直测反应时间超过此阈值记为偏慢/薄弱音节。
          </p>
          <div class="flex flex-wrap gap-2">
            <Button
              v-for="ms in ZIRANMA_FAST_OPTIONS"
              :key="`zrm-ms-${ms}`"
              :variant="settings.state.ziranmaFastThresholdMs === ms ? 'default' : 'outline'"
              size="sm"
              @click="settings.state.ziranmaFastThresholdMs = ms"
            >
              {{ (ms / 1000).toFixed(1) }}s
            </Button>
          </div>
        </div>

        <Separator />

        <div class="flex flex-wrap gap-3 items-center justify-between">
          <div class="text-xs text-muted-foreground flex flex-wrap gap-3 items-center tabular-nums">
            <span>已会 <strong class="text-emerald-600 dark:text-emerald-400">{{ ziranmaMastery.summary.mastered }}</strong></span>
            <span>巩固中 <strong class="text-amber-600 dark:text-amber-400">{{ ziranmaMastery.summary.learning }}</strong></span>
            <span>薄弱 <strong class="text-rose-600 dark:text-rose-400">{{ ziranmaMastery.summary.weak }}</strong></span>
          </div>

          <div v-if="ziranmaMastery.summary.tracked > 0" class="flex gap-2 items-center">
            <template v-if="confirmingClearZiranma">
              <Button
                variant="destructive"
                size="sm"
                class="text-xs h-8"
                @click="clearZiranmaMasteryConfirmed"
              >
                确认清空
              </Button>
              <Button
                variant="ghost"
                size="sm"
                class="text-xs text-muted-foreground h-8"
                @click="confirmingClearZiranma = false"
              >
                取消
              </Button>
            </template>
            <Button
              v-else
              variant="outline"
              size="sm"
              class="text-xs text-destructive h-8"
              @click="confirmingClearZiranma = true"
            >
              清空自然码音节记录
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>

    <Card>
      <CardHeader>
        <CardTitle>提示与专注体验</CardTitle>
        <CardDescription>控制编码/拆解提示浮现时机与界面干扰度。</CardDescription>
      </CardHeader>
      <CardContent class="flex flex-col gap-5">
        <div class="flex flex-col gap-2">
          <Label>默认提示档位</Label>
          <div class="flex flex-wrap gap-2">
            <Button
              v-for="mode in HINT_MODES"
              :key="mode.id"
              :variant="settings.state.hintMode === mode.id ? 'default' : 'outline'"
              size="sm"
              @click="settings.state.hintMode = mode.id"
            >
              {{ mode.label }}
            </Button>
          </div>
        </div>

        <div class="flex flex-col gap-2">
          <Label>卡顿自动浮现阈值</Label>
          <div class="flex flex-wrap gap-2">
            <Button
              v-for="ms in HESITATE_OPTIONS"
              :key="ms"
              :variant="settings.state.hesitateMs === ms ? 'default' : 'outline'"
              size="sm"
              @click="settings.state.hesitateMs = ms"
            >
              {{ (ms / 1000).toFixed(1) }}s
            </Button>
          </div>
        </div>

        <Separator />

        <div class="flex gap-4 items-center justify-between">
          <div class="flex flex-col gap-1">
            <Label for="zen-mode">专注禅模式</Label>
            <p class="text-xs text-muted-foreground">
              开始打字后自动淡化顶部控制栏，减少视觉干扰。
            </p>
          </div>
          <Switch id="zen-mode" v-model="settings.state.zenMode" />
        </div>

        <div class="flex gap-4 items-center justify-between">
          <div class="flex flex-col gap-1">
            <Label for="key-sound">按键音效（Web Audio 合成）</Label>
            <p class="text-xs text-muted-foreground">
              零外部音频资源，实时合成轻快敲击与错字提示音。
            </p>
          </div>
          <div class="flex gap-2 items-center">
            <Button variant="ghost" size="sm" @click="testSound">
              试听
            </Button>
            <Switch id="key-sound" v-model="settings.state.keySound" />
          </div>
        </div>
      </CardContent>
    </Card>

    <div>
      <Button variant="outline" size="sm" @click="settings.reset()">
        恢复默认设置
      </Button>
    </div>
  </div>
</template>
