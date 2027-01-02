<script setup lang="ts">
import { BookOpen, Grid2x2, Keyboard, KeyRound, Layers, SlidersHorizontal } from '@lucide/vue'
import { SUPPORTED_SCHEMES_NOTICE } from '@/engine/scheme'

const route = useRoute()
const appVersion = __APP_VERSION__

const links = [
  {
    to: '/',
    label: '练习台',
    mobileLabel: '练习',
    icon: Keyboard,
  },
  {
    to: '/shuangpin',
    label: '双拼',
    mobileLabel: '双拼',
    icon: KeyRound,
  },
  {
    to: '/radicals',
    label: '字根',
    mobileLabel: '字根',
    icon: Grid2x2,
  },
  {
    to: '/drills',
    label: '虎码专项',
    mobileLabel: '专项',
    icon: Layers,
  },
  {
    to: '/articles',
    label: '文章跟打',
    mobileLabel: '文章',
    icon: BookOpen,
  },
  {
    to: '/settings',
    label: '设置',
    mobileLabel: '设置',
    icon: SlidersHorizontal,
  },
] as const

const currentTitle = computed(() => {
  return links.find(item => item.to === route.path)?.label ?? '练习台'
})

function isActive(to: string): boolean {
  return route.path === to
}
</script>

<template>
  <div class="text-foreground flex flex-col min-h-dvh">
    <!-- Top Header: sleek desktop floating pill nav & compact mobile header -->
    <header class="border-b border-border/70 bg-background/80 top-0 sticky z-20 backdrop-blur-xl">
      <div class="mx-auto px-3.5 flex gap-3 h-12 max-w-5xl items-center justify-between sm:px-6 md:h-15">
        <div class="flex gap-2.5 min-w-0 items-center">
          <RouterLink to="/" class="tracking-tight font-semibold flex shrink-0 gap-2 items-center">
            <BrandLogo class="shrink-0 size-8 transition-transform duration-100 md:size-9 active:translate-y-px" />
            <span class="text-[15px] md:text-base">Type<span class="text-primary">Studio</span></span>
            <span class="text-[11px] text-muted-foreground font-mono font-normal hidden sm:inline">v{{ appVersion }}</span>
          </RouterLink>
          <span class="text-xs text-muted-foreground truncate md:hidden">· {{ currentTitle }}</span>
        </div>

        <!-- PC Floating Pill Nav -->
        <nav
          aria-label="主导航"
          class="p-1 border border-border/60 rounded-full bg-muted/65 gap-0.5 hidden items-center md:flex"
        >
          <RouterLink
            v-for="link in links"
            :key="link.to"
            :to="link.to"
            class="text-sm px-3.5 py-1.5 rounded-full flex gap-1.5 transition-all items-center"
            :class="isActive(link.to)
              ? 'bg-background text-foreground font-medium shadow-xs'
              : 'text-muted-foreground hover:text-foreground'"
          >
            <component :is="link.icon" class="size-3.5" />
            <span>{{ link.label }}</span>
          </RouterLink>
        </nav>

        <div class="flex shrink-0 gap-1.5 items-center">
          <ThemeToggle />
        </div>
      </div>
    </header>

    <!-- Main Workspace -->
    <main class="mx-auto px-3.5 pb-24 pt-4 flex-1 max-w-5xl w-full sm:px-6 md:pb-10 md:pt-7">
      <slot />
    </main>

    <!-- Desktop Footer -->
    <footer class="border-t border-border/60 hidden md:block">
      <div class="text-xs text-muted-foreground mx-auto px-6 py-4 flex flex-wrap gap-2 max-w-5xl items-center justify-between">
        <span class="font-mono">TypeStudio v{{ appVersion }}</span>
        <span>{{ SUPPORTED_SCHEMES_NOTICE }}</span>
      </div>
    </footer>

    <!-- Mobile Bottom Fixed 4-Tab Bar -->
    <nav
      aria-label="移动端主导航"
      class="safe-bottom border-t border-border/80 bg-background/92 inset-x-0 bottom-0 fixed z-30 backdrop-blur-xl md:hidden"
    >
      <div class="grid grid-cols-6 h-14">
        <RouterLink
          v-for="link in links"
          :key="link.to"
          :to="link.to"
          class="flex flex-col gap-0.5 transition-colors items-center justify-center relative"
          :class="isActive(link.to)
            ? 'text-primary font-medium'
            : 'text-muted-foreground active:text-foreground'"
        >
          <span
            v-if="isActive(link.to)"
            class="rounded-full bg-primary h-0.5 w-6 top-0 absolute"
          />
          <component :is="link.icon" class="size-[18px]" />
          <span class="text-[11px] leading-none">{{ link.mobileLabel }}</span>
        </RouterLink>
      </div>
    </nav>
  </div>
</template>
