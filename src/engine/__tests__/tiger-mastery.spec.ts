import type { DictionaryIndex } from '../dictionary'
import type { TigerMasteryMap } from '../tiger-mastery'
import type { ArticleMeta, PinyinEntryTuple, TigerCoreFile } from '../types'
import type { CharRecord } from '../typing-session'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import { buildDictionaryIndex } from '../dictionary'
import { buildDrillText, getPresetOptions, getTigerPresetPool } from '../scheme'
import {
  applyManualTigerMastery,
  DEFAULT_TIGER_MASTERY_RULES,
  getTigerCharStatus,
  isTigerCharMastered,
  mergeTigerCharRecords,
  selectAdaptiveTigerPool,
  summarizePoolMastery,
} from '../tiger-mastery'

const dataDir = path.resolve(import.meta.dirname, '../../../public/data')

let index: DictionaryIndex
let articles: ArticleMeta[]

beforeAll(async () => {
  const [pinyinRaw, tigerRaw, articlesRaw] = await Promise.all([
    readFile(path.join(dataDir, 'pinyin-core.json'), 'utf8'),
    readFile(path.join(dataDir, 'tiger-core.json'), 'utf8'),
    readFile(path.join(dataDir, 'articles-index.json'), 'utf8'),
  ])
  index = buildDictionaryIndex(
    JSON.parse(pinyinRaw) as PinyinEntryTuple[],
    JSON.parse(tigerRaw) as TigerCoreFile,
  )
  articles = JSON.parse(articlesRaw) as ArticleMeta[]
})

function makeCharRecord(overrides: Partial<CharRecord> & Pick<CharRecord, 'char'>): CharRecord {
  return {
    index: 0,
    expectedCode: 'u',
    totalMs: 600,
    hadError: false,
    hadCorrection: false,
    usedHint: false,
    ...overrides,
  }
}

describe('tiger per-char mastery engine', () => {
  it('transitions cleanly through unseen -> learning -> mastered -> weak -> mastered', () => {
    let map: TigerMasteryMap = {}
    expect(getTigerCharStatus(map['的'])).toBe('unseen')

    // First clean hit -> learning
    const r1 = mergeTigerCharRecords(map, [
      makeCharRecord({ char: '的', totalMs: 500 }),
    ], {
      hintMode: 'hesitate',
      now: 1000,
    })
    map = r1.nextMap
    expect(getTigerCharStatus(map['的'])).toBe('learning')
    expect(r1.summary.newlyMastered).toEqual([])

    // Second clean hit -> mastered
    const r2 = mergeTigerCharRecords(map, [
      makeCharRecord({ char: '的', totalMs: 450 }),
    ], {
      hintMode: 'blind',
      now: 2000,
    })
    map = r2.nextMap
    expect(getTigerCharStatus(map['的'])).toBe('mastered')
    expect(isTigerCharMastered(map['的'])).toBe(true)
    expect(r2.summary.newlyMastered).toEqual(['的'])

    // Error -> demoted to weak
    const r3 = mergeTigerCharRecords(map, [
      makeCharRecord({ char: '的', hadError: true, totalMs: 800 }),
    ], {
      hintMode: 'blind',
      now: 3000,
    })
    map = r3.nextMap
    expect(getTigerCharStatus(map['的'])).toBe('weak')
    expect(map['的']?.weakCount).toBe(1)
    expect(r3.summary.demoted).toEqual(['的'])
    expect(r3.summary.weakInRun).toEqual(['的'])

    // Two clean hits -> mastered again
    const r4 = mergeTigerCharRecords(
      map,
      [
        makeCharRecord({ char: '的', totalMs: 500 }),
        makeCharRecord({ char: '的', totalMs: 480 }),
      ],
      { hintMode: 'hesitate', now: 4000 },
    )
    map = r4.nextMap
    expect(getTigerCharStatus(map['的'])).toBe('mastered')
    expect(r4.summary.newlyMastered).toEqual(['的'])
  })

  it('does not auto-master in full hint mode, while still counting errors as weak', () => {
    const cleanFull = mergeTigerCharRecords(
      {},
      [
        makeCharRecord({ char: '一', totalMs: 400 }),
        makeCharRecord({ char: '一', totalMs: 420 }),
      ],
      { hintMode: 'full', now: 1000 },
    )
    expect(cleanFull.nextMap['一']?.attempts).toBe(2)
    expect(cleanFull.nextMap['一']?.cleanStreak).toBe(0)
    expect(cleanFull.summary.skippedAutoMasterBecauseFullHint).toBe(true)
    expect(isTigerCharMastered(cleanFull.nextMap['一'])).toBe(false)

    const errorFull = mergeTigerCharRecords(
      cleanFull.nextMap,
      [
        makeCharRecord({ char: '一', hadError: true, totalMs: 700 }),
      ],
      { hintMode: 'full', now: 2000 },
    )
    expect(getTigerCharStatus(errorFull.nextMap['一'])).toBe('weak')
    expect(errorFull.nextMap['一']?.weakCount).toBe(1)
  })

  it('ignores AFK pauses (> afkThresholdMs) without error or hint', () => {
    const r1 = mergeTigerCharRecords({}, [
      makeCharRecord({ char: '是', totalMs: 600 }),
    ], {
      hintMode: 'hesitate',
      now: 1000,
    })
    const prevRecord = r1.nextMap['是']!
    const r2 = mergeTigerCharRecords(
      r1.nextMap,
      [
        makeCharRecord({ char: '是', totalMs: DEFAULT_TIGER_MASTERY_RULES.afkThresholdMs + 5000 }),
      ],
      { hintMode: 'hesitate', now: 20000 },
    )
    const nextRecord = r2.nextMap['是']!
    expect(nextRecord.attempts).toBe(prevRecord.attempts + 1)
    expect(nextRecord.cleanStreak).toBe(prevRecord.cleanStreak)
    expect(nextRecord.weakCount).toBe(prevRecord.weakCount)
    expect(nextRecord.avgMs).toBe(prevRecord.avgMs)
    expect(nextRecord.bestMs).toBe(prevRecord.bestMs)
    expect(getTigerCharStatus(nextRecord)).toBe('learning')
  })

  it('supports manual mastered/weak/reset and demotes manual mastered on error', () => {
    let map = applyManualTigerMastery({}, ['的', '一'], 'mastered', 1000)
    expect(isTigerCharMastered(map['的'])).toBe(true)
    expect(isTigerCharMastered(map['一'])).toBe(true)

    // Typing error clears manual mastered so the char goes back to review
    const afterError = mergeTigerCharRecords(
      map,
      [
        makeCharRecord({ char: '的', hadError: true, totalMs: 500 }),
      ],
      { hintMode: 'blind', now: 2000 },
    )
    map = afterError.nextMap
    expect(map['的']?.manualState).toBeUndefined()
    expect(getTigerCharStatus(map['的'])).toBe('weak')
    expect(afterError.summary.demoted).toEqual(['的'])

    // Reset unseen manual char deletes the key; reset practiced char preserves attempts
    map = applyManualTigerMastery(map, ['一', '的'], undefined, 3000)
    expect(map['一']).toBeUndefined()
    expect(map['的']?.attempts).toBe(1)
    expect(map['的']?.cleanStreak).toBe(0)
  })

  it('filters mastered chars, prioritizes weak > unseen > learning, and covers 100 chars across two 50-char passes', () => {
    const pool = index.tigerEntries.slice(0, 100).map(item => item[0])
    const deterministicRng = (() => {
      let s = 42
      return () => {
        s = (s * 1664525 + 1013904223) % 4294967296
        return s / 4294967296
      }
    })()

    // Two 50-char rounds with unseen prioritized over learning -> zero overlap, full coverage
    let map: TigerMasteryMap = {}
    const round1 = selectAdaptiveTigerPool(pool, 50, map, {
      skipMastered: true,
      rng: deterministicRng,
    })
    expect(round1.chars).toHaveLength(50)
    expect(new Set(round1.chars).size).toBe(50)

    map = mergeTigerCharRecords(
      map,
      round1.chars.map(ch => makeCharRecord({ char: ch, totalMs: 600 })),
      { hintMode: 'hesitate', now: 1000 },
    ).nextMap

    const round2 = selectAdaptiveTigerPool(pool, 50, map, {
      skipMastered: true,
      rng: deterministicRng,
    })
    expect(round2.chars).toHaveLength(50)
    expect(new Set(round2.chars).size).toBe(50)

    const round1Set = new Set(round1.chars)
    for (const ch of round2.chars) {
      expect(round1Set.has(ch)).toBe(false)
    }
    expect(new Set([
      ...round1.chars,
      ...round2.chars,
    ]).size).toBe(100)

    // When only 5 unmastered remain, asking for 50 returns only those 5 without backfilling mastered chars
    const mastered95 = applyManualTigerMastery({}, pool.slice(0, 95), 'mastered')
    const partial = selectAdaptiveTigerPool(pool, 50, mastered95, {
      skipMastered: true,
      rng: deterministicRng,
    })
    expect(partial.allMastered).toBe(false)
    expect(partial.chars).toHaveLength(5)
    expect(new Set(partial.chars)).toEqual(new Set(pool.slice(95, 100)))

    // When all 100 are mastered -> allMastered = true, empty chars
    const masteredAll = applyManualTigerMastery({}, pool, 'mastered')
    const empty = selectAdaptiveTigerPool(pool, 50, masteredAll, {
      skipMastered: true,
      rng: deterministicRng,
    })
    expect(empty.allMastered).toBe(true)
    expect(empty.chars).toEqual([])
    expect(summarizePoolMastery(pool, masteredAll).mastered).toBe(100)
  })

  it('shares mastery across presets, skips fully mastered collision groups, and builds tiger-weak by weakness priority', () => {
    const options = getPresetOptions('shape', articles)
    expect(options.some(opt => opt.id === 'tiger-weak')).toBe(true)

    // Master all tiger-one chars -> they must be excluded from tiger-front-1 and freq-1500
    const oneKeyChars = [...index.tigerOneKeyChars]
    const map = applyManualTigerMastery({}, oneKeyChars, 'mastered')
    const oneKeySet = new Set(oneKeyChars)

    const front1 = buildDrillText('shape', 'tiger-front-1', 100, index, articles, {
      masteryMap: map,
      skipMastered: true,
    })
    for (const ch of front1.text) {
      expect(oneKeySet.has(ch)).toBe(false)
    }

    const freq1500 = buildDrillText('shape', 'freq-1500', 100, index, articles, {
      masteryMap: map,
      skipMastered: true,
    })
    for (const ch of freq1500.text) {
      expect(oneKeySet.has(ch)).toBe(false)
    }

    // tiger-collision skips groups where all top-3 candidates are mastered
    const collisionPool = getTigerPresetPool('tiger-collision', index)!.pool
    const allCollisionMastered = applyManualTigerMastery({}, collisionPool, 'mastered')
    const collisionDone = buildDrillText('shape', 'tiger-collision', 30, index, articles, {
      masteryMap: allCollisionMastered,
      skipMastered: true,
    })
    expect(collisionDone.allMastered).toBe(true)
    expect(collisionDone.text).toBe('')

    // tiger-weak sorts by weakCount descending
    let weakMap: TigerMasteryMap = {}
    weakMap = mergeTigerCharRecords(
      weakMap,
      [
        makeCharRecord({ char: '想', hadError: true, totalMs: 900 }),
        makeCharRecord({ char: '想', hadError: true, totalMs: 900 }),
        makeCharRecord({ char: '好', hadError: true, totalMs: 900 }),
      ],
      { hintMode: 'hesitate', now: 1000 },
    ).nextMap
    const weakPool = getTigerPresetPool('tiger-weak', index, weakMap)?.pool ?? []
    expect(weakPool[0]).toBe('想')
    expect(weakPool[1]).toBe('好')
  })

  it('treats hadCorrection as weak: resets streak, demotes auto/manual mastered, and applies in full hint & AFK durations', () => {
    // Auto-mastered char demoted by correction alone
    let map: TigerMasteryMap = mergeTigerCharRecords(
      {},
      [
        makeCharRecord({ char: '张', totalMs: 400 }),
        makeCharRecord({ char: '张', totalMs: 420 }),
      ],
      { hintMode: 'hesitate', now: 1000 },
    ).nextMap
    expect(getTigerCharStatus(map['张'])).toBe('mastered')

    const afterCorrection = mergeTigerCharRecords(
      map,
      [
        makeCharRecord({ char: '张', hadCorrection: true, totalMs: 500 }),
      ],
      { hintMode: 'hesitate', now: 2000 },
    )
    map = afterCorrection.nextMap
    expect(getTigerCharStatus(map['张'])).toBe('weak')
    expect(map['张']?.cleanStreak).toBe(0)
    expect(map['张']?.weakCount).toBe(1)
    expect(afterCorrection.summary.demoted).toEqual(['张'])
    expect(afterCorrection.summary.weakInRun).toEqual(['张'])

    // Manual-mastered char demoted by correction
    map = applyManualTigerMastery(map, ['好'], 'mastered', 3000)
    expect(isTigerCharMastered(map['好'])).toBe(true)
    const afterManualDemote = mergeTigerCharRecords(
      map,
      [
        makeCharRecord({ char: '好', hadCorrection: true, totalMs: 400 }),
      ],
      { hintMode: 'blind', now: 4000 },
    )
    map = afterManualDemote.nextMap
    expect(map['好']?.manualState).toBeUndefined()
    expect(getTigerCharStatus(map['好'])).toBe('weak')
    expect(afterManualDemote.summary.demoted).toEqual(['好'])

    // Full hint mode and AFK duration still mark correction as weak
    const fullAndAfk = mergeTigerCharRecords(
      {},
      [
        makeCharRecord({
          char: '想',
          hadCorrection: true,
          totalMs: DEFAULT_TIGER_MASTERY_RULES.afkThresholdMs + 5000,
        }),
      ],
      { hintMode: 'full', now: 5000 },
    )
    expect(getTigerCharStatus(fullAndAfk.nextMap['想'])).toBe('weak')
    expect(fullAndAfk.nextMap['想']?.weakCount).toBe(1)
    expect(fullAndAfk.summary.weakInRun).toEqual(['想'])
  })

  it('progresses through large pools in frequency order using a sliding frontier', () => {
    const pool = getTigerPresetPool('freq-3500', index)!.pool
    expect(pool).toHaveLength(3500)
    const deterministicRng = (() => {
      let s = 123
      return () => {
        s = (s * 1664525 + 1013904223) % 4294967296
        return s / 4294967296
      }
    })()

    // Round 1 (50 chars): strictly top 50 most frequent chars
    let map: TigerMasteryMap = {}
    const round1 = selectAdaptiveTigerPool(pool, 50, map, {
      skipMastered: true,
      rng: deterministicRng,
    })
    expect(new Set(round1.chars)).toEqual(new Set(pool.slice(0, 50)))

    // Record Round 1 clean except pool[2] which is weak
    const weakChar = pool[2]!
    map = mergeTigerCharRecords(
      map,
      pool.slice(0, 50).map(ch => makeCharRecord({
        char: ch,
        hadError: ch === weakChar,
        totalMs: 600,
      })),
      { hintMode: 'hesitate', now: 1000 },
    ).nextMap

    // Round 2: weak char + next 49 highest-frequency unseen chars (#51..#99)
    const round2 = selectAdaptiveTigerPool(pool, 50, map, {
      skipMastered: true,
      rng: deterministicRng,
    })
    expect(new Set(round2.chars)).toEqual(new Set([
      weakChar,
      ...pool.slice(50, 99),
    ]))

    // Record Round 2 clean (weakChar becomes learning, #51..#99 become learning)
    map = mergeTigerCharRecords(
      map,
      round2.chars.map(ch => makeCharRecord({ char: ch, totalMs: 600 })),
      { hintMode: 'hesitate', now: 2000 },
    ).nextMap

    // Round 3: frontier is remaining[0..99] (#1..#100); unseen #100 comes first, then learning #1..#49
    const round3 = selectAdaptiveTigerPool(pool, 50, map, {
      skipMastered: true,
      rng: deterministicRng,
    })
    expect(round3.chars).toContain(pool[99]!)
    for (const ch of round3.chars) {
      expect(pool.indexOf(ch)).toBeLessThan(100)
    }

    // Master #1..#50 -> frontier slides forward cleanly to #51..#150 (#100 is still unseen so #100..#149 are picked)
    map = applyManualTigerMastery(map, pool.slice(0, 50), 'mastered', 3000)
    const round4 = selectAdaptiveTigerPool(pool, 50, map, {
      skipMastered: true,
      rng: deterministicRng,
    })
    expect(new Set(round4.chars)).toEqual(new Set(pool.slice(99, 149)))
  })
})
