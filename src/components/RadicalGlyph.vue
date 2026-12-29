<script setup lang="ts">
const props = defineProps<{
  glyph: string
}>()

const isYinLeftPua = computed(() => props.glyph === '\uE479')
</script>

<template>
  <svg
    v-if="isYinLeftPua"
    viewBox="0 0 100 100"
    class="align-[-0.12em] size-[1em] inline-block"
    aria-label="印左字根"
    fill="none"
    stroke="currentColor"
    stroke-width="8.5"
    stroke-linecap="round"
    stroke-linejoin="round"
  >
    <path d="M74 14 C58 23 40 29 24 31" />
    <path d="M24 31 L24 80 L76 62" />
  </svg>
  <span
    v-else
    class="leading-none inline-block"
    style="font-family: var(--app-font-sans), 'TumanPUA', sans-serif;"
  >{{ glyph }}</span>
</template>
