<script setup lang="ts">
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Separator } from '@/components/ui/separator'
import { Switch } from '@/components/ui/switch'

const keySound = ref(false)
</script>

<template>
  <div class="flex flex-col gap-6 max-w-xl">
    <div class="flex flex-col gap-1.5">
      <h1 class="text-2xl tracking-tight font-semibold">
        偏好设置
      </h1>
      <p class="text-sm text-muted-foreground">
        后续阶段将在此接入输入手感、提示延迟阈值、音效及本地数据导入导出。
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
      <CardContent class="flex gap-4 items-center justify-between">
        <div class="flex flex-col gap-1">
          <Label for="key-sound">按键音效（预留）</Label>
          <p class="text-sm text-muted-foreground">
            Phase 2 接入 Web Audio 合成轻快机械音，零外部音频资源。
          </p>
        </div>
        <Switch id="key-sound" v-model="keySound" />
      </CardContent>
    </Card>

    <Separator />
  </div>
</template>
