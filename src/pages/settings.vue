<script setup lang="ts">
import type { SchemeId } from '@/engine/types'
import type { HintMode, InputMode } from '@/engine/typing-session'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Separator } from '@/components/ui/separator'
import { Switch } from '@/components/ui/switch'
import { SCHEME_META } from '@/engine/scheme'
import { SCHEME_IDS } from '@/engine/types'
import { playKeyClick } from '@/lib/sound'

const settings = useSettingsStore()

const HINT_MODES: Array<{ id: HintMode, label: string }> = [
  { id: 'full', label: '全显' },
  { id: 'structure', label: '拆解·注音' },
  { id: 'hesitate', label: '卡顿浮现' },
  { id: 'blind', label: '纯盲打' },
]

const INPUT_MODES: Array<{ id: InputMode, label: string }> = [
  { id: 'simulator', label: '内置模拟引擎' },
  { id: 'ime', label: '系统 Rime 真打' },
]

const HESITATE_OPTIONS = [600, 1200, 2000] as const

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
        所有设置自动保存在本地浏览器（localStorage），即改即生效。
      </p>
    </div>

    <Card>
      <CardHeader>
        <CardTitle>外观主题</CardTitle>
        <CardDescription>支持浅色、深色与跟随系统。</CardDescription>
      </CardHeader>
      <CardContent>
        <ThemeToggle />
      </CardContent>
    </Card>

    <Card>
      <CardHeader>
        <CardTitle>输入方案与引擎</CardTitle>
        <CardDescription>默认练字方案与击键判定方式。</CardDescription>
      </CardHeader>
      <CardContent class="flex flex-col gap-5">
        <div class="flex flex-col gap-2">
          <Label>默认方案</Label>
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

        <div class="flex flex-col gap-2">
          <Label>输入引擎</Label>
          <div class="flex flex-wrap gap-2">
            <Button
              v-for="mode in INPUT_MODES"
              :key="mode.id"
              :variant="settings.state.inputMode === mode.id ? 'default' : 'outline'"
              size="sm"
              @click="settings.state.inputMode = mode.id"
            >
              {{ mode.label }}
            </Button>
          </div>
        </div>

        <Separator />

        <div class="flex gap-4 items-center justify-between">
          <div class="flex flex-col gap-1">
            <Label for="tiger-auto4">虎码四码自动上屏训练</Label>
            <p class="text-xs text-muted-foreground">
              关闭时还原你 Rime 里的无顶屏手感（按空格上屏）；开启后打满 4 码自动提交首选。
            </p>
          </div>
          <Switch id="tiger-auto4" v-model="settings.state.tigerAutoCommit4" />
        </div>

        <div class="flex gap-4 items-center justify-between">
          <div class="flex flex-col gap-1">
            <Label for="skip-punct">文章跟打跳过标点</Label>
            <p class="text-xs text-muted-foreground">
              开启后在文章跟打时自动跳过逗号、句号等标点，专注练习汉字编码。
            </p>
          </div>
          <Switch id="skip-punct" v-model="settings.state.skipPunctuation" />
        </div>
      </CardContent>
    </Card>

    <Card>
      <CardHeader>
        <CardTitle>提示与专注体验</CardTitle>
        <CardDescription>控制拆解编码浮现时机与界面干扰度。</CardDescription>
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
            <Label for="show-kb">显示虚拟键盘</Label>
            <p class="text-xs text-muted-foreground">
              在模拟引擎模式下高亮下一键位，并显示自然码韵母或虎码字根。
            </p>
          </div>
          <Switch id="show-kb" v-model="settings.state.showKeyboard" />
        </div>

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
              零外部音频资源，实时合成轻快机械敲击声。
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
