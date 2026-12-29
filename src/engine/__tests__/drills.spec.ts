import type { DictionaryIndex } from '../dictionary'
import type { ArticleMeta, PinyinEntryTuple, TigerCoreFile } from '../types'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import { buildDictionaryIndex } from '../dictionary'
import {
  DRILL_MASTERY_TARGET,
  isDrillMastered,
  mergeDrillRun,
} from '../progress'
import {
  buildDrillText,
  getNextTigerChunkPresetId,
  getPresetOptions,
  getSpecialDrillCatalog,
  getTigerPresetPool,
  getTigerStageCatalog,
} from '../scheme'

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

describe('special drills & article-only policy', () => {
  it('provides single-char drills only for shape mode and articles only for pinyin mode', () => {
    expect(getSpecialDrillCatalog('shape', index).length).toBeGreaterThanOrEqual(9)
    expect(getSpecialDrillCatalog('pinyin', index)).toEqual([])

    const pinyinOptions = getPresetOptions('pinyin', articles)
    expect(pinyinOptions.length).toBe(articles.length)
    expect(pinyinOptions.every(opt => opt.isArticle)).toBe(true)

    expect(buildDrillText('pinyin', 'freq-100', 30, index, articles).isArticle).toBe(true)
  })

  it('generates Tiger 1/2/3/4-code, collision, and multi-code drills', () => {
    const one = buildDrillText('shape', 'tiger-one', 26, index, articles)
    expect([...one.text]).toHaveLength(26)
    for (const ch of one.text)
      expect(index.tigerByChar.get(ch)?.codes[0]).toHaveLength(1)

    const two = buildDrillText('shape', 'tiger-two', 20, index, articles)
    for (const ch of two.text)
      expect(index.tigerByChar.get(ch)?.codes[0]).toHaveLength(2)

    const three = buildDrillText('shape', 'tiger-three', 20, index, articles)
    for (const ch of three.text)
      expect(index.tigerByChar.get(ch)?.codes[0]).toHaveLength(3)

    const four = buildDrillText('shape', 'tiger-four', 20, index, articles)
    for (const ch of four.text)
      expect(index.tigerByChar.get(ch)?.codes[0]).toHaveLength(4)

    const multi = buildDrillText('shape', 'tiger-multi', 15, index, articles)
    for (const ch of multi.text)
      expect((index.tigerByChar.get(ch)?.codes.length ?? 0)).toBeGreaterThan(1)

    const collision = buildDrillText('shape', 'tiger-collision', 20, index, articles)
    expect([...collision.text].length).toBe(20)
    for (const ch of collision.text) {
      const codes = index.tigerByChar.get(ch)?.codes ?? []
      const hasCollision = codes.some(c => (index.charsByTigerCode.get(c)?.length ?? 0) >= 2)
      expect(hasCollision).toBe(true)
    }
  })
})

describe('tiger top-1500 stages, no-duplicate shuffle & progress', () => {
  it('splits top 1500 into 3 disjoint 500-char stages of 5×100 chunks', () => {
    const stages = getTigerStageCatalog(index)
    expect(stages.map(s => s.id)).toEqual([
      'tiger-front-500',
      'tiger-mid-500',
      'tiger-back-500',
    ])

    const seen = new Set<string>()
    for (const stage of stages) {
      expect(stage.poolSize).toBe(500)
      expect(stage.chunks).toHaveLength(5)
      for (const chunk of stage.chunks) {
        expect(chunk.poolSize).toBe(100)
        expect(chunk.sampleChars).toHaveLength(8)
        for (const [ch] of index.tigerEntries.slice(chunk.start, chunk.end)) {
          expect(seen.has(ch)).toBe(false)
          seen.add(ch)
        }
      }
    }
    expect(seen.size).toBe(1500)
  })

  it('draws unique characters without duplicates within a chunk pass', () => {
    const front1Full = buildDrillText('shape', 'tiger-front-1', 100, index, articles)
    const front1Chars = [...front1Full.text]
    expect(front1Chars).toHaveLength(100)
    expect(new Set(front1Chars).size).toBe(100)
    const expectedFront1 = new Set(index.tigerEntries.slice(0, 100).map(item => item[0]))
    expect(new Set(front1Chars)).toEqual(expectedFront1)

    const front1Half = buildDrillText('shape', 'tiger-front-1', 50, index, articles)
    const halfChars = [...front1Half.text]
    expect(halfChars).toHaveLength(50)
    expect(new Set(halfChars).size).toBe(50)
    for (const ch of halfChars)
      expect(expectedFront1.has(ch)).toBe(true)

    const mid1Set = new Set(index.tigerEntries.slice(500, 600).map(item => item[0]))
    const mid1 = [
      ...buildDrillText('shape', 'tiger-mid-1', 100, index, articles).text,
    ]
    expect(new Set(mid1)).toEqual(mid1Set)

    const back5Set = new Set(index.tigerEntries.slice(1400, 1500).map(item => item[0]))
    const back5 = [
      ...buildDrillText('shape', 'tiger-back-5', 100, index, articles).text,
    ]
    expect(new Set(back5)).toEqual(back5Set)

    const mid500Set = new Set(index.tigerEntries.slice(500, 1000).map(item => item[0]))
    const mid500 = [
      ...buildDrillText('shape', 'tiger-mid-500', 100, index, articles).text,
    ]
    expect(mid500).toHaveLength(100)
    expect(new Set(mid500).size).toBe(100)
    for (const ch of mid500)
      expect(mid500Set.has(ch)).toBe(true)
  })

  it('progresses cleanly across chunks, 500-char merges, and smooth large-pool tiers', () => {
    expect(getNextTigerChunkPresetId('tiger-front-1')?.id).toBe('tiger-front-2')
    expect(getNextTigerChunkPresetId('tiger-front-5')?.id).toBe('tiger-front-500')
    expect(getNextTigerChunkPresetId('tiger-front-500')?.id).toBe('tiger-mid-1')
    expect(getNextTigerChunkPresetId('tiger-back-5')?.id).toBe('tiger-back-500')
    expect(getNextTigerChunkPresetId('tiger-back-500')?.id).toBe('freq-1500')
    expect(getNextTigerChunkPresetId('freq-1500')?.id).toBe('freq-3500')
    expect(getNextTigerChunkPresetId('freq-3500')?.id).toBe('freq-5000')
    expect(getNextTigerChunkPresetId('freq-5000')?.id).toBe('freq-6500')
    expect(getNextTigerChunkPresetId('freq-6500')).toBeNull()
  })

  it('exposes smooth large-pool tiers and keeps freq-3000 backward compatible', () => {
    const advancedCards = getSpecialDrillCatalog('shape', index).filter(c => c.section === 'advanced')
    expect(advancedCards.map(c => c.id)).toEqual([
      'freq-1500',
      'freq-3500',
      'freq-5000',
      'freq-6500',
    ])
    expect(advancedCards.map(c => c.poolSize)).toEqual([
      1500,
      3500,
      5000,
      6500,
    ])

    const largePoolOptions = getPresetOptions('shape', articles).filter(o => o.group === '大词池综合')
    expect(largePoolOptions.map(o => o.id)).toEqual([
      'freq-1500',
      'freq-3500',
      'freq-5000',
      'freq-6500',
    ])

    expect(getTigerPresetPool('freq-3000', index)?.pool).toHaveLength(3000)
  })

  it('merges drill progress records and evaluates mastery target', () => {
    const first = mergeDrillRun(undefined, {
      presetId: 'tiger-front-1',
      cpm: 28,
      accuracy: 94.5,
      completedCount: 50,
      isFullPack: false,
      now: 1000,
    })
    expect(first.isNewBestCpm).toBe(false)
    expect(first.next).toEqual({
      presetId: 'tiger-front-1',
      runs: 1,
      fullPackRuns: 0,
      totalChars: 50,
      bestCpm: 28,
      bestAccuracy: 94.5,
      lastCpm: 28,
      lastAccuracy: 94.5,
      lastPracticedAt: 1000,
    })
    expect(isDrillMastered(first.next)).toBe(false)

    const second = mergeDrillRun(first.next, {
      presetId: 'tiger-front-1',
      cpm: DRILL_MASTERY_TARGET.minCpm,
      accuracy: DRILL_MASTERY_TARGET.minAccuracy,
      completedCount: 100,
      isFullPack: true,
      now: 2000,
    })
    expect(second.isNewBestCpm).toBe(true)
    expect(second.next.runs).toBe(2)
    expect(second.next.fullPackRuns).toBe(1)
    expect(second.next.totalChars).toBe(150)
    expect(second.next.bestCpm).toBe(DRILL_MASTERY_TARGET.minCpm)
    expect(second.next.bestAccuracy).toBe(DRILL_MASTERY_TARGET.minAccuracy)
    expect(isDrillMastered(second.next)).toBe(true)
  })
})
