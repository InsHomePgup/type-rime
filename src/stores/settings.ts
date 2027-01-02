import type { PracticeMode } from '@/engine/types'
import type { FontSizeOption, HintMode } from '@/engine/typing-session'
import type { FontFamilyOption } from '@/lib/fonts'
import { DEFAULT_ARTICLE_PRESET_ID } from '@/engine/articles'
import { isFontFamilyOption } from '@/lib/fonts'

export interface UserSettings {
  mode: PracticeMode
  hintMode: HintMode
  hesitateMs: number
  fontFamily: FontFamilyOption
  fontSize: FontSizeOption
  skipPunctuation: boolean
  keySound: boolean
  zenMode: boolean
  charCount: number
  pinyinPresetId: string
  ziranmaPresetId: string
  shapePresetId: string
  skipMasteredChars: boolean
  tigerStreakToMaster: 1 | 2 | 3
  tigerFastThresholdMs: number
  articleSegmentMode: 'segment' | 'full'
}

export const DEFAULT_SETTINGS: UserSettings = {
  mode: 'shape',
  hintMode: 'hesitate',
  hesitateMs: 1200,
  fontFamily: 'wenkai',
  fontSize: 'lg',
  skipPunctuation: false,
  keySound: false,
  zenMode: false,
  charCount: 50,
  pinyinPresetId: DEFAULT_ARTICLE_PRESET_ID,
  ziranmaPresetId: DEFAULT_ARTICLE_PRESET_ID,
  shapePresetId: 'tiger-front-1',
  skipMasteredChars: true,
  tigerStreakToMaster: 2,
  tigerFastThresholdMs: 1500,
  articleSegmentMode: 'segment',
}

export const useSettingsStore = defineStore('settings', () => {
  const state = useStorage<UserSettings>('type-rime:settings:v2', { ...DEFAULT_SETTINGS }, localStorage, {
    mergeDefaults: true,
  })

  // 迁移旧版 scheme / presetId 字段
  const raw = state.value as unknown as Record<string, unknown>
  if ('scheme' in raw) {
    if (raw.scheme === 'tiger')
      state.value.mode = 'shape'
    else if (raw.scheme === 'ziranma')
      state.value.mode = 'ziranma'
    else
      state.value.mode = 'pinyin'
    delete raw.scheme
  }
  if (state.value.mode !== 'pinyin' && state.value.mode !== 'ziranma' && state.value.mode !== 'shape') {
    state.value.mode = 'shape'
  }
  if ('presetId' in raw && typeof raw.presetId === 'string') {
    let legacyPreset = raw.presetId
    if (legacyPreset === 'freq-100')
      legacyPreset = 'tiger-front-1'
    else if (legacyPreset === 'freq-500')
      legacyPreset = 'tiger-front-500'

    if (legacyPreset.startsWith('article:')) {
      state.value.pinyinPresetId = legacyPreset
      state.value.ziranmaPresetId = legacyPreset
      if (state.value.mode === 'shape')
        state.value.shapePresetId = legacyPreset
    }
    else {
      state.value.shapePresetId = legacyPreset
    }
    delete raw.presetId
  }

  delete raw.skipMasteredSyllables
  delete raw.ziranmaStreakToMaster
  delete raw.ziranmaFastThresholdMs

  if (state.value.charCount === 60)
    state.value.charCount = 50
  if (state.value.shapePresetId === 'freq-3000')
    state.value.shapePresetId = 'freq-3500'
  if (state.value.shapePresetId === 'freq-all')
    state.value.shapePresetId = 'freq-6500'
  if (!isFontFamilyOption(state.value.fontFamily))
    state.value.fontFamily = 'wenkai'

  const DEFAULT_ARTICLE_MIGRATION_KEY = 'type-rime:migration:default-loushi'
  if (!localStorage.getItem(DEFAULT_ARTICLE_MIGRATION_KEY)) {
    if (state.value.pinyinPresetId === 'article:freq-01')
      state.value.pinyinPresetId = DEFAULT_ARTICLE_PRESET_ID
    if (state.value.ziranmaPresetId === 'article:freq-01')
      state.value.ziranmaPresetId = DEFAULT_ARTICLE_PRESET_ID
    localStorage.setItem(DEFAULT_ARTICLE_MIGRATION_KEY, '1')
  }

  const activePresetId = computed<string>({
    get: () => {
      if (state.value.mode === 'shape')
        return state.value.shapePresetId
      if (state.value.mode === 'ziranma')
        return state.value.ziranmaPresetId
      return state.value.pinyinPresetId
    },
    set: (val) => {
      if (state.value.mode === 'shape')
        state.value.shapePresetId = val
      else if (state.value.mode === 'ziranma')
        state.value.ziranmaPresetId = val
      else
        state.value.pinyinPresetId = val
    },
  })

  function reset(): void {
    state.value = { ...DEFAULT_SETTINGS }
  }

  return {
    state,
    activePresetId,
    reset,
  }
})
