<script setup lang="ts">
import type { DictMeta } from '@/engine/types'
import { CheckCircle2, Circle, Database, Keyboard, Sparkles } from '@lucide/vue'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

const meta = ref<DictMeta | null>(null)
const loadError = ref<string | null>(null)

onMounted(async () => {
  try {
    const res = await fetch('/data/meta.json')
    if (!res.ok)
      throw new Error(`HTTP ${res.status}`)
    meta.value = await res.json() as DictMeta
  }
  catch (err) {
    loadError.value = err instanceof Error
      ? err.message
      : '无法加载词库元数据'
  }
})

const schemes = computed(() => [
  {
    id: 'quanpin',
    name: '全拼',
    badge: '8105 规范字',
    description: '基于雾凇拼音 8105 字表与真实字频，支持多音字合法读音匹配与易混音专项训练。',
    stat: meta.value
      ? `${meta.value.counts.pinyinChars.toLocaleString()} 个规范单字 · v${meta.value.versions.pinyin}`
      : '加载中…',
  },
  {
    id: 'ziranma',
    name: '双拼 · 自然码',
    badge: 'Rime 同源',
    description: '严格还原 double_pinyin.schema.yaml 拼写代数，含零声母派生与声韵母联动键位图。',
    stat: meta.value
      ? `复用 ${meta.value.counts.pinyinChars.toLocaleString()} 字库 · 零冗余运行时派生`
      : '加载中…',
  },
  {
    id: 'tiger',
    name: '虎码单字',
    badge: '最简码',
    description: '直接编译自 Rime 虎码码表，坚持出简不出全最简码判定，附字根拆解、容错码与重码专项。',
    stat: meta.value
      ? `常用 ${meta.value.counts.tigerCoreChars.toLocaleString()} 字 · 全量 ${meta.value.counts.tigerFullChars.toLocaleString()} 字 · ${meta.value.counts.tigerCollisionGroups} 组重码`
      : '加载中…',
  },
])

const phases = [
  {
    title: 'Phase 0 · 脚手架与基础设施',
    desc: '升级 vue3-shadcn-stater、建仓、文档与 CF Pages 配置',
    done: true,
  },
  {
    title: 'Phase 1 · Rime 静态词库与算法层',
    desc: '全拼/自然码/虎码最简码编译管线、自然码代数与单元测试',
    done: true,
  },
  {
    title: 'Phase 2 · 统一打字引擎与现代打字台',
    desc: '模拟输入/系统真打双模式、平滑光标、四档提示与联动键盘',
    done: false,
  },
  {
    title: 'Phase 3 · 阶梯关卡与专项训练',
    desc: '一/二/三简、字根闪卡、双拼韵母、易混音、重码与文章跟打',
    done: false,
  },
  {
    title: 'Phase 4 · IndexedDB、FSRS 与复盘',
    desc: '错慢字间隔重复、键位热力图、薄弱字根/音节反推与备份',
    done: false,
  },
  {
    title: 'Phase 5 · 全局查码、字体与打磨',
    desc: 'Ctrl+K 三方案查码、TumanPUA 字根字体与 PWA 离线支持',
    done: false,
  },
] as const
</script>

<template>
  <div class="flex flex-col gap-10">
    <section class="flex flex-col gap-4 max-w-2xl">
      <Badge variant="secondary" class="gap-1.5 w-fit items-center">
        <Sparkles class="size-3.5" />
        Phase 1 · 静态词库管线就绪
      </Badge>
      <h1 class="text-3xl tracking-tight font-bold sm:text-4xl">
        TypeRime 现代中文打字练字台
      </h1>
      <p class="text-base text-muted-foreground leading-relaxed">
        纯前端静态码表驱动，零后端、零延迟、永久免费部署于 Cloudflare Pages。同时支持
        全拼、自然码双拼与虎码单字（最简码）。
      </p>
    </section>

    <section class="gap-4 grid md:grid-cols-3">
      <Card v-for="scheme in schemes" :key="scheme.id" class="flex flex-col justify-between">
        <CardHeader>
          <div class="flex gap-2 items-center justify-between">
            <CardTitle class="flex gap-2 items-center">
              <Keyboard class="text-primary size-4" />
              {{ scheme.name }}
            </CardTitle>
            <Badge variant="outline">
              {{ scheme.badge }}
            </Badge>
          </div>
          <CardDescription class="leading-relaxed">
            {{ scheme.description }}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <p class="text-xs text-muted-foreground font-mono">
            {{ loadError ? `加载失败：${loadError}` : scheme.stat }}
          </p>
        </CardContent>
      </Card>
    </section>

    <section v-if="meta" class="gap-4 grid md:grid-cols-4 sm:grid-cols-2">
      <Card>
        <CardContent class="pt-5">
          <div class="text-xs text-muted-foreground flex gap-1.5 items-center">
            <Database class="size-3.5" />
            虎码常用字 (core2022)
          </div>
          <div class="text-2xl font-semibold mt-1 tabular-nums">
            {{ meta.counts.tigerCoreChars.toLocaleString() }}
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardContent class="pt-5">
          <div class="text-xs text-muted-foreground">
            虎码容错多码字
          </div>
          <div class="text-2xl font-semibold mt-1 tabular-nums">
            {{ meta.counts.tigerMultiCodeChars.toLocaleString() }}
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardContent class="pt-5">
          <div class="text-xs text-muted-foreground">
            虎码 `;` 快符标点
          </div>
          <div class="text-2xl font-semibold mt-1 tabular-nums">
            {{ meta.counts.tigerFastSymbols }}
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardContent class="pt-5">
          <div class="text-xs text-muted-foreground">
            内置跟打文章
          </div>
          <div class="text-2xl font-semibold mt-1 tabular-nums">
            {{ meta.counts.articles }}
          </div>
        </CardContent>
      </Card>
    </section>

    <section class="flex flex-col gap-4">
      <div class="flex flex-wrap gap-2 items-center justify-between">
        <h2 class="text-lg tracking-tight font-semibold">
          开发阶段进度
        </h2>
        <span v-if="meta" class="text-xs text-muted-foreground font-mono">
          词库来源：{{ meta.rimeSource }} · 同步于 {{ new Date(meta.generatedAt).toLocaleString('zh-CN') }}
        </span>
      </div>

      <div class="gap-3 grid md:grid-cols-2">
        <Card v-for="phase in phases" :key="phase.title">
          <CardContent class="flex gap-3 items-start">
            <CheckCircle2 v-if="phase.done" class="text-primary mt-0.5 shrink-0 size-4" />
            <Circle v-else class="text-muted-foreground/60 mt-0.5 shrink-0 size-4" />
            <div class="flex flex-col gap-0.5">
              <div class="text-sm font-medium">
                {{ phase.title }}
              </div>
              <p class="text-xs text-muted-foreground leading-relaxed">
                {{ phase.desc }}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    </section>
  </div>
</template>
