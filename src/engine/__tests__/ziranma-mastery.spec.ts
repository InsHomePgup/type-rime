import type { DictionaryIndex } from '../dictionary'
import type { ArticleItem, PinyinEntryTuple, TigerCoreFile } from '../types'
import type { CharRecord } from '../typing-session'
import type { ZiranmaMasteryMap } from '../ziranma-mastery'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import { buildDictionaryIndex } from '../dictionary'
import { createZiranmaSyllableSession } from '../ziranma-drill'
import {
  applyManualZiranmaMastery,
  buildZiranmaSyllableCatalog,
  computeZiranmaKeyMastery,
  DEFAULT_ZIRANMA_MASTERY_RULES,
  getZiranmaPresetSyllables,
  getZiranmaSyllableStatus,
  mergeZiranmaArticleRecords,
  mergeZiranmaDirectRecords,
  scoreArticleForZiranma,
  selectAdaptiveZiranmaSyllables,
} from '../ziranma-mastery'

const dataDir = path.resolve(import.meta.dirname, '../../../public/data')

let index: DictionaryIndex
let articles: ArticleItem[]

beforeAll(async () => {
  const [pinyinRaw, tigerRaw, articlesRaw] = await Promise.all([
    readFile(path.join(dataDir, 'pinyin-core.json'), 'utf8'),
    readFile(path.join(dataDir, 'tiger-core.json'), 'utf8'),
    readFile(path.join(dataDir, 'articles.json'), 'utf8'),
  ])
  index = buildDictionaryIndex(
    JSON.parse(pinyinRaw) as PinyinEntryTuple[],
    JSON.parse(tigerRaw) as TigerCoreFile,
  )
  articles = JSON.parse(articlesRaw) as ArticleItem[]
})

function makeCharRecord(overrides: Partial<CharRecord> & Pick<CharRecord, 'char'>): CharRecord {
  return {
    index: 0,
    expectedCode: 'vs',
    totalMs: 500,
    hadError: false,
    usedHint: false,
    ...overrides,
  }
}

describe('ziranma syllable catalog & 26-key mastery', () => {
  it('builds 411 syllables with ~332 transformed, 12 zero-initial, and prefers unambiguous sample chars', () => {
    const catalog = buildZiranmaSyllableCatalog(index)
    expect(catalog.length).toBe(411)

    const transformed = catalog.filter(item => item.isTransformed)
    const zeroInit = catalog.filter(item => item.isZeroInitial)
    expect(transformed.length).toBe(332)
    expect(zeroInit.length).toBe(12)

    // Sample char should be single-reading whenever available
    const zhong = catalog.find(item => item.syllable === 'zhong')
    expect(zhong).toBeDefined()
    expect(zhong?.primaryCode).toBe('vs')
    expect(index.pinyinByChar.get(zhong!.sampleChar)?.pinyins.length).toBe(1)

    // 26 keys should all be represented
    const keyStats = computeZiranmaKeyMastery(catalog, {})
    expect(keyStats).toHaveLength(26)
    for (const stat of keyStats) {
      expect(stat.total).toBeGreaterThan(0)
    }
  })

  it('distinguishes initial vs final key errors and accepts zero-initial derived codes', () => {
    const catalog = buildZiranmaSyllableCatalog(index)
    const shuang = catalog.find(item => item.syllable === 'shuang')!
    const ai = catalog.find(item => item.syllable === 'ai')!

    const session = createZiranmaSyllableSession([shuang, ai])

    // Wrong initial key for shuang (expected u + d)
    const e1 = session.handleKey('x', 100)
    expect(e1.event).toBe('wrong')
    expect(e1.errorPosition).toBe('initial')

    // Correct initial, wrong final
    expect(session.handleKey('u', 200).event).toBe('compose')
    const e2 = session.handleKey('s', 300)
    expect(e2.event).toBe('wrong')
    expect(e2.errorPosition).toBe('final')

    // Correct shuang
    expect(session.handleKey('u', 400).event).toBe('compose')
    expect(session.handleKey('d', 500).event).toBe('correct')

    // Accept derived zero-initial code 'al' for ai
    expect(session.handleKey('a', 600).event).toBe('compose')
    expect(session.handleKey('l', 750).event).toBe('finish')

    const snap = session.getSnapshot()
    expect(snap.isFinished).toBe(true)
    expect(snap.totalInitialErrors).toBe(1)
    expect(snap.totalFinalErrors).toBe(1)
    expect(snap.records[0]?.initialWrongCount).toBe(1)
    expect(snap.records[0]?.finalWrongCount).toBe(1)
    expect(snap.records[1]?.wrongCount).toBe(0)
  })
})

describe('ziranma direct & article mastery merging', () => {
  it('handles clean streak, alwaysShowHint, AFK pause, and manual mastered demotion', () => {
    let map: ZiranmaMasteryMap = {}

    // Always-show hint does not auto-master
    const alwaysRes = mergeZiranmaDirectRecords(
      map,
      [
        {
          syllable: 'shuang',
          reactionMs: 500,
          wrongCount: 0,
          initialWrongCount: 0,
          finalWrongCount: 0,
          usedHint: false,
        },
      ],
      { alwaysShowHint: true, now: 1000 },
    )
    expect(alwaysRes.summary.skippedAutoMasterBecauseFullHint).toBe(true)
    expect(alwaysRes.nextMap.shuang?.cleanStreak).toBe(0)

    // Two fast clean direct hits -> mastered
    const r1 = mergeZiranmaDirectRecords(
      map,
      [
        {
          syllable: 'shuang',
          reactionMs: 500,
          wrongCount: 0,
          initialWrongCount: 0,
          finalWrongCount: 0,
          usedHint: false,
        },
      ],
      { alwaysShowHint: false, now: 1000 },
    )
    map = r1.nextMap
    expect(getZiranmaSyllableStatus(map.shuang)).toBe('learning')

    // AFK pause (> 10s) without error/hint does not break streak
    const rAfk = mergeZiranmaDirectRecords(
      map,
      [
        {
          syllable: 'shuang',
          reactionMs: DEFAULT_ZIRANMA_MASTERY_RULES.afkThresholdMs + 3000,
          wrongCount: 0,
          initialWrongCount: 0,
          finalWrongCount: 0,
          usedHint: false,
        },
      ],
      { alwaysShowHint: false, now: 2000 },
    )
    map = rAfk.nextMap
    expect(getZiranmaSyllableStatus(map.shuang)).toBe('learning')
    expect(map.shuang?.cleanStreak).toBe(1)

    const r2 = mergeZiranmaDirectRecords(
      map,
      [
        {
          syllable: 'shuang',
          reactionMs: 480,
          wrongCount: 0,
          initialWrongCount: 0,
          finalWrongCount: 0,
          usedHint: false,
        },
      ],
      { alwaysShowHint: false, now: 3000 },
    )
    map = r2.nextMap
    expect(getZiranmaSyllableStatus(map.shuang)).toBe('mastered')
    expect(r2.summary.newlyMastered).toEqual(['shuang'])

    // Manual mastered demotes on error
    map = applyManualZiranmaMastery(map, ['zhong'], 'mastered', 4000)
    const errRes = mergeZiranmaDirectRecords(
      map,
      [
        {
          syllable: 'zhong',
          reactionMs: 600,
          wrongCount: 1,
          initialWrongCount: 0,
          finalWrongCount: 1,
          usedHint: false,
        },
      ],
      { alwaysShowHint: false, now: 5000 },
    )
    expect(errRes.nextMap.zhong?.manualState).toBeUndefined()
    expect(getZiranmaSyllableStatus(errRes.nextMap.zhong)).toBe('weak')
    expect(errRes.summary.demoted).toEqual(['zhong'])
  })

  it('skips polyphonic chars in articles, caps cleanStreak at +1 per article, and reports weak final keys', () => {
    // Pick unambiguous chars and a polyphonic char ('的' has ['de', 'di'])
    const polyChar = '的'
    expect((index.pinyinByChar.get(polyChar)?.pinyins.length ?? 0)).toBeGreaterThan(1)

    const unambigA = '双' // shuang -> ud
    const unambigB = '窗' // chuang -> id
    expect(index.pinyinByChar.get(unambigA)?.pinyins.length).toBe(1)
    expect(index.pinyinByChar.get(unambigB)?.pinyins.length).toBe(1)

    const res = mergeZiranmaArticleRecords(
      {},
      [
        makeCharRecord({ char: polyChar, totalMs: 400 }),
        makeCharRecord({ char: unambigA, totalMs: 400 }),
        makeCharRecord({ char: unambigA, totalMs: 420 }),
        makeCharRecord({ char: unambigB, hadError: true, totalMs: 900 }),
      ],
      index,
      { hintMode: 'hesitate', now: 1000 },
    )

    // Polyphonic char ignored
    expect(res.nextMap.de).toBeUndefined()
    expect(res.nextMap.di).toBeUndefined()

    // Same unambiguous syllable appearing twice in one article only grants +1 cleanStreak
    expect(res.nextMap.shuang?.attempts).toBe(2)
    expect(res.nextMap.shuang?.cleanStreak).toBe(1)
    expect(getZiranmaSyllableStatus(res.nextMap.shuang)).toBe('learning')

    // Error marks weak and reports final key 'd' (uang)
    expect(getZiranmaSyllableStatus(res.nextMap.chuang)).toBe('weak')
    expect(res.summary.weakSyllables).toEqual(['chuang'])
    expect(res.summary.weakFinalKeys).toEqual(['d'])
  })

  it('selects unmastered syllables without repeats across rounds and scores articles', () => {
    const catalog = buildZiranmaSyllableCatalog(index)
    const zeroPool = getZiranmaPresetSyllables('zrm-zero-initial', catalog)!.items
    expect(zeroPool).toHaveLength(12)

    const rng = (() => {
      let s = 123
      return () => {
        s = (s * 1664525 + 1013904223) % 4294967296
        return s / 4294967296
      }
    })()

    let map: ZiranmaMasteryMap = {}
    const r1 = selectAdaptiveZiranmaSyllables(zeroPool, 6, map, { skipMastered: true, rng })
    expect(r1.items).toHaveLength(6)

    map = mergeZiranmaDirectRecords(
      map,
      r1.items.map(item => ({
        syllable: item.syllable,
        reactionMs: 500,
        wrongCount: 0,
        initialWrongCount: 0,
        finalWrongCount: 0,
        usedHint: false,
      })),
      { alwaysShowHint: false, now: 1000 },
    ).nextMap

    const r2 = selectAdaptiveZiranmaSyllables(zeroPool, 6, map, { skipMastered: true, rng })
    expect(r2.items).toHaveLength(6)
    const r1Set = new Set(r1.items.map(item => item.syllable))
    for (const item of r2.items) {
      expect(r1Set.has(item.syllable)).toBe(false)
    }

    // All mastered -> empty items & allMastered true
    const allMasteredMap = applyManualZiranmaMastery(
      {},
      zeroPool.map(item => item.syllable),
      'mastered',
    )
    const done = selectAdaptiveZiranmaSyllables(zeroPool, 6, allMasteredMap, { skipMastered: true, rng })
    expect(done.allMastered).toBe(true)
    expect(done.items).toEqual([])

    // Article scoring reflects mastered / unmastered counts
    const article = articles[0]!
    const scoreBefore = scoreArticleForZiranma(article.content, index, {})
    expect(scoreBefore.totalSyllables).toBeGreaterThan(0)
    expect(scoreBefore.unmasteredCount).toBe(scoreBefore.totalSyllables)
  })
})
