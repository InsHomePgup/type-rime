<script setup lang="ts">
import type { PracticeMode } from '@/engine/types'
import type { FontSizeOption, HintMode } from '@/engine/typing-session'
import { Check, Monitor, Moon, Sun } from '@lucide/vue'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Separator } from '@/components/ui/separator'
import { Switch } from '@/components/ui/switch'
import { VISUAL_THEME_META, VISUAL_THEMES } from '@/composables/useTheme'
import { MODE_META, SUPPORTED_SCHEMES_NOTICE } from '@/engine/scheme'
import { PRACTICE_MODES } from '@/engine/types'
import { FONT_FAMILIES, FONT_FAMILY_META } from '@/lib/fonts'
import { SHORTCUT_LIST } from '@/lib/shortcuts'
import { playKeyClick } from '@/lib/sound'
import { useTigerMasteryStore } from '@/stores/tiger-mastery'

const settings = useSettingsStore()
const appVersion = __APP_VERSION__
const tigerMastery = useTigerMasteryStore()
const { store: colorMode, state: resolvedColorMode, visualTheme, setVisualTheme } = useTheme()

const VISUAL_THEME_ITEMS = VISUAL_THEMES.map(id => VISUAL_THEME_META[id])

const COLOR_MODE_OPTIONS = [
  { value: 'light', label: '浅色', icon: Sun },
  { value: 'dark', label: '深色', icon: Moon },
  { value: 'auto', label: '跟随系统', icon: Monitor },
] as const

const STREAK_OPTIONS: Array<{ value: 1 | 2 | 3, label: string }> = [
  { value: 1, label: '1 次即标熟' },
  { value: 2, label: '连顺 2 次（推荐）' },
  { value: 3, label: '连顺 3 次' },
]

const FAST_THRESHOLD_OPTIONS = [1000, 1500, 2000] as const

const confirmingClearMastery = ref(false)

function clearTigerMasteryConfirmed(): void {
  tigerMastery.clearAll()
  confirmingClearMastery.value = false
}

const HINT_MODES: Array<{ id: HintMode, label: string }> = [
  { id: 'full', label: '全显' },
  { id: 'structure', label: '拆解 / 首字母' },
  { id: 'hesitate', label: '卡顿浮现' },
  { id: 'blind', label: '纯盲打' },
]

const FONT_FAMILY_ITEMS = FONT_FAMILIES.map(id => FONT_FAMILY_META[id])

const FONT_SIZES: Array<{ id: FontSizeOption, label: string, previewClass: string }> = [
  { id: 'md', label: '标准 24px', previewClass: 'text-2xl' },
  { id: 'lg', label: '偏大 28px', previewClass: 'text-[28px]' },
  { id: 'xl', label: '超大 34px', previewClass: 'text-[34px]' },
]

const HESITATE_OPTIONS = [600, 1200, 2000] as const

const activePreviewClass = computed(() => {
  return FONT_SIZES.find(item => item.id === settings.state.fontSize)?.previewClass ?? 'text-[28px]'
})

function setMode(id: PracticeMode): void {
  settings.state.mode = id
}

function testSound(): void {
  playKeyClick()
}
</script>

<template>
  <div class="flex flex-col gap-6 max-w-2xl">
    <h1 class="text-2xl tracking-tight font-semibold">
      偏好设置
    </h1>

    <Card class="rounded-2xl">
      <CardHeader>
        <CardTitle>外观与排版</CardTitle>
      </CardHeader>
      <CardContent class="flex flex-col gap-5">
        <div class="flex flex-col gap-2.5">
          <Label>视觉风格</Label>
          <div class="gap-3 grid sm:grid-cols-3">
            <button
              v-for="item in VISUAL_THEME_ITEMS"
              :key="item.id"
              type="button"
              class="keycap-press p-3.5 text-left border rounded-xl bg-background flex flex-col gap-2 transition-all relative"
              :class="visualTheme === item.id
                ? 'border-primary ring-2 ring-primary/20'
                : 'border-border hover:border-primary/45'"
              @click="setVisualTheme(item.id)"
            >
              <div class="flex gap-2 items-center justify-between">
                <div class="flex gap-1 items-center">
                  <span
                    v-for="(hex, idx) in (resolvedColorMode === 'dark' ? item.swatches.dark : item.swatches.light)"
                    :key="`${item.id}-${idx}`"
                    class="border border-black/10 rounded-full size-3.5 dark:border-white/15"
                    :style="{ backgroundColor: hex }"
                  />
                </div>
                <span
                  v-if="visualTheme === item.id"
                  class="text-primary-foreground rounded-full bg-primary flex size-5 items-center justify-center"
                >
                  <Check class="size-3" />
                </span>
              </div>

              <div class="flex flex-col gap-0.5">
                <div class="text-sm font-semibold">
                  {{ item.label }}
                </div>
                <div class="text-[11px] text-muted-foreground">
                  {{ item.tagline }}
                </div>
              </div>
            </button>
          </div>
        </div>

        <Separator />

        <div class="flex flex-col gap-2">
          <Label>明暗模式</Label>
          <div class="p-1 border border-border/80 rounded-xl bg-muted/50 flex flex-wrap gap-1 w-fit items-center">
            <button
              v-for="opt in COLOR_MODE_OPTIONS"
              :key="opt.value"
              type="button"
              class="text-xs px-3 py-1.5 rounded-lg flex gap-1.5 transition-all items-center sm:text-sm"
              :class="colorMode === opt.value
                ? 'bg-background text-foreground font-medium shadow-xs'
                : 'text-muted-foreground hover:text-foreground'"
              @click="colorMode = opt.value"
            >
              <component :is="opt.icon" class="size-3.5" />
              <span>{{ opt.label }}</span>
            </button>
          </div>
        </div>

        <Separator />

        <div class="flex flex-col gap-2.5">
          <Label>字体</Label>
          <div class="flex flex-wrap gap-2">
            <Button
              v-for="item in FONT_FAMILY_ITEMS"
              :key="item.id"
              :variant="settings.state.fontFamily === item.id ? 'default' : 'outline'"
              size="sm"
              class="keycap-press"
              @click="settings.state.fontFamily = item.id"
            >
              {{ item.label }}
            </Button>
          </div>
        </div>

        <div class="flex flex-col gap-2.5">
          <Label>跟打字号</Label>
          <div class="flex flex-wrap gap-2">
            <Button
              v-for="item in FONT_SIZES"
              :key="item.id"
              :variant="settings.state.fontSize === item.id ? 'default' : 'outline'"
              size="sm"
              class="keycap-press"
              @click="settings.state.fontSize = item.id"
            >
              {{ item.label }}
            </Button>
          </div>
          <div class="typing-stage-surface px-4 py-3.5 border rounded-xl">
            <span class="tracking-[0.06em]" :class="activePreviewClass">
              慢就是稳，稳就是快。
            </span>
          </div>
        </div>
      </CardContent>
    </Card>

    <Card class="rounded-2xl">
      <CardHeader>
        <CardTitle>训练模式与跟打规则</CardTitle>
      </CardHeader>
      <CardContent class="flex flex-col gap-5">
        <div class="flex flex-col gap-2">
          <div class="flex flex-wrap gap-2 items-center justify-between">
            <Label>当前练习模式</Label>
            <span class="text-[11px] text-primary font-medium px-2.5 py-0.5 border border-primary/25 rounded-full bg-primary/[0.06]">
              {{ SUPPORTED_SCHEMES_NOTICE }}
            </span>
          </div>
          <div class="flex flex-wrap gap-2">
            <Button
              v-for="id in PRACTICE_MODES"
              :key="id"
              :variant="settings.state.mode === id ? 'default' : 'outline'"
              size="sm"
              @click="setMode(id)"
            >
              {{ MODE_META[id].label }}
            </Button>
          </div>
          <p class="text-xs text-muted-foreground">
            {{ MODE_META[settings.state.mode].description }}
          </p>
        </div>

        <Separator />

        <div class="flex gap-4 items-center justify-between">
          <Label for="skip-punct">跟打忽略标点</Label>
          <Switch id="skip-punct" v-model="settings.state.skipPunctuation" />
        </div>
      </CardContent>
    </Card>

    <Card class="rounded-2xl">
      <CardHeader>
        <CardTitle>形码（虎码）熟字判定</CardTitle>
      </CardHeader>
      <CardContent class="flex flex-col gap-5">
        <p class="text-xs text-muted-foreground">
          须一次打出最简码且无回改、无提示、耗时不超阈值才算顺手；凡出错、编码回改或多打全码均计为不熟。
        </p>
        <div class="flex gap-4 items-center justify-between">
          <Label for="skip-mastered">跳过已会熟字</Label>
          <Switch id="skip-mastered" v-model="settings.state.skipMasteredChars" />
        </div>

        <Separator />

        <div class="flex flex-col gap-2">
          <Label>自动标熟连顺次数</Label>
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

    <Card class="rounded-2xl">
      <CardHeader>
        <CardTitle>提示与专注</CardTitle>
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
          <Label for="zen-mode">专注禅模式</Label>
          <Switch id="zen-mode" v-model="settings.state.zenMode" />
        </div>

        <div class="flex gap-4 items-center justify-between">
          <Label for="key-sound">按键音效</Label>
          <div class="flex gap-2 items-center">
            <Button variant="ghost" size="sm" @click="testSound">
              试听
            </Button>
            <Switch id="key-sound" v-model="settings.state.keySound" />
          </div>
        </div>
      </CardContent>
    </Card>

    <Card class="rounded-2xl">
      <CardHeader>
        <CardTitle>全局快捷键</CardTitle>
      </CardHeader>
      <CardContent class="flex flex-col gap-2.5">
        <p class="text-xs text-muted-foreground">
          全站统一定义于单一配置源，所有练习页与弹层保持一致。
        </p>
        <div class="gap-2 grid sm:grid-cols-2">
          <div
            v-for="item in SHORTCUT_LIST"
            :key="item.id"
            class="px-3 py-2 border rounded-xl bg-muted/20 flex gap-2 items-center justify-between"
          >
            <div class="flex flex-col gap-0.5 min-w-0">
              <span class="text-xs font-medium">{{ item.action }}</span>
              <span class="text-[11px] text-muted-foreground">{{ item.scope }}</span>
            </div>
            <kbd class="keycap-chip text-[11px] font-mono font-semibold px-2 py-0.5 rounded-md shrink-0">
              {{ item.label }}
            </kbd>
          </div>
        </div>
      </CardContent>
    </Card>

    <div class="flex flex-wrap gap-3 items-center justify-between">
      <Button variant="outline" size="sm" @click="settings.reset()">
        恢复默认设置
      </Button>
      <span class="text-xs text-muted-foreground font-mono">
        TypeStudio v{{ appVersion }}
      </span>
    </div>
  </div>
</template>
