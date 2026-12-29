import type {
  RadicalAttemptResult,
  RadicalCodeMode,
  RadicalDrillItem,
  RadicalHintMode,
  RadicalMasteryStatus,
  RadicalPoolStats,
  RadicalRunDelta,
  RadicalScope,
  TigerRadicalMasteryMap,
  TigerRadicalMasteryRules,
} from '@/engine/tiger-radicals'
import {
  applyManualRadicalMastery,
  DEFAULT_RADICAL_MASTERY_RULES,
  getRadicalStatus,
  isRadicalMastered,
  mergeRadicalAttempts,
  summarizeRadicalPool,
} from '@/engine/tiger-radicals'

export interface TigerRadicalPrefs {
  codeMode: RadicalCodeMode
  scope: RadicalScope
  hintMode: RadicalHintMode
  skipMastered: boolean
  roundSize: number
  activeGroupId: string
  showKeyboard: boolean
}

export const DEFAULT_RADICAL_PREFS: TigerRadicalPrefs = {
  codeMode: 'full',
  scope: 'main',
  hintMode: 'examples',
  skipMastered: true,
  roundSize: 25,
  activeGroupId: 'rad-1',
  showKeyboard: true,
}

export const useTigerRadicalsStore = defineStore('tiger-radicals', () => {
  const settings = useSettingsStore()

  const prefs = useStorage<TigerRadicalPrefs>(
    'type-rime:tiger-radicals-prefs:v1',
    { ...DEFAULT_RADICAL_PREFS },
    localStorage,
    { mergeDefaults: true },
  )

  const records = useStorage<TigerRadicalMasteryMap>(
    'type-rime:tiger-radicals-mastery:v1',
    {},
    localStorage,
  )

  const rules = computed<TigerRadicalMasteryRules>(() => ({
    streakToMaster: settings.state.tigerStreakToMaster,
    fastThresholdMs: prefs.value.codeMode === 'full'
      ? Math.max(settings.state.tigerFastThresholdMs, 2000)
      : settings.state.tigerFastThresholdMs,
    afkThresholdMs: DEFAULT_RADICAL_MASTERY_RULES.afkThresholdMs,
  }))

  const summary = computed(() => {
    let mastered = 0
    let learning = 0
    let weak = 0
    for (const rec of Object.values(records.value)) {
      const status = getRadicalStatus(rec, rules.value)
      if (status === 'mastered')
        mastered++
      else if (status === 'learning')
        learning++
      else if (status === 'weak')
        weak++
    }
    return {
      mastered,
      learning,
      weak,
      tracked: mastered + learning + weak,
    }
  })

  function getStatus(id: string): RadicalMasteryStatus {
    return getRadicalStatus(records.value[id], rules.value)
  }

  function isMastered(id: string): boolean {
    return isRadicalMastered(records.value[id], rules.value)
  }

  function getPoolStats(items: readonly RadicalDrillItem[]): RadicalPoolStats {
    return summarizeRadicalPool(items, records.value, rules.value)
  }

  function recordAttempts(attempts: readonly RadicalAttemptResult[]): RadicalRunDelta {
    const { nextMap, summary: delta } = mergeRadicalAttempts(records.value, attempts, {
      rules: rules.value,
    })
    records.value = nextMap
    return delta
  }

  function setManualState(id: string, state: 'mastered' | 'weak' | undefined): void {
    records.value = applyManualRadicalMastery(records.value, [id], state)
  }

  function batchSetManualState(ids: readonly string[], state: 'mastered' | 'weak' | undefined): void {
    if (ids.length === 0)
      return
    records.value = applyManualRadicalMastery(records.value, ids, state)
  }

  function toggleMastered(id: string): void {
    setManualState(id, isMastered(id)
      ? undefined
      : 'mastered')
  }

  function clearAll(): void {
    records.value = {}
  }

  return {
    prefs,
    records,
    rules,
    summary,
    getStatus,
    isMastered,
    getPoolStats,
    recordAttempts,
    setManualState,
    batchSetManualState,
    toggleMastered,
    clearAll,
  }
})
