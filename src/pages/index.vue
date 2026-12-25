<script setup lang="ts">
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

const schemes = [
  {
    id: 'quanpin',
    name: '全拼',
    badge: '8105 规范字',
    description: '基于雾凇拼音 8105 字表与字频权重，支持多音字合法读音匹配与易混音专项训练。',
  },
  {
    id: 'ziranma',
    name: '双拼 · 自然码',
    badge: 'Rime 同源',
    description: '严格还原 double_pinyin.schema.yaml 拼写代数，含零声母派生与声韵母联动键位图。',
  },
  {
    id: 'tiger',
    name: '虎码单字',
    badge: '最简码',
    description: '直接编译自 Rime 虎码码表，坚持出简不出全最简码判定，附字根拆解与重码专项。',
  },
] as const
</script>

<template>
  <div class="flex flex-col gap-8">
    <section class="flex flex-col gap-3 max-w-2xl">
      <Badge variant="secondary" class="w-fit">
        Phase 0 · 架构初始化完成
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
      <Card v-for="scheme in schemes" :key="scheme.id">
        <CardHeader>
          <div class="flex gap-2 items-center justify-between">
            <CardTitle>{{ scheme.name }}</CardTitle>
            <Badge variant="outline">
              {{ scheme.badge }}
            </Badge>
          </div>
          <CardDescription class="leading-relaxed">
            {{ scheme.description }}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <span class="text-xs text-muted-foreground">待同步 Rime 静态词库…</span>
        </CardContent>
      </Card>
    </section>
  </div>
</template>
