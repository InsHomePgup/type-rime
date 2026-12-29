export type FontFamilyOption = 'misans' | 'wenkai' | 'serif' | 'system'

export const FONT_FAMILIES = ['misans', 'wenkai', 'serif', 'system'] as const

export const FONT_FAMILY_META: Record<FontFamilyOption, { id: FontFamilyOption, label: string }> = {
  misans: { id: 'misans', label: 'MiSans' },
  wenkai: { id: 'wenkai', label: '霞鹜文楷' },
  serif: { id: 'serif', label: '思源宋体' },
  system: { id: 'system', label: '系统默认' },
}

export function isFontFamilyOption(val: unknown): val is FontFamilyOption {
  return val === 'misans' || val === 'wenkai' || val === 'serif' || val === 'system'
}

const loadedFonts = new Map<FontFamilyOption, Promise<void>>()

export function ensureFontLoaded(font: FontFamilyOption): Promise<void> {
  if (font === 'misans' || font === 'system')
    return Promise.resolve()

  const cached = loadedFonts.get(font)
  if (cached)
    return cached

  let task: Promise<void>
  if (font === 'wenkai') {
    task = import('lxgw-wenkai-screen-webfont/lxgwwenkaigbscreen.css').then(() => undefined)
  }
  else {
    task = Promise.all([
      import('@fontsource/noto-serif-sc/400.css'),
      import('@fontsource/noto-serif-sc/600.css'),
    ]).then(() => undefined)
  }

  task = task.catch((err) => {
    loadedFonts.delete(font)
    throw err
  })

  loadedFonts.set(font, task)
  return task
}
