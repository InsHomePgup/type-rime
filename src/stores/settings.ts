import type { SchemeId } from '@/engine/types'
import type { FontSizeOption, HintMode } from '@/engine/typing-session'

export interface UserSettings {
  scheme: SchemeId
  hintMode: HintMode
  hesitateMs: number
  fontSize: FontSizeOption
  skipPunctuation: boolean
  keySound: boolean
  zenMode: boolean
  charCount: number
  presetId: string
  skipMasteredChars: boolean
  tigerStreakToMaster: 1 | 2 | 3
  tigerFastThresholdMs: number
  skipMasteredSyllables: boolean
  ziranmaStreakToMaster: 1 | 2 | 3
  ziranmaFastThresholdMs: number
  ziranmaShowPinyinInDrill: boolean
  articleSegmentMode: 'segment' | 'full'
}

export const DEFAULT_SETTINGS: UserSettings = {
  scheme: 'tiger',
  hintMode: 'hesitate',
  hesitateMs: 1200,
  fontSize: 'lg',
  skipPunctuation: true,
  keySound: false,
  zenMode: false,
  charCount: 50,
  presetId: 'tiger-front-1',
  skipMasteredChars: true,
  tigerStreakToMaster: 2,
  tigerFastThresholdMs: 1500,
  skipMasteredSyllables: true,
  ziranmaStreakToMaster: 2,
  ziranmaFastThresholdMs: 1000,
  ziranmaShowPinyinInDrill: true,
  articleSegmentMode: 'segment',
}

export const useSettingsStore = defineStore('settings', () => {
  const state = useStorage<UserSettings>('type-rime:settings:v2', { ...DEFAULT_SETTINGS }, localStorage, {
    mergeDefaults: true,
  })

  // 迁移旧版默认预设与每轮字数
  if (state.value.presetId === 'freq-100')
    state.value.presetId = 'tiger-front-1'
  else if (state.value.presetId === 'freq-500')
    state.value.presetId = 'tiger-front-500'
  if (state.value.charCount === 60)
    state.value.charCount = 50

  function reset(): void {
    state.value = { ...DEFAULT_SETTINGS }
  }

  return {
    state,
    reset,
  }
})
