import type { CharRecord, HintMode } from './typing-session.ts'

export type TigerCharStatus = 'unseen' | 'weak' | 'learning' | 'mastered'

export interface TigerCharMasteryRecord {
  attempts: number
  cleanStreak: number
  weakCount: number
  avgMs: number
  bestMs: number
  lastPracticedAt: number
  manualState?: 'mastered' | 'weak'
}

export type TigerMasteryMap = Record<string, TigerCharMasteryRecord>

export interface TigerMasteryRules {
  streakToMaster: number
  fastThresholdMs: number
  afkThresholdMs: number
}

export const DEFAULT_TIGER_MASTERY_RULES: TigerMasteryRules = {
  streakToMaster: 2,
  fastThresholdMs: 1500,
  afkThresholdMs: 10000,
}

export interface TigerPoolMasteryStats {
  total: number
  mastered: number
  learning: number
  weak: number
  unseen: number
  remaining: number
}

export interface TigerRunMasteryDelta {
  newlyMastered: string[]
  demoted: string[]
  weakInRun: string[]
  skippedAutoMasterBecauseFullHint: boolean
}

function shuffleWithRng<T>(items: readonly T[], rng: () => number): T[] {
  const arr = [...items]
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    const tmp = arr[i]!
    arr[i] = arr[j]!
    arr[j] = tmp
  }
  return arr
}

function dedupeChars(pool: readonly string[]): string[] {
  const seen = new Set<string>()
  const result: string[] = []
  for (const ch of pool) {
    if (seen.has(ch))
      continue
    seen.add(ch)
    result.push(ch)
  }
  return result
}

export function getTigerCharStatus(
  record: TigerCharMasteryRecord | undefined,
  rules: TigerMasteryRules = DEFAULT_TIGER_MASTERY_RULES,
): TigerCharStatus {
  if (!record)
    return 'unseen'
  if (record.manualState === 'mastered')
    return 'mastered'
  if (record.manualState === 'weak')
    return 'weak'
  if (record.cleanStreak >= rules.streakToMaster)
    return 'mastered'
  if (record.attempts > 0 && record.cleanStreak === 0)
    return 'weak'
  if (record.cleanStreak > 0)
    return 'learning'
  return 'unseen'
}

export function isTigerCharMastered(
  record: TigerCharMasteryRecord | undefined,
  rules: TigerMasteryRules = DEFAULT_TIGER_MASTERY_RULES,
): boolean {
  return getTigerCharStatus(record, rules) === 'mastered'
}

export function mergeTigerCharRecords(
  prevMap: TigerMasteryMap,
  records: readonly CharRecord[],
  options: {
    hintMode: HintMode
    rules?: TigerMasteryRules
    validChars?: ReadonlySet<string>
    now?: number
  },
): { nextMap: TigerMasteryMap, summary: TigerRunMasteryDelta } {
  const rules = options.rules ?? DEFAULT_TIGER_MASTERY_RULES
  const timestamp = options.now ?? Date.now()
  const isFullCodeShown = options.hintMode === 'full'

  const nextMap: TigerMasteryMap = { ...prevMap }
  const newlyMasteredSet = new Set<string>()
  const demotedSet = new Set<string>()
  const weakInRunSet = new Set<string>()
  let skippedAutoMasterBecauseFullHint = false

  const initialStatusByChar = new Map<string, TigerCharStatus>()

  for (const rec of records) {
    const ch = rec.char
    if (options.validChars && !options.validChars.has(ch))
      continue

    const prev = nextMap[ch]
    if (!initialStatusByChar.has(ch)) {
      initialStatusByChar.set(ch, getTigerCharStatus(prev, rules))
    }

    const isErrorOrHint = rec.hadError || rec.hadCorrection || rec.usedHint
    const isAfkPause = !isErrorOrHint && rec.totalMs > rules.afkThresholdMs
    const isSlow = !isErrorOrHint && !isAfkPause && rec.totalMs > rules.fastThresholdMs
    const isClean = !isErrorOrHint && !isAfkPause && !isSlow && !isFullCodeShown

    const next: TigerCharMasteryRecord = {
      attempts: (prev?.attempts ?? 0) + 1,
      cleanStreak: prev?.cleanStreak ?? 0,
      weakCount: prev?.weakCount ?? 0,
      avgMs: prev?.avgMs ?? 0,
      bestMs: prev?.bestMs ?? 0,
      lastPracticedAt: timestamp,
      ...(prev?.manualState
        ? { manualState: prev.manualState }
        : {}),
    }

    if (isErrorOrHint || isSlow) {
      next.cleanStreak = 0
      next.weakCount += 1
      weakInRunSet.add(ch)
      if ((rec.hadError || rec.hadCorrection) && prev?.manualState === 'mastered') {
        delete next.manualState
      }
    }
    else if (isClean) {
      next.cleanStreak += 1
      if (prev?.manualState === 'weak' && next.cleanStreak >= rules.streakToMaster) {
        delete next.manualState
      }
    }
    else if (isFullCodeShown && !isAfkPause) {
      skippedAutoMasterBecauseFullHint = true
    }

    if (!isAfkPause && rec.totalMs > 0) {
      const roundedMs = Math.round(rec.totalMs)
      next.avgMs = (prev?.avgMs ?? 0) > 0
        ? Math.round(prev!.avgMs * 0.7 + roundedMs * 0.3)
        : roundedMs
      next.bestMs = (prev?.bestMs ?? 0) > 0
        ? Math.min(prev!.bestMs, roundedMs)
        : roundedMs
    }

    nextMap[ch] = next
  }

  for (const [ch, before] of initialStatusByChar.entries()) {
    const after = getTigerCharStatus(nextMap[ch], rules)
    if (before !== 'mastered' && after === 'mastered') {
      newlyMasteredSet.add(ch)
    }
    else if (before === 'mastered' && after !== 'mastered') {
      demotedSet.add(ch)
    }
  }

  return {
    nextMap,
    summary: {
      newlyMastered: [...newlyMasteredSet],
      demoted: [...demotedSet],
      weakInRun: [...weakInRunSet],
      skippedAutoMasterBecauseFullHint,
    },
  }
}

export function applyManualTigerMastery(
  prevMap: TigerMasteryMap,
  chars: readonly string[],
  state: 'mastered' | 'weak' | undefined,
  now = Date.now(),
): TigerMasteryMap {
  const nextMap: TigerMasteryMap = { ...prevMap }

  for (const ch of chars) {
    const prev = nextMap[ch]
    if (state === 'mastered') {
      nextMap[ch] = {
        attempts: prev?.attempts ?? 0,
        cleanStreak: prev?.cleanStreak ?? 0,
        weakCount: prev?.weakCount ?? 0,
        avgMs: prev?.avgMs ?? 0,
        bestMs: prev?.bestMs ?? 0,
        lastPracticedAt: prev?.lastPracticedAt ?? now,
        manualState: 'mastered',
      }
    }
    else if (state === 'weak') {
      nextMap[ch] = {
        attempts: prev?.attempts ?? 0,
        cleanStreak: 0,
        weakCount: prev?.weakCount ?? 0,
        avgMs: prev?.avgMs ?? 0,
        bestMs: prev?.bestMs ?? 0,
        lastPracticedAt: prev?.lastPracticedAt ?? now,
        manualState: 'weak',
      }
    }
    else {
      if (!prev)
        continue
      if (prev.attempts === 0) {
        delete nextMap[ch]
      }
      else {
        nextMap[ch] = {
          attempts: prev.attempts,
          cleanStreak: 0,
          weakCount: prev.weakCount,
          avgMs: prev.avgMs,
          bestMs: prev.bestMs,
          lastPracticedAt: prev.lastPracticedAt,
        }
      }
    }
  }

  return nextMap
}

export function summarizePoolMastery(
  pool: readonly string[],
  masteryMap: TigerMasteryMap,
  rules: TigerMasteryRules = DEFAULT_TIGER_MASTERY_RULES,
): TigerPoolMasteryStats {
  const unique = dedupeChars(pool)
  let mastered = 0
  let learning = 0
  let weak = 0
  let unseen = 0

  for (const ch of unique) {
    const status = getTigerCharStatus(masteryMap[ch], rules)
    if (status === 'mastered')
      mastered++
    else if (status === 'learning')
      learning++
    else if (status === 'weak')
      weak++
    else
      unseen++
  }

  return {
    total: unique.length,
    mastered,
    learning,
    weak,
    unseen,
    remaining: unique.length - mastered,
  }
}

export function selectAdaptiveTigerPool(
  pool: readonly string[],
  count: number,
  masteryMap: TigerMasteryMap,
  options: {
    skipMastered: boolean
    rules?: TigerMasteryRules
    rng?: () => number
  },
): { chars: string[], stats: TigerPoolMasteryStats, allMastered: boolean } {
  const rules = options.rules ?? DEFAULT_TIGER_MASTERY_RULES
  const rng = options.rng ?? Math.random
  const unique = dedupeChars(pool)
  const stats = summarizePoolMastery(unique, masteryMap, rules)
  const safeCount = Math.max(1, count)

  if (options.skipMastered) {
    if (stats.remaining === 0) {
      return { chars: [], stats, allMastered: true }
    }

    const remaining: string[] = []
    const weakAll: string[] = []

    for (const ch of unique) {
      const status = getTigerCharStatus(masteryMap[ch], rules)
      if (status === 'mastered')
        continue
      remaining.push(ch)
      if (status === 'weak')
        weakAll.push(ch)
    }

    const frontierSize = safeCount * 2
    const frontier = remaining.slice(0, frontierSize)
    const frontierUnseen: string[] = []
    const frontierLearning: string[] = []

    for (const ch of frontier) {
      const status = getTigerCharStatus(masteryMap[ch], rules)
      if (status === 'unseen')
        frontierUnseen.push(ch)
      else if (status === 'learning')
        frontierLearning.push(ch)
    }

    const prioritized = [
      ...weakAll,
      ...frontierUnseen,
      ...frontierLearning,
    ]
    const targetLen = Math.min(safeCount, stats.remaining)
    const selected = shuffleWithRng(prioritized.slice(0, targetLen), rng)
    return { chars: selected, stats, allMastered: false }
  }

  if (unique.length === 0) {
    return { chars: [], stats, allMastered: true }
  }

  const result: string[] = []
  while (result.length < safeCount) {
    const pass = shuffleWithRng(unique, rng)
    if (result.length > 0 && pass.length > 1 && pass[0] === result[result.length - 1]) {
      const tmp = pass[0]!
      pass[0] = pass[1]!
      pass[1] = tmp
    }
    result.push(...pass)
  }

  return {
    chars: result.slice(0, safeCount),
    stats,
    allMastered: stats.remaining === 0,
  }
}
