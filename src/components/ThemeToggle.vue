<script setup lang="ts">
import { Check, Monitor, Moon, Palette, Sun } from '@lucide/vue'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { VISUAL_THEME_META, VISUAL_THEMES } from '@/composables/useTheme'

const { store, state, visualTheme, setVisualTheme } = useTheme()

const modeOptions = [
  {
    value: 'light',
    label: '浅色',
    icon: Sun,
  },
  {
    value: 'dark',
    label: '深色',
    icon: Moon,
  },
  {
    value: 'auto',
    label: '跟随系统',
    icon: Monitor,
  },
] as const

const themeItems = VISUAL_THEMES.map(id => VISUAL_THEME_META[id])
</script>

<template>
  <DropdownMenu>
    <DropdownMenuTrigger as-child>
      <Button
        variant="ghost"
        size="icon"
        class="keycap-press rounded-full size-9"
        aria-label="外观与主题"
      >
        <Palette class="size-4" />
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" class="w-56">
      <DropdownMenuLabel class="text-[11px] text-muted-foreground font-normal">
        视觉风格
      </DropdownMenuLabel>
      <DropdownMenuItem
        v-for="item in themeItems"
        :key="item.id"
        class="gap-2.5 cursor-pointer"
        @click="setVisualTheme(item.id)"
      >
        <span class="flex shrink-0 gap-0.5 items-center">
          <span
            class="border border-black/10 rounded-full size-3 dark:border-white/15"
            :style="{ backgroundColor: state === 'dark' ? item.swatches.dark[0] : item.swatches.light[0] }"
          />
          <span
            class="border border-black/10 rounded-full size-3 dark:border-white/15"
            :style="{ backgroundColor: state === 'dark' ? item.swatches.dark[2] : item.swatches.light[2] }"
          />
        </span>
        <div class="flex flex-1 flex-col min-w-0">
          <span class="text-xs leading-tight font-medium">{{ item.label }}</span>
          <span class="text-[10px] text-muted-foreground leading-tight">{{ item.tagline }}</span>
        </div>
        <Check
          v-if="visualTheme === item.id"
          class="text-primary shrink-0 size-3.5"
        />
      </DropdownMenuItem>

      <DropdownMenuSeparator />

      <DropdownMenuLabel class="text-[11px] text-muted-foreground font-normal">
        明暗模式
      </DropdownMenuLabel>
      <DropdownMenuItem
        v-for="option in modeOptions"
        :key="option.value"
        class="gap-2 cursor-pointer"
        @click="store = option.value"
      >
        <component :is="option.icon" class="text-muted-foreground size-3.5" />
        <span class="text-xs flex-1">{{ option.label }}</span>
        <Check
          v-if="store === option.value"
          class="text-primary shrink-0 size-3.5"
        />
      </DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>
</template>
