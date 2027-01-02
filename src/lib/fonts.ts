export type FontFamilyOption = 'wenkai' | 'misans' | 'sarasa' | 'xihei' | 'round' | 'system'

export const FONT_FAMILIES = [
  'wenkai',
  'misans',
  'sarasa',
  'xihei',
  'round',
  'system',
] as const

export const FONT_FAMILY_META: Record<FontFamilyOption, { id: FontFamilyOption, label: string }> = {
  wenkai: { id: 'wenkai', label: '霞鹜文楷' },
  misans: { id: 'misans', label: 'MiSans' },
  sarasa: { id: 'sarasa', label: '更纱等宽' },
  xihei: { id: 'xihei', label: '霞鹜新晰黑' },
  round: { id: 'round', label: '寒蝉全圆体' },
  system: { id: 'system', label: '系统默认' },
}

export const FONT_FAMILY_STACKS: Record<FontFamilyOption, string> = {
  wenkai: `'LXGW WenKai Screen', 'LXGW WenKai', 'Kaiti SC', 'STKaiti', 'KaiTi', serif`,
  misans: `'MiSans VF', 'MiSans', 'MiSans Normal', 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', system-ui, -apple-system, sans-serif`,
  sarasa: `'Sarasa Mono SC', 'Sarasa Gothic SC', 'Maple Mono', 'PingFang SC', 'Microsoft YaHei', monospace`,
  xihei: `'LXGW Neo XiHei', 'LXGW Neo XiHei Screen', 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif`,
  round: `'寒蝉全圆体', 'ChillRoundF', 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif`,
  system: `system-ui, -apple-system, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif`,
}

export function applyFontFamily(font: FontFamilyOption): void {
  if (typeof document === 'undefined')
    return

  const stack = FONT_FAMILY_STACKS[font]
  const root = document.documentElement
  root.dataset.fontFamily = font
  root.style.setProperty('--app-font-sans', stack)
  root.style.setProperty('--font-sans', stack)
  root.style.setProperty('--default-font-family', stack)
}

export function isFontFamilyOption(val: unknown): val is FontFamilyOption {
  return val === 'wenkai'
    || val === 'misans'
    || val === 'sarasa'
    || val === 'xihei'
    || val === 'round'
    || val === 'system'
}

const loadedFonts = new Map<FontFamilyOption, Promise<void>>()

export function ensureFontLoaded(font: FontFamilyOption): Promise<void> {
  if (font === 'wenkai' || font === 'system')
    return Promise.resolve()

  const cached = loadedFonts.get(font)
  if (cached)
    return cached

  let task: Promise<void>
  if (font === 'misans')
    task = import('misans/lib/Normal/MiSansVF.min.css').then(() => undefined)
  else if (font === 'sarasa')
    task = import('rune-ui-font/sarasa-mono-sc.css').then(() => undefined)
  else if (font === 'xihei')
    task = import('cn-fontsource-lxgw-neo-xi-hei-regular/font.css').then(() => undefined)
  else
    task = import('@chinese-fonts/hcqyt/dist/ChillRoundFRegular/result.css').then(() => undefined)

  task = task.catch((err) => {
    loadedFonts.delete(font)
    throw err
  })

  loadedFonts.set(font, task)
  return task
}
