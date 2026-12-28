import type { DictionaryIndex } from '@/engine/dictionary'
import type { CharRecord, HintMode } from '@/engine/typing-session'
import type {
  ZiranmaDirectAttempt,
  ZiranmaMasteryMap,
  ZiranmaMasteryRules,
  ZiranmaPoolStats,
  ZiranmaRunMasteryDelta,
  ZiranmaSyllableRecord,
  ZiranmaSyllableStatus,
} from '@/engine/ziranma-mastery'
import {
  applyManualZiranmaMastery,
  DEFAULT_ZIRANMA_MASTERY_RULES,
  getZiranmaSyllableStatus,
  isZiranmaSyllableMastered,
  mergeZiranmaArticleRecords,
  mergeZiranmaDirectRecords,
  summarizeZiranmaPool,
} from '@/engine/ziranma-mastery'

export const useZiranmaMasteryStore = defineStore('ziranma-mastery', () => {
  const settings = useSettingsStore()

  const records = useStorage<ZiranmaMasteryMap>(
    'type-rime:ziranma-mastery:v1',
    {},
    localStorage,
  )

  const rules = computed<ZiranmaMasteryRules>(() => ({
    streakToMaster: settings.state.ziranmaStreakToMaster,
    directFastMs: settings.state.ziranmaFastThresholdMs,
    articleFastMs: DEFAULT_ZIRANMA_MASTERY_RULES.articleFastMs,
    afkThresholdMs: DEFAULT_ZIRANMA_MASTERY_RULES.afkThresholdMs,
  }))

  const summary = computed(() => {
    let mastered = 0
    let learning = 0
    let weak = 0
    for (const rec of Object.values(records.value)) {
      const status = getZiranmaSyllableStatus(rec, rules.value)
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

  function getRecord(syllable: string): ZiranmaSyllableRecord | undefined {
    return records.value[syllable]
  }

  function getStatus(syllable: string): ZiranmaSyllableStatus {
    return getZiranmaSyllableStatus(records.value[syllable], rules.value)
  }

  function isMastered(syllable: string): boolean {
    return isZiranmaSyllableMastered(records.value[syllable], rules.value)
  }

  function getPoolStats(syllables: readonly string[]): ZiranmaPoolStats {
    return summarizeZiranmaPool(syllables, records.value, rules.value)
  }

  function recordDirectSession(
    attempts: readonly ZiranmaDirectAttempt[],
    alwaysShowHint: boolean,
  ): ZiranmaRunMasteryDelta {
    const { nextMap, summary: delta } = mergeZiranmaDirectRecords(records.value, attempts, {
      alwaysShowHint,
      rules: rules.value,
    })
    records.value = nextMap
    return delta
  }

  function recordArticleSession(
    charRecords: readonly CharRecord[],
    index: DictionaryIndex,
    hintMode: HintMode,
  ): ZiranmaRunMasteryDelta {
    const { nextMap, summary: delta } = mergeZiranmaArticleRecords(records.value, charRecords, index, {
      hintMode,
      rules: rules.value,
    })
    records.value = nextMap
    return delta
  }

  function setManualState(syllable: string, state: 'mastered' | 'weak' | undefined): void {
    records.value = applyManualZiranmaMastery(records.value, [syllable], state)
  }

  function batchSetManualState(syllables: readonly string[], state: 'mastered' | 'weak' | undefined): void {
    if (syllables.length === 0)
      return
    records.value = applyManualZiranmaMastery(records.value, syllables, state)
  }

  function toggleMastered(syllable: string): void {
    setManualState(syllable, isMastered(syllable)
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
    recordDirectSession,
    recordArticleSession,
    setManualState,
    batchSetManualState,
    toggleMastered,
    clearAll,
  }
})
