import type {
  TigerCharMasteryRecord,
  TigerCharStatus,
  TigerMasteryMap,
  TigerMasteryRules,
  TigerPoolMasteryStats,
  TigerRunMasteryDelta,
} from '@/engine/tiger-mastery'
import type { CharRecord, HintMode } from '@/engine/typing-session'
import {
  applyManualTigerMastery,
  DEFAULT_TIGER_MASTERY_RULES,
  getTigerCharStatus,
  isTigerCharMastered,
  mergeTigerCharRecords,
  summarizePoolMastery,
} from '@/engine/tiger-mastery'

export const useTigerMasteryStore = defineStore('tiger-mastery', () => {
  const settings = useSettingsStore()

  const records = useStorage<TigerMasteryMap>(
    'type-rime:tiger-mastery:v1',
    {},
    localStorage,
  )

  const rules = computed<TigerMasteryRules>(() => ({
    streakToMaster: settings.state.tigerStreakToMaster,
    fastThresholdMs: settings.state.tigerFastThresholdMs,
    afkThresholdMs: DEFAULT_TIGER_MASTERY_RULES.afkThresholdMs,
  }))

  const summary = computed(() => {
    let mastered = 0
    let learning = 0
    let weak = 0
    for (const rec of Object.values(records.value)) {
      const status = getTigerCharStatus(rec, rules.value)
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

  function getRecord(char: string): TigerCharMasteryRecord | undefined {
    return records.value[char]
  }

  function getStatus(char: string): TigerCharStatus {
    return getTigerCharStatus(records.value[char], rules.value)
  }

  function isMastered(char: string): boolean {
    return isTigerCharMastered(records.value[char], rules.value)
  }

  function getPoolStats(pool: readonly string[]): TigerPoolMasteryStats {
    return summarizePoolMastery(pool, records.value, rules.value)
  }

  function recordSession(
    charRecords: readonly CharRecord[],
    hintMode: HintMode,
    validChars?: ReadonlySet<string>,
  ): TigerRunMasteryDelta {
    const { nextMap, summary: delta } = mergeTigerCharRecords(records.value, charRecords, {
      hintMode,
      rules: rules.value,
      validChars,
    })
    records.value = nextMap
    return delta
  }

  function setManualState(char: string, state: 'mastered' | 'weak' | undefined): void {
    records.value = applyManualTigerMastery(records.value, [char], state)
  }

  function batchSetManualState(chars: readonly string[], state: 'mastered' | 'weak' | undefined): void {
    if (chars.length === 0)
      return
    records.value = applyManualTigerMastery(records.value, chars, state)
  }

  function toggleMastered(char: string): void {
    const currentlyMastered = isMastered(char)
    setManualState(char, currentlyMastered
      ? undefined
      : 'mastered')
  }

  function clearAll(): void {
    records.value = {}
  }

  return {
    records,
    rules,
    summary,
    getRecord,
    getStatus,
    isMastered,
    getPoolStats,
    recordSession,
    setManualState,
    batchSetManualState,
    toggleMastered,
    clearAll,
  }
})
