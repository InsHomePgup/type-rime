import type { DictionaryIndex } from './dictionary.ts'
import type { CharRecord, HintMode } from './typing-session.ts'
import { pinyinToZiranma, ZIRANMA_KEYMAP } from './ziranma.ts'

export type ZiranmaSyllableStatus = 'unseen' | 'weak' | 'learning' | 'mastered'

export interface ZiranmaSyllableInfo {
  syllable: string
  primaryCode: string
  acceptedCodes: string[]
  initialKey: string
  finalKey: string
  sampleChar: string
  weight: number
  isZeroInitial: boolean
  isTransformed: boolean
}

export interface ZiranmaSyllableRecord {
  attempts: number
  cleanStreak: number
  weakCount: number
  initialErrorCount: number
  finalErrorCount: number
  avgMs: number
  bestMs: number
  lastPracticedAt: number
  manualState?: 'mastered' | 'weak'
}

export type ZiranmaMasteryMap = Record<string, ZiranmaSyllableRecord>

export interface ZiranmaMasteryRules {
  streakToMaster: number
  directFastMs: number
  articleFastMs: number
  afkThresholdMs: number
}

export const DEFAULT_ZIRANMA_MASTERY_RULES: ZiranmaMasteryRules = {
  streakToMaster: 2,
  directFastMs: 1000,
  articleFastMs: 1200,
  afkThresholdMs: 10000,
}

export interface ZiranmaPoolStats {
  total: number
  mastered: number
  learning: number
  weak: number
  unseen: number
  remaining: number
}

export interface ZiranmaDirectAttempt {
  syllable: string
  reactionMs: number
  wrongCount: number
  initialWrongCount: number
  finalWrongCount: number
  usedHint: boolean
}

export interface ZiranmaRunMasteryDelta {
  newlyMastered: string[]
  demoted: string[]
  weakSyllables: string[]
  weakFinalKeys: string[]
  skippedAutoMasterBecauseFullHint: boolean
}

export interface ZiranmaKeyMasteryStats {
  key: string
  total: number
  mastered: number
  learning: number
  weak: number
  unseen: number
  masteryRatio: number
  status: ZiranmaSyllableStatus
}

export interface ZiranmaArticleScore {
  totalSyllables: number
  unmasteredCount: number
  weakCount: number
  masteredCount: number
}

const MULTI_INITIAL_KEYS = new Set(['u', 'i', 'v'])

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

function dedupeSyllables(items: readonly ZiranmaSyllableInfo[]): ZiranmaSyllableInfo[] {
  const seen = new Set<string>()
  const result: ZiranmaSyllableInfo[] = []
  for (const item of items) {
    if (seen.has(item.syllable))
      continue
    seen.add(item.syllable)
    result.push(item)
  }
  return result
}

export function buildZiranmaSyllableCatalog(index: DictionaryIndex): ZiranmaSyllableInfo[] {
  const buckets = new Map<string, {
    weight: number
    bestUnambigChar: string
    bestUnambigWeight: number
    bestAnyChar: string
    bestAnyWeight: number
  }>()

  for (const [char, pinyins, weight] of index.pinyinEntries) {
    const primary = pinyins[0]?.trim().toLowerCase()
    if (!primary)
      continue

    let bucket = buckets.get(primary)
    if (!bucket) {
      bucket = {
        weight: 0,
        bestUnambigChar: '',
        bestUnambigWeight: -1,
        bestAnyChar: char,
        bestAnyWeight: weight,
      }
      buckets.set(primary, bucket)
    }

    bucket.weight += weight
    if (weight > bucket.bestAnyWeight) {
      bucket.bestAnyChar = char
      bucket.bestAnyWeight = weight
    }
    if (pinyins.length === 1 && weight > bucket.bestUnambigWeight) {
      bucket.bestUnambigChar = char
      bucket.bestUnambigWeight = weight
    }
  }

  const catalog: ZiranmaSyllableInfo[] = []
  for (const [syllable, bucket] of buckets.entries()) {
    const zrm = pinyinToZiranma(syllable)
    const sampleChar = bucket.bestUnambigChar || bucket.bestAnyChar
    catalog.push({
      syllable,
      primaryCode: zrm.primary,
      acceptedCodes: [...zrm.accepted],
      initialKey: zrm.initialKey,
      finalKey: zrm.finalKey,
      sampleChar,
      weight: bucket.weight,
      isZeroInitial: /^[aoe]/.test(syllable),
      isTransformed: zrm.primary !== syllable,
    })
  }

  catalog.sort((a, b) => b.weight - a.weight || a.syllable.localeCompare(b.syllable))
  return catalog
}

export function getZiranmaSyllableStatus(
  record: ZiranmaSyllableRecord | undefined,
  rules: ZiranmaMasteryRules = DEFAULT_ZIRANMA_MASTERY_RULES,
): ZiranmaSyllableStatus {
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

export function isZiranmaSyllableMastered(
  record: ZiranmaSyllableRecord | undefined,
  rules: ZiranmaMasteryRules = DEFAULT_ZIRANMA_MASTERY_RULES,
): boolean {
  return getZiranmaSyllableStatus(record, rules) === 'mastered'
}

export function getSyllablesForZiranmaKey(
  key: string,
  catalog: readonly ZiranmaSyllableInfo[],
): ZiranmaSyllableInfo[] {
  const normalized = key.trim().toLowerCase()
  if (MULTI_INITIAL_KEYS.has(normalized)) {
    return catalog.filter(item => item.initialKey === normalized || item.finalKey === normalized)
  }
  return catalog.filter(item => item.finalKey === normalized)
}

export function getZiranmaPresetSyllables(
  presetId: string,
  catalog: readonly ZiranmaSyllableInfo[],
  masteryMap?: ZiranmaMasteryMap,
  rules: ZiranmaMasteryRules = DEFAULT_ZIRANMA_MASTERY_RULES,
): { title: string, items: ZiranmaSyllableInfo[] } | null {
  if (presetId === 'zrm-weak') {
    if (!masteryMap) {
      return {
        title: '累计薄弱音节',
        items: [],
      }
    }
    const items = catalog
      .filter(item => getZiranmaSyllableStatus(masteryMap[item.syllable], rules) === 'weak')
      .sort((a, b) => {
        const ra = masteryMap[a.syllable]
        const rb = masteryMap[b.syllable]
        return (rb?.weakCount ?? 0) - (ra?.weakCount ?? 0)
          || (rb?.avgMs ?? 0) - (ra?.avgMs ?? 0)
          || b.weight - a.weight
      })
    return {
      title: '累计薄弱音节',
      items,
    }
  }

  if (presetId === 'zrm-transformed-top150') {
    return {
      title: '高频变换音节（前 150）',
      items: catalog.filter(item => item.isTransformed).slice(0, 150),
    }
  }

  if (presetId === 'zrm-transformed-all') {
    return {
      title: '全部双拼变换音节',
      items: catalog.filter(item => item.isTransformed),
    }
  }

  if (presetId === 'zrm-zero-initial') {
    return {
      title: '零声母 12 音节',
      items: catalog.filter(item => item.isZeroInitial),
    }
  }

  if (presetId === 'zrm-all') {
    return {
      title: `全量 ${catalog.length} 有效音节`,
      items: [...catalog],
    }
  }

  if (presetId.startsWith('zrm-key:')) {
    const key = presetId.slice('zrm-key:'.length).toLowerCase()
    const keyInfo = ZIRANMA_KEYMAP.find(item => item.key === key)
    if (!keyInfo)
      return null
    const desc = [
      ...(keyInfo.initial && keyInfo.initial.length > 1
        ? [`声母 ${keyInfo.initial}`]
        : []),
      ...keyInfo.finals,
    ].join(' / ')
    return {
      title: `键位 ${key.toUpperCase()}（${desc}）`,
      items: getSyllablesForZiranmaKey(key, catalog),
    }
  }

  return null
}

function createEmptyRecord(now: number): ZiranmaSyllableRecord {
  return {
    attempts: 0,
    cleanStreak: 0,
    weakCount: 0,
    initialErrorCount: 0,
    finalErrorCount: 0,
    avgMs: 0,
    bestMs: 0,
    lastPracticedAt: now,
  }
}

export function applyManualZiranmaMastery(
  prevMap: ZiranmaMasteryMap,
  syllables: readonly string[],
  state: 'mastered' | 'weak' | undefined,
  now = Date.now(),
): ZiranmaMasteryMap {
  const nextMap: ZiranmaMasteryMap = { ...prevMap }

  for (const syl of syllables) {
    const prev = nextMap[syl]
    if (state === 'mastered') {
      nextMap[syl] = {
        ...(prev ?? createEmptyRecord(now)),
        manualState: 'mastered',
      }
    }
    else if (state === 'weak') {
      nextMap[syl] = {
        ...(prev ?? createEmptyRecord(now)),
        cleanStreak: 0,
        manualState: 'weak',
      }
    }
    else {
      if (!prev)
        continue
      if (prev.attempts === 0) {
        delete nextMap[syl]
      }
      else {
        nextMap[syl] = {
          attempts: prev.attempts,
          cleanStreak: 0,
          weakCount: prev.weakCount,
          initialErrorCount: prev.initialErrorCount,
          finalErrorCount: prev.finalErrorCount,
          avgMs: prev.avgMs,
          bestMs: prev.bestMs,
          lastPracticedAt: prev.lastPracticedAt,
        }
      }
    }
  }

  return nextMap
}

export function summarizeZiranmaPool(
  syllables: readonly string[],
  masteryMap: ZiranmaMasteryMap,
  rules: ZiranmaMasteryRules = DEFAULT_ZIRANMA_MASTERY_RULES,
): ZiranmaPoolStats {
  const unique = [
    ...new Set(syllables),
  ]
  let mastered = 0
  let learning = 0
  let weak = 0
  let unseen = 0

  for (const syl of unique) {
    const status = getZiranmaSyllableStatus(masteryMap[syl], rules)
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

export function mergeZiranmaDirectRecords(
  prevMap: ZiranmaMasteryMap,
  attempts: readonly ZiranmaDirectAttempt[],
  options: {
    alwaysShowHint: boolean
    rules?: ZiranmaMasteryRules
    now?: number
  },
): { nextMap: ZiranmaMasteryMap, summary: ZiranmaRunMasteryDelta } {
  const rules = options.rules ?? DEFAULT_ZIRANMA_MASTERY_RULES
  const timestamp = options.now ?? Date.now()
  const nextMap: ZiranmaMasteryMap = { ...prevMap }

  const initialStatusBySyl = new Map<string, ZiranmaSyllableStatus>()
  const weakSet = new Set<string>()
  const weakFinalCounts = new Map<string, number>()
  let skippedAutoMasterBecauseFullHint = false

  for (const attempt of attempts) {
    const syl = attempt.syllable.trim().toLowerCase()
    if (!syl)
      continue

    const prev = nextMap[syl]
    if (!initialStatusBySyl.has(syl)) {
      initialStatusBySyl.set(syl, getZiranmaSyllableStatus(prev, rules))
    }

    const isErrorOrHint = attempt.wrongCount > 0 || attempt.usedHint
    const isAfk = !isErrorOrHint && attempt.reactionMs > rules.afkThresholdMs
    const isSlow = !isErrorOrHint && !isAfk && attempt.reactionMs > rules.directFastMs
    const isClean = !isErrorOrHint && !isAfk && !isSlow && !options.alwaysShowHint

    const next: ZiranmaSyllableRecord = {
      ...(prev ?? createEmptyRecord(timestamp)),
      attempts: (prev?.attempts ?? 0) + 1,
      initialErrorCount: (prev?.initialErrorCount ?? 0) + attempt.initialWrongCount,
      finalErrorCount: (prev?.finalErrorCount ?? 0) + attempt.finalWrongCount,
      lastPracticedAt: timestamp,
    }
    if (prev?.manualState)
      next.manualState = prev.manualState
    else
      delete next.manualState

    if (isErrorOrHint || isSlow) {
      next.cleanStreak = 0
      next.weakCount += 1
      weakSet.add(syl)
      const finalKey = pinyinToZiranma(syl).finalKey
      if (finalKey)
        weakFinalCounts.set(finalKey, (weakFinalCounts.get(finalKey) ?? 0) + 1)
      if (attempt.wrongCount > 0 && prev?.manualState === 'mastered') {
        delete next.manualState
      }
    }
    else if (isClean) {
      next.cleanStreak += 1
      if (prev?.manualState === 'weak' && next.cleanStreak >= rules.streakToMaster) {
        delete next.manualState
      }
    }
    else if (options.alwaysShowHint && !isAfk) {
      skippedAutoMasterBecauseFullHint = true
    }

    if (!isAfk && attempt.reactionMs > 0) {
      const roundedMs = Math.round(attempt.reactionMs)
      next.avgMs = (prev?.avgMs ?? 0) > 0
        ? Math.round(prev!.avgMs * 0.7 + roundedMs * 0.3)
        : roundedMs
      next.bestMs = (prev?.bestMs ?? 0) > 0
        ? Math.min(prev!.bestMs, roundedMs)
        : roundedMs
    }

    nextMap[syl] = next
  }

  const newlyMastered: string[] = []
  const demoted: string[] = []
  for (const [syl, before] of initialStatusBySyl.entries()) {
    const after = getZiranmaSyllableStatus(nextMap[syl], rules)
    if (before !== 'mastered' && after === 'mastered')
      newlyMastered.push(syl)
    else if (before === 'mastered' && after !== 'mastered')
      demoted.push(syl)
  }

  const weakFinalKeys = [
    ...weakFinalCounts.entries(),
  ]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 6)
    .map(([key]) => key)

  return {
    nextMap,
    summary: {
      newlyMastered,
      demoted,
      weakSyllables: [...weakSet],
      weakFinalKeys,
      skippedAutoMasterBecauseFullHint,
    },
  }
}

export function mergeZiranmaArticleRecords(
  prevMap: ZiranmaMasteryMap,
  charRecords: readonly CharRecord[],
  index: DictionaryIndex,
  options: {
    hintMode: HintMode
    rules?: ZiranmaMasteryRules
    now?: number
  },
): { nextMap: ZiranmaMasteryMap, summary: ZiranmaRunMasteryDelta } {
  const rules = options.rules ?? DEFAULT_ZIRANMA_MASTERY_RULES
  const timestamp = options.now ?? Date.now()
  const isFullHint = options.hintMode === 'full'

  const bySyllable = new Map<string, {
    occurrences: number
    hadError: boolean
    usedHint: boolean
    hadSlow: boolean
    nonAfkTimes: number[]
  }>()

  for (const rec of charRecords) {
    const pyRecord = index.pinyinByChar.get(rec.char)
    // 仅采信单音字，跳过多音字以避免读音歧义误判
    if (!pyRecord || pyRecord.pinyins.length !== 1)
      continue
    const syl = pyRecord.pinyins[0]?.trim().toLowerCase()
    if (!syl)
      continue

    let agg = bySyllable.get(syl)
    if (!agg) {
      agg = {
        occurrences: 0,
        hadError: false,
        usedHint: false,
        hadSlow: false,
        nonAfkTimes: [],
      }
      bySyllable.set(syl, agg)
    }

    agg.occurrences++
    const isErrorOrHint = rec.hadError || rec.usedHint
    const isAfk = !isErrorOrHint && rec.totalMs > rules.afkThresholdMs
    const isSlow = !isErrorOrHint && !isAfk && rec.totalMs > rules.articleFastMs

    if (rec.hadError)
      agg.hadError = true
    if (rec.usedHint)
      agg.usedHint = true
    if (isSlow)
      agg.hadSlow = true
    if (!isAfk && rec.totalMs > 0)
      agg.nonAfkTimes.push(Math.round(rec.totalMs))
  }

  const nextMap: ZiranmaMasteryMap = { ...prevMap }
  const newlyMastered: string[] = []
  const demoted: string[] = []
  const weakSyllables: string[] = []
  const weakFinalCounts = new Map<string, number>()
  let skippedAutoMasterBecauseFullHint = false

  for (const [syl, agg] of bySyllable.entries()) {
    const prev = nextMap[syl]
    const before = getZiranmaSyllableStatus(prev, rules)

    const isWeak = agg.hadError || agg.usedHint || agg.hadSlow
    const isAllAfk = !isWeak && agg.nonAfkTimes.length === 0

    const next: ZiranmaSyllableRecord = {
      ...(prev ?? createEmptyRecord(timestamp)),
      attempts: (prev?.attempts ?? 0) + agg.occurrences,
      lastPracticedAt: timestamp,
    }
    if (prev?.manualState)
      next.manualState = prev.manualState
    else
      delete next.manualState

    if (isWeak) {
      next.cleanStreak = 0
      next.weakCount += 1
      weakSyllables.push(syl)
      const finalKey = pinyinToZiranma(syl).finalKey
      if (finalKey)
        weakFinalCounts.set(finalKey, (weakFinalCounts.get(finalKey) ?? 0) + 1)
      if (agg.hadError && prev?.manualState === 'mastered') {
        delete next.manualState
      }
    }
    else if (!isAllAfk) {
      if (isFullHint) {
        skippedAutoMasterBecauseFullHint = true
      }
      else {
        // 单篇防重复累加：每个音节在同一篇文章中最多 +1 连顺
        next.cleanStreak += 1
        if (prev?.manualState === 'weak' && next.cleanStreak >= rules.streakToMaster) {
          delete next.manualState
        }
      }
    }

    for (const ms of agg.nonAfkTimes) {
      next.avgMs = next.avgMs > 0
        ? Math.round(next.avgMs * 0.7 + ms * 0.3)
        : ms
      next.bestMs = next.bestMs > 0
        ? Math.min(next.bestMs, ms)
        : ms
    }

    nextMap[syl] = next
    const after = getZiranmaSyllableStatus(next, rules)
    if (before !== 'mastered' && after === 'mastered')
      newlyMastered.push(syl)
    else if (before === 'mastered' && after !== 'mastered')
      demoted.push(syl)
  }

  const weakFinalKeys = [
    ...weakFinalCounts.entries(),
  ]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 6)
    .map(([key]) => key)

  return {
    nextMap,
    summary: {
      newlyMastered,
      demoted,
      weakSyllables,
      weakFinalKeys,
      skippedAutoMasterBecauseFullHint,
    },
  }
}

export function computeZiranmaKeyMastery(
  catalog: readonly ZiranmaSyllableInfo[],
  masteryMap: ZiranmaMasteryMap,
  rules: ZiranmaMasteryRules = DEFAULT_ZIRANMA_MASTERY_RULES,
): ZiranmaKeyMasteryStats[] {
  return ZIRANMA_KEYMAP.map((entry) => {
    const related = getSyllablesForZiranmaKey(entry.key, catalog)
    const stats = summarizeZiranmaPool(related.map(item => item.syllable), masteryMap, rules)
    const masteryRatio = stats.total > 0
      ? stats.mastered / stats.total
      : 0

    let status: ZiranmaSyllableStatus = 'unseen'
    if (stats.total > 0 && stats.mastered === stats.total)
      status = 'mastered'
    else if (stats.weak > 0)
      status = 'weak'
    else if (stats.mastered > 0 || stats.learning > 0)
      status = 'learning'

    return {
      key: entry.key,
      total: stats.total,
      mastered: stats.mastered,
      learning: stats.learning,
      weak: stats.weak,
      unseen: stats.unseen,
      masteryRatio,
      status,
    }
  })
}

export function selectAdaptiveZiranmaSyllables(
  items: readonly ZiranmaSyllableInfo[],
  count: number,
  masteryMap: ZiranmaMasteryMap,
  options: {
    skipMastered: boolean
    rules?: ZiranmaMasteryRules
    rng?: () => number
  },
): { items: ZiranmaSyllableInfo[], stats: ZiranmaPoolStats, allMastered: boolean } {
  const rules = options.rules ?? DEFAULT_ZIRANMA_MASTERY_RULES
  const rng = options.rng ?? Math.random
  const unique = dedupeSyllables(items)
  const stats = summarizeZiranmaPool(unique.map(item => item.syllable), masteryMap, rules)
  const safeCount = Math.max(1, count)

  if (options.skipMastered) {
    if (stats.remaining === 0) {
      return { items: [], stats, allMastered: true }
    }

    const weakBucket: ZiranmaSyllableInfo[] = []
    const unseenBucket: ZiranmaSyllableInfo[] = []
    const learningBucket: ZiranmaSyllableInfo[] = []

    for (const item of unique) {
      const status = getZiranmaSyllableStatus(masteryMap[item.syllable], rules)
      if (status === 'mastered')
        continue
      if (status === 'weak')
        weakBucket.push(item)
      else if (status === 'unseen')
        unseenBucket.push(item)
      else
        learningBucket.push(item)
    }

    const prioritized = [
      ...shuffleWithRng(weakBucket, rng),
      ...shuffleWithRng(unseenBucket, rng),
      ...shuffleWithRng(learningBucket, rng),
    ]
    const targetLen = Math.min(safeCount, stats.remaining)
    return {
      items: shuffleWithRng(prioritized.slice(0, targetLen), rng),
      stats,
      allMastered: false,
    }
  }

  if (unique.length === 0) {
    return { items: [], stats, allMastered: true }
  }

  const result: ZiranmaSyllableInfo[] = []
  while (result.length < safeCount) {
    const pass = shuffleWithRng(unique, rng)
    if (result.length > 0 && pass.length > 1 && pass[0]!.syllable === result[result.length - 1]!.syllable) {
      const tmp = pass[0]!
      pass[0] = pass[1]!
      pass[1] = tmp
    }
    result.push(...pass)
  }

  return {
    items: result.slice(0, safeCount),
    stats,
    allMastered: stats.remaining === 0,
  }
}

export function scoreArticleForZiranma(
  content: string,
  index: DictionaryIndex,
  masteryMap: ZiranmaMasteryMap,
  rules: ZiranmaMasteryRules = DEFAULT_ZIRANMA_MASTERY_RULES,
): ZiranmaArticleScore {
  const seen = new Set<string>()
  let masteredCount = 0
  let weakCount = 0

  for (const ch of content) {
    const pyRecord = index.pinyinByChar.get(ch)
    if (!pyRecord || pyRecord.pinyins.length !== 1)
      continue
    const syl = pyRecord.pinyins[0]?.trim().toLowerCase()
    if (!syl || seen.has(syl))
      continue
    seen.add(syl)

    const status = getZiranmaSyllableStatus(masteryMap[syl], rules)
    if (status === 'mastered')
      masteredCount++
    else if (status === 'weak')
      weakCount++
  }

  return {
    totalSyllables: seen.size,
    unmasteredCount: seen.size - masteredCount,
    weakCount,
    masteredCount,
  }
}
