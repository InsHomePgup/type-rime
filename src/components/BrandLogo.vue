<script setup lang="ts">
const uid = useId()
const caseId = computed(() => `${uid}-kb-case`)
const rimId = computed(() => `${uid}-kb-rim`)
const escId = computed(() => `${uid}-kb-esc`)
const enterId = computed(() => `${uid}-kb-enter`)
const spaceId = computed(() => `${uid}-kb-space`)
const whiteId = computed(() => `${uid}-kb-white`)
const modId = computed(() => `${uid}-kb-mod`)
</script>

<template>
  <svg
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
  >
    <defs>
      <linearGradient :id="caseId" x1="32" y1="9" x2="32" y2="52" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#2e364a" />
        <stop offset="100%" stop-color="#1b2130" />
      </linearGradient>
      <linearGradient :id="rimId" x1="32" y1="9" x2="32" y2="52" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#ffffff" stop-opacity="0.28" />
        <stop offset="100%" stop-color="#ffffff" stop-opacity="0.05" />
      </linearGradient>
      <linearGradient :id="escId" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#ff734a" />
        <stop offset="100%" stop-color="#f04424" />
      </linearGradient>
      <linearGradient :id="enterId" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#47c0ff" />
        <stop offset="100%" stop-color="#1677ff" />
      </linearGradient>
      <linearGradient :id="spaceId" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#fcd34d" />
        <stop offset="100%" stop-color="#f59e0b" />
      </linearGradient>
      <linearGradient :id="whiteId" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#ffffff" />
        <stop offset="100%" stop-color="#eef2f7" />
      </linearGradient>
      <linearGradient :id="modId" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#e2e8f0" />
        <stop offset="100%" stop-color="#cbd5e1" />
      </linearGradient>
    </defs>

    <!-- Anodized Dark-Slate Aluminum Chassis -->
    <rect x="3" y="13" width="58" height="43" rx="12" fill="#0e121b" />
    <rect x="3" y="9" width="58" height="43" rx="12" :fill="`url(#${caseId})`" />
    <rect
      x="3.75"
      y="9.75"
      width="56.5"
      height="41.5"
      rx="11.25"
      :stroke="`url(#${rimId})`"
      stroke-width="1.2"
    />
    <rect x="7.5" y="13.5" width="49" height="33" rx="7.5" fill="#111520" />

    <!-- Row 1: Esc + 3 PBT keys -->
    <rect x="9.5" y="15.5" width="9.75" height="8" rx="2.3" fill="#c93118" />
    <rect x="9.5" y="15.5" width="9.75" height="6.6" rx="2.1" :fill="`url(#${escId})`" />

    <rect x="21.25" y="15.5" width="9.75" height="8" rx="2.3" fill="#cbd5e1" />
    <rect x="21.25" y="15.5" width="9.75" height="6.6" rx="2.1" :fill="`url(#${whiteId})`" />

    <rect x="33" y="15.5" width="9.75" height="8" rx="2.3" fill="#cbd5e1" />
    <rect x="33" y="15.5" width="9.75" height="6.6" rx="2.1" :fill="`url(#${whiteId})`" />

    <rect x="44.75" y="15.5" width="9.75" height="8" rx="2.3" fill="#cbd5e1" />
    <rect x="44.75" y="15.5" width="9.75" height="6.6" rx="2.1" :fill="`url(#${whiteId})`" />

    <!-- Row 2: 3 keys (F/J homing bars) + Enter -->
    <rect x="9.5" y="25.5" width="8.4" height="8" rx="2.3" fill="#cbd5e1" />
    <rect x="9.5" y="25.5" width="8.4" height="6.6" rx="2.1" :fill="`url(#${whiteId})`" />

    <rect x="19.9" y="25.5" width="8.4" height="8" rx="2.3" fill="#cbd5e1" />
    <rect x="19.9" y="25.5" width="8.4" height="6.6" rx="2.1" :fill="`url(#${whiteId})`" />
    <rect x="22.3" y="30.2" width="3.6" height="1.3" rx="0.65" fill="#ff5a36" />

    <rect x="30.3" y="25.5" width="8.4" height="8" rx="2.3" fill="#cbd5e1" />
    <rect x="30.3" y="25.5" width="8.4" height="6.6" rx="2.1" :fill="`url(#${whiteId})`" />
    <rect x="32.7" y="30.2" width="3.6" height="1.3" rx="0.65" fill="#2589ff" />

    <rect x="40.7" y="25.5" width="13.8" height="8" rx="2.3" fill="#0d5bd4" />
    <rect x="40.7" y="25.5" width="13.8" height="6.6" rx="2.1" :fill="`url(#${enterId})`" />

    <!-- Row 3: Mod + Spacebar + Mod -->
    <rect x="9.5" y="35.5" width="9.5" height="8" rx="2.3" fill="#94a3b8" />
    <rect x="9.5" y="35.5" width="9.5" height="6.6" rx="2.1" :fill="`url(#${modId})`" />

    <rect x="21" y="35.5" width="22" height="8" rx="2.3" fill="#d97706" />
    <rect x="21" y="35.5" width="22" height="6.6" rx="2.1" :fill="`url(#${spaceId})`" />

    <rect x="45" y="35.5" width="9.5" height="8" rx="2.3" fill="#94a3b8" />
    <rect x="45" y="35.5" width="9.5" height="6.6" rx="2.1" :fill="`url(#${modId})`" />
  </svg>
</template>
