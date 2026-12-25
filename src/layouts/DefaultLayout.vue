<script setup lang="ts">
import { Keyboard } from '@lucide/vue'

const links = [
  {
    to: '/',
    label: '练习台',
  },
  {
    to: '/drills',
    label: '专项训练',
  },
  {
    to: '/articles',
    label: '文章跟打',
  },
  {
    to: '/roadmap',
    label: '词库与路线图',
  },
  {
    to: '/settings',
    label: '设置',
  },
] as const
</script>

<template>
  <div class="text-foreground bg-background flex flex-col min-h-screen">
    <header class="border-b bg-background/80 top-0 sticky z-20 backdrop-blur">
      <div class="mx-auto px-4 flex gap-4 h-14 max-w-6xl items-center justify-between">
        <div class="flex gap-6 items-center">
          <RouterLink to="/" class="tracking-tight font-semibold flex gap-2 items-center">
            <span class="text-primary-foreground rounded-lg bg-primary flex size-7 items-center justify-center">
              <Keyboard class="size-4" />
            </span>
            <span class="text-base">TypeRime</span>
          </RouterLink>

          <nav class="flex gap-1 items-center">
            <RouterLink
              v-for="link in links"
              :key="link.to"
              :to="link.to"
              class="text-sm text-muted-foreground px-3 py-1.5 rounded-md transition-colors hover:text-accent-foreground hover:bg-accent"
              exact-active-class="bg-accent text-accent-foreground font-medium"
            >
              {{ link.label }}
            </RouterLink>
          </nav>
        </div>

        <div class="flex gap-2 items-center">
          <ThemeToggle />
        </div>
      </div>
    </header>

    <main class="mx-auto px-4 py-8 flex-1 max-w-6xl w-full">
      <slot />
    </main>

    <footer class="border-t">
      <div class="text-xs text-muted-foreground mx-auto px-4 py-4 flex flex-wrap gap-2 max-w-6xl items-center justify-between">
        <span>TypeRime · MiSans · 使用系统输入法直接跟打</span>
        <span>全拼 · 双拼自然码 · 虎码单字（最简码）参考提示</span>
      </div>
    </footer>
  </div>
</template>
