import type { TigerRadicalEntry, TigerRadicalExample } from './types.ts'

export type RadicalCodeMode = 'full' | 'main'
export type RadicalScope = 'main' | 'all'
export type RadicalHintMode = 'examples' | 'hesitate' | 'blind'
export type RadicalMasteryStatus = 'unseen' | 'weak' | 'learning' | 'mastered'

export interface RadicalVariantPreview {
  glyph: string
  examples: TigerRadicalExample[]
}

export interface DisplayRadicalExample {
  char: string
  code: string
  roots: string
  fullCode: string
  sourceGlyph: string
  isVariantExample: boolean
}

export interface RadicalDrillItem {
  id: string
  glyph: string
  mainKey: string
  subKey: string
  code: string
  isVariant: boolean
  rank: number
  parentGlyph?: string
  variantGlyphs: string[]
  variantPreviews: RadicalVariantPreview[]
  examples: TigerRadicalExample[]
  note?: string
}

export interface RadicalChunkDef {
  id: string
  index: number
  label: string
  shortLabel: string
  rangeLabel: string
  start: number
  end: number
}

export interface TigerRadicalMasteryRecord {
  attempts: number
  cleanStreak: number
  weakCount: number
  avgMs: number
  bestMs: number
  lastPracticedAt: number
  manualState?: 'mastered' | 'weak'
}

export type TigerRadicalMasteryMap = Record<string, TigerRadicalMasteryRecord>

export interface TigerRadicalMasteryRules {
  streakToMaster: number
  fastThresholdMs: number
  afkThresholdMs: number
}

export const DEFAULT_RADICAL_MASTERY_RULES: TigerRadicalMasteryRules = {
  streakToMaster: 2,
  fastThresholdMs: 2000,
  afkThresholdMs: 10000,
}

export interface RadicalAttemptResult {
  id: string
  glyph: string
  code: string
  elapsedMs: number
  hadError: boolean
  usedHint: boolean
}

export interface RadicalPoolStats {
  total: number
  mastered: number
  learning: number
  weak: number
  unseen: number
  remaining: number
}

export interface RadicalRunDelta {
  newlyMastered: string[]
  demoted: string[]
  weakInRun: string[]
}

export const RADICAL_CHUNK_SIZE = 25

export const QWERTY_ROWS = [
  [
    'q',
    'w',
    'e',
    'r',
    't',
    'y',
    'u',
    'i',
    'o',
    'p',
  ],
  [
    'a',
    's',
    'd',
    'f',
    'g',
    'h',
    'j',
    'k',
    'l',
  ],
  ['z', 'x', 'c', 'v', 'b', 'n', 'm'],
] as const

export const QWERTY_KEYS: readonly string[] = QWERTY_ROWS.flat()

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

export function getRadicalChunks(totalMain: number): RadicalChunkDef[] {
  const chunks: RadicalChunkDef[] = []
  let index = 1
  for (let start = 0; start < totalMain; start += RADICAL_CHUNK_SIZE) {
    const end = Math.min(start + RADICAL_CHUNK_SIZE, totalMain)
    const rangeLabel = `${start + 1}–${end}`
    chunks.push({
      id: `rad-${index}`,
      index,
      label: `第 ${index} 组 (${rangeLabel})`,
      shortLabel: `第 ${index} 组`,
      rangeLabel,
      start,
      end,
    })
    index++
  }
  return chunks
}

export function getNextRadicalChunk(groupId: string, totalMain: number): RadicalChunkDef | null {
  const chunks = getRadicalChunks(totalMain)
  const idx = chunks.findIndex(c => c.id === groupId)
  if (idx === -1 || idx + 1 >= chunks.length)
    return null
  return chunks[idx + 1] ?? null
}

export function toDrillItems(
  entries: readonly TigerRadicalEntry[],
  scope: RadicalScope,
): RadicalDrillItem[] {
  const items: RadicalDrillItem[] = []
  for (const entry of entries) {
    items.push({
      id: entry.id,
      glyph: entry.glyph,
      mainKey: entry.mainKey,
      subKey: entry.subKey,
      code: entry.code,
      isVariant: false,
      rank: entry.rank,
      variantGlyphs: entry.variants.map(v => v.glyph),
      variantPreviews: entry.variants.map(v => ({
        glyph: v.glyph,
        examples: v.examples,
      })),
      examples: entry.examples,
      ...(entry.note
        ? { note: entry.note }
        : {}),
    })

    if (scope === 'all') {
      for (const v of entry.variants) {
        items.push({
          id: v.id,
          glyph: v.glyph,
          mainKey: v.mainKey,
          subKey: v.subKey,
          code: v.code,
          isVariant: true,
          rank: entry.rank,
          parentGlyph: v.parentGlyph,
          variantGlyphs: [],
          variantPreviews: [],
          examples: v.examples,
        })
      }
    }
  }
  return items
}

export function getRadicalStatus(
  record: TigerRadicalMasteryRecord | undefined,
  rules: TigerRadicalMasteryRules = DEFAULT_RADICAL_MASTERY_RULES,
): RadicalMasteryStatus {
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

export function isRadicalMastered(
  record: TigerRadicalMasteryRecord | undefined,
  rules: TigerRadicalMasteryRules = DEFAULT_RADICAL_MASTERY_RULES,
): boolean {
  return getRadicalStatus(record, rules) === 'mastered'
}

export function summarizeRadicalPool(
  items: readonly RadicalDrillItem[],
  masteryMap: TigerRadicalMasteryMap,
  rules: TigerRadicalMasteryRules = DEFAULT_RADICAL_MASTERY_RULES,
): RadicalPoolStats {
  let mastered = 0
  let learning = 0
  let weak = 0
  let unseen = 0

  for (const item of items) {
    const status = getRadicalStatus(masteryMap[item.id], rules)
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
    total: items.length,
    mastered,
    learning,
    weak,
    unseen,
    remaining: items.length - mastered,
  }
}

export function getRadicalGroupPool(
  groupId: string,
  entries: readonly TigerRadicalEntry[],
  scope: RadicalScope,
  masteryMap: TigerRadicalMasteryMap,
  rules: TigerRadicalMasteryRules = DEFAULT_RADICAL_MASTERY_RULES,
): { title: string, items: RadicalDrillItem[] } {
  if (groupId === 'rad-all') {
    return {
      title: scope === 'all'
        ? '全部字根（含变形）'
        : `全部 ${entries.length} 主根`,
      items: toDrillItems(entries, scope),
    }
  }

  if (groupId === 'rad-weak') {
    const allItems = toDrillItems(entries, scope)
    const weakItems = allItems
      .filter(item => getRadicalStatus(masteryMap[item.id], rules) === 'weak')
      .sort((a, b) => {
        const ra = masteryMap[a.id]
        const rb = masteryMap[b.id]
        return (rb?.weakCount ?? 0) - (ra?.weakCount ?? 0)
          || (rb?.avgMs ?? 0) - (ra?.avgMs ?? 0)
          || a.rank - b.rank
      })
    return {
      title: '累计薄弱字根',
      items: weakItems,
    }
  }

  if (groupId.startsWith('key:')) {
    const key = groupId.slice(4).toLowerCase()
    const items = toDrillItems(entries, scope).filter(item => item.mainKey === key)
    return {
      title: `${key.toUpperCase()} 键位字根`,
      items,
    }
  }

  const chunks = getRadicalChunks(entries.length)
  const chunk = chunks.find(c => c.id === groupId) ?? chunks[0]
  if (!chunk) {
    return { title: '字根练习', items: [] }
  }

  return {
    title: chunk.label,
    items: toDrillItems(entries.slice(chunk.start, chunk.end), scope),
  }
}

export function mergeRadicalAttempts(
  prevMap: TigerRadicalMasteryMap,
  attempts: readonly RadicalAttemptResult[],
  options: {
    rules?: TigerRadicalMasteryRules
    now?: number
  } = {},
): { nextMap: TigerRadicalMasteryMap, summary: RadicalRunDelta } {
  const rules = options.rules ?? DEFAULT_RADICAL_MASTERY_RULES
  const timestamp = options.now ?? Date.now()
  const nextMap: TigerRadicalMasteryMap = { ...prevMap }
  const newlyMasteredSet = new Set<string>()
  const demotedSet = new Set<string>()
  const weakInRunSet = new Set<string>()
  const initialStatusById = new Map<string, RadicalMasteryStatus>()

  for (const attempt of attempts) {
    const prev = nextMap[attempt.id]
    if (!initialStatusById.has(attempt.id)) {
      initialStatusById.set(attempt.id, getRadicalStatus(prev, rules))
    }

    const isErrorOrHint = attempt.hadError || attempt.usedHint
    const isAfk = !isErrorOrHint && attempt.elapsedMs > rules.afkThresholdMs
    const isSlow = !isErrorOrHint && !isAfk && attempt.elapsedMs > rules.fastThresholdMs
    const isClean = !isErrorOrHint && !isAfk && !isSlow

    const next: TigerRadicalMasteryRecord = {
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
      weakInRunSet.add(attempt.id)
      if (attempt.hadError && prev?.manualState === 'mastered') {
        delete next.manualState
      }
    }
    else if (isClean) {
      next.cleanStreak += 1
      if (prev?.manualState === 'weak' && next.cleanStreak >= rules.streakToMaster) {
        delete next.manualState
      }
    }

    if (!isAfk && attempt.elapsedMs > 0) {
      const roundedMs = Math.round(attempt.elapsedMs)
      next.avgMs = (prev?.avgMs ?? 0) > 0
        ? Math.round(prev!.avgMs * 0.7 + roundedMs * 0.3)
        : roundedMs
      next.bestMs = (prev?.bestMs ?? 0) > 0
        ? Math.min(prev!.bestMs, roundedMs)
        : roundedMs
    }

    nextMap[attempt.id] = next
  }

  for (const [id, before] of initialStatusById.entries()) {
    const after = getRadicalStatus(nextMap[id], rules)
    if (before !== 'mastered' && after === 'mastered')
      newlyMasteredSet.add(id)
    else if (before === 'mastered' && after !== 'mastered')
      demotedSet.add(id)
  }

  return {
    nextMap,
    summary: {
      newlyMastered: [...newlyMasteredSet],
      demoted: [...demotedSet],
      weakInRun: [...weakInRunSet],
    },
  }
}

export function applyManualRadicalMastery(
  prevMap: TigerRadicalMasteryMap,
  ids: readonly string[],
  state: 'mastered' | 'weak' | undefined,
  now = Date.now(),
): TigerRadicalMasteryMap {
  const nextMap: TigerRadicalMasteryMap = { ...prevMap }

  for (const id of ids) {
    const prev = nextMap[id]
    if (state === 'mastered') {
      nextMap[id] = {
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
      nextMap[id] = {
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
        delete nextMap[id]
      }
      else {
        nextMap[id] = {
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

export function selectAdaptiveRadicalQueue(
  pool: readonly RadicalDrillItem[],
  count: number,
  masteryMap: TigerRadicalMasteryMap,
  options: {
    skipMastered: boolean
    rules?: TigerRadicalMasteryRules
    rng?: () => number
  },
): { items: RadicalDrillItem[], stats: RadicalPoolStats, allMastered: boolean } {
  const rules = options.rules ?? DEFAULT_RADICAL_MASTERY_RULES
  const rng = options.rng ?? Math.random
  const stats = summarizeRadicalPool(pool, masteryMap, rules)

  if (pool.length === 0) {
    return { items: [], stats, allMastered: true }
  }

  const effectiveCount = count <= 0
    ? pool.length
    : count

  if (options.skipMastered) {
    if (stats.remaining === 0) {
      return { items: [], stats, allMastered: true }
    }

    const weakBucket: RadicalDrillItem[] = []
    const unseenBucket: RadicalDrillItem[] = []
    const learningBucket: RadicalDrillItem[] = []

    for (const item of pool) {
      const status = getRadicalStatus(masteryMap[item.id], rules)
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
    const targetLen = Math.min(effectiveCount, stats.remaining)
    return {
      items: shuffleWithRng(prioritized.slice(0, targetLen), rng),
      stats,
      allMastered: false,
    }
  }

  const selected = shuffleWithRng(pool, rng).slice(0, Math.min(effectiveCount, pool.length))
  return {
    items: selected,
    stats,
    allMastered: stats.remaining === 0,
  }
}

export function highlightRootSegments(
  roots: string,
  targetGlyph: string,
  aliasGlyphs: readonly string[] = [],
): Array<{ text: string, match: boolean }> {
  const matches = new Set([targetGlyph, ...aliasGlyphs])
  return [
    ...roots,
  ].map(ch => ({
    text: ch,
    match: matches.has(ch),
  }))
}

export function buildDisplayExamples(
  item: RadicalDrillItem,
  focusedGlyph: string | null = null,
  limit = 4,
): DisplayRadicalExample[] {
  const result: DisplayRadicalExample[] = []
  const seen = new Set<string>()

  const pushUnique = (ex: TigerRadicalExample, sourceGlyph: string, isVariantExample: boolean): void => {
    if (result.length >= limit || seen.has(ex.char))
      return
    seen.add(ex.char)
    result.push({
      char: ex.char,
      code: ex.code,
      roots: ex.roots,
      fullCode: ex.fullCode,
      sourceGlyph,
      isVariantExample,
    })
  }

  const pushUpTo = (
    list: readonly TigerRadicalExample[],
    sourceGlyph: string,
    isVariantExample: boolean,
    maxCount: number,
  ): void => {
    let added = 0
    for (const ex of list) {
      if (added >= maxCount || result.length >= limit)
        break
      if (seen.has(ex.char))
        continue
      pushUnique(ex, sourceGlyph, isVariantExample)
      added++
    }
  }

  if (focusedGlyph) {
    if (focusedGlyph === item.glyph) {
      pushUpTo(item.examples, item.glyph, item.isVariant, limit)
      return result
    }
    const matchedVar = item.variantPreviews.find(v => v.glyph === focusedGlyph)
    if (matchedVar) {
      pushUpTo(matchedVar.examples, matchedVar.glyph, true, limit)
      return result
    }
  }

  if (item.isVariant) {
    pushUpTo(item.examples, item.glyph, true, limit)
    return result
  }

  const validVariants = item.variantPreviews.filter(v => v.examples.length > 0)
  if (validVariants.length === 0) {
    pushUpTo(item.examples, item.glyph, false, limit)
    return result
  }

  // Allocate slots so both main root and variants appear together
  if (validVariants.length === 1) {
    const v = validVariants[0]!
    pushUpTo(item.examples, item.glyph, false, 2)
    pushUpTo(v.examples, v.glyph, true, 2)
  }
  else if (validVariants.length === 2) {
    pushUpTo(item.examples, item.glyph, false, 2)
    pushUpTo(validVariants[0]!.examples, validVariants[0]!.glyph, true, 1)
    pushUpTo(validVariants[1]!.examples, validVariants[1]!.glyph, true, 1)
  }
  else {
    pushUpTo(item.examples, item.glyph, false, 1)
    for (const v of validVariants.slice(0, Math.max(0, limit - 1))) {
      pushUpTo(v.examples, v.glyph, true, 1)
    }
  }

  // Fill any remaining slots from main first, then variants
  if (result.length < limit) {
    pushUpTo(item.examples, item.glyph, false, limit - result.length)
  }
  for (const v of validVariants) {
    if (result.length >= limit)
      break
    pushUpTo(v.examples, v.glyph, true, limit - result.length)
  }

  return result
}
