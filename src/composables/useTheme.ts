export type VisualTheme = 'ink' | 'focus' | 'keycap'

export const VISUAL_THEMES = ['ink', 'focus', 'keycap'] as const

export interface VisualThemeMeta {
  id: VisualTheme
  label: string
  tagline: string
  swatches: {
    light: [bg: string, surface: string, primary: string, accent: string]
    dark: [bg: string, surface: string, primary: string, accent: string]
  }
}

export const VISUAL_THEME_META: Record<VisualTheme, VisualThemeMeta> = {
  ink: {
    id: 'ink',
    label: '纸墨文房',
    tagline: '宣纸 · 炭墨',
    swatches: {
      light: [
        '#f6f3ec',
        '#fffdf9',
        '#2d5a7b',
        '#c44536',
      ],
      dark: [
        '#161513',
        '#1e1c19',
        '#6ea8cc',
        '#e06c5d',
      ],
    },
  },
  focus: {
    id: 'focus',
    label: '极客焦点',
    tagline: '无框 · 琥珀',
    swatches: {
      light: [
        '#f3f5f8',
        '#ffffff',
        '#0f766e',
        '#dc2626',
      ],
      dark: [
        '#111318',
        '#181b22',
        '#e2b714',
        '#ef5350',
      ],
    },
  },
  keycap: {
    id: 'keycap',
    label: '键帽触感',
    tagline: 'PBT · 微立体',
    swatches: {
      light: [
        '#e9e6df',
        '#f7f5f0',
        '#d95d2b',
        '#c83232',
      ],
      dark: [
        '#181a1f',
        '#22252c',
        '#f07b3f',
        '#ee5a5a',
      ],
    },
  },
}

function isVisualTheme(val: unknown): val is VisualTheme {
  return val === 'ink' || val === 'focus' || val === 'keycap'
}

export const useTheme = createSharedComposable(() => {
  const { store, state } = useColorMode({ storageKey: 'app-color-scheme' })
  const visualTheme = useStorage<VisualTheme>('type-rime:visual-theme:v1', 'ink')

  if (!isVisualTheme(visualTheme.value))
    visualTheme.value = 'ink'

  function setVisualTheme(next: VisualTheme): void {
    visualTheme.value = next
  }

  watchEffect(() => {
    if (typeof document === 'undefined')
      return
    const next = isVisualTheme(visualTheme.value)
      ? visualTheme.value
      : 'ink'
    document.documentElement.dataset.themeStyle = next
  })

  return {
    store,
    state,
    visualTheme,
    setVisualTheme,
  }
})
