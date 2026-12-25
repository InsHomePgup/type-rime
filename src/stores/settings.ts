import type { SchemeId } from '@/engine/types'
import type { HintMode, InputMode } from '@/engine/typing-session'

export interface UserSettings {
  scheme: SchemeId
  inputMode: InputMode
  hintMode: HintMode
  hesitateMs: number
  tigerAutoCommit4: boolean
  skipPunctuation: boolean
  showKeyboard: boolean
  keySound: boolean
  zenMode: boolean
  charCount: number
  presetId: string
}

export const DEFAULT_SETTINGS: UserSettings = {
  scheme: 'tiger',
  inputMode: 'simulator',
  hintMode: 'hesitate',
  hesitateMs: 1200,
  tigerAutoCommit4: false,
  skipPunctuation: true,
  showKeyboard: true,
  keySound: false,
  zenMode: false,
  charCount: 30,
  presetId: 'freq-100',
}

export const useSettingsStore = defineStore('settings', () => {
  const state = useStorage<UserSettings>('type-rime:settings:v1', { ...DEFAULT_SETTINGS }, localStorage, {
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
