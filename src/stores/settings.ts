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
}

export const DEFAULT_SETTINGS: UserSettings = {
  scheme: 'tiger',
  hintMode: 'hesitate',
  hesitateMs: 1200,
  fontSize: 'lg',
  skipPunctuation: true,
  keySound: false,
  zenMode: false,
  charCount: 30,
  presetId: 'freq-100',
}

export const useSettingsStore = defineStore('settings', () => {
  const state = useStorage<UserSettings>('type-rime:settings:v2', { ...DEFAULT_SETTINGS }, localStorage, {
    mergeDefaults: true,
  })

  function reset(): void {
    state.value = { ...DEFAULT_SETTINGS }
  }

  return {
    state,
    reset,
  }
})
