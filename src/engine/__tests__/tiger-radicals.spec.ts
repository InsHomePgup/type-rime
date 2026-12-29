import type { TigerRadicalsFile } from '../types'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import {
  applyManualRadicalMastery,
  buildDisplayExamples,
  getRadicalChunks,
  getRadicalGroupPool,
  getRadicalStatus,
  highlightRootSegments,
  isRadicalMastered,
  mergeRadicalAttempts,
  selectAdaptiveRadicalQueue,
  toDrillItems,
} from '../tiger-radicals'

const dataDir = path.resolve(import.meta.dirname, '../../../public/data')

let radicals: TigerRadicalsFile

beforeAll(async () => {
  const raw = await readFile(path.join(dataDir, 'tiger-radicals.json'), 'utf8')
  radicals = JSON.parse(raw) as TigerRadicalsFile
})

describe('tiger radicals static DB & practice engine', () => {
  it('validates generated tiger-radicals.json integrity', () => {
    expect(radicals.mainCount).toBe(241)
    expect(radicals.entries).toHaveLength(241)
    expect(radicals.variantCount).toBeGreaterThan(80)

    const keys = new Set<string>()
    const mainPua: string[] = []
    const variantPua: string[] = []

    for (const entry of radicals.entries) {
      expect(entry.code).toMatch(/^[a-z]{2}$/)
      expect(entry.mainKey).toBe(entry.code[0])
      expect(entry.subKey).toBe(entry.code[1])
      expect(entry.examples.length).toBeGreaterThanOrEqual(1)
      keys.add(entry.mainKey)

      const cp = entry.glyph.codePointAt(0) ?? 0
      if (cp >= 0xE000 && cp <= 0xF8FF)
        mainPua.push(entry.glyph)

      for (const v of entry.variants) {
        expect(v.code).toMatch(/^[a-z]{2}$/)
        expect(v.mainKey).toBe(v.code[0])
        expect(v.subKey).toBe(v.code[1])
        expect(v.parentId).toBe(entry.id)
        expect(v.parentGlyph).toBe(entry.glyph)
        const vcp = v.glyph.codePointAt(0) ?? 0
        if (vcp >= 0xE000 && vcp <= 0xF8FF)
          variantPua.push(v.glyph)
      }
    }

    expect(keys.size).toBe(26)
    expect(mainPua).toEqual(['\uE479'])
    expect(variantPua).toEqual([])

    // Verify shared-code variants attach to exact parent main root
    const findParent = (glyph: string): string | undefined => {
      for (const e of radicals.entries) {
        if (e.variants.some(v => v.glyph === glyph))
          return e.glyph
      }
      return undefined
    }
    expect(findParent('氵')).toBe('水')
    expect(findParent('龴')).toBe('厶')
    expect(findParent('钅')).toBe('金')
    expect(findParent('⺋')).toBe('卩')
  })

  it('chunks 241 main roots into 10 contiguous slices and resolves pools', () => {
    const chunks = getRadicalChunks(radicals.entries.length)
    expect(chunks).toHaveLength(10)
    expect(chunks[0]?.start).toBe(0)
    expect(chunks[0]?.end).toBe(25)
    expect(chunks[9]?.start).toBe(225)
    expect(chunks[9]?.end).toBe(241)

    const mainPool = getRadicalGroupPool('rad-1', radicals.entries, 'main', {})
    expect(mainPool.items).toHaveLength(25)
    expect(mainPool.items.every(i => !i.isVariant)).toBe(true)

    const allScopePool = getRadicalGroupPool('rad-1', radicals.entries, 'all', {})
    expect(allScopePool.items.length).toBeGreaterThan(25)

    const keyUPool = getRadicalGroupPool('key:u', radicals.entries, 'main', {})
    expect(keyUPool.items.length).toBeGreaterThan(0)
    expect(keyUPool.items.every(i => i.mainKey === 'u')).toBe(true)

    const fullAllPool = getRadicalGroupPool('rad-all', radicals.entries, 'all', {})
    expect(fullAllPool.items).toHaveLength(radicals.mainCount + radicals.variantCount)
  })

  it('enforces strict one-shot mastery and demotes auto/manual mastered on error or hint', () => {
    const sample = toDrillItems(radicals.entries.slice(0, 2), 'main')
    const first = sample[0]!
    const second = sample[1]!

    // Two clean fast hits -> mastered
    let map = mergeRadicalAttempts({}, [
      {
        id: first.id,
        glyph: first.glyph,
        code: first.code,
        elapsedMs: 600,
        hadError: false,
        usedHint: false,
      },
      {
        id: first.id,
        glyph: first.glyph,
        code: first.code,
        elapsedMs: 700,
        hadError: false,
        usedHint: false,
      },
    ], { now: 1000 }).nextMap
    expect(getRadicalStatus(map[first.id])).toBe('mastered')
    expect(isRadicalMastered(map[first.id])).toBe(true)

    // Any error resets streak and demotes to weak
    const errRes = mergeRadicalAttempts(map, [
      {
        id: first.id,
        glyph: first.glyph,
        code: first.code,
        elapsedMs: 600,
        hadError: true,
        usedHint: false,
      },
    ], { now: 2000 })
    map = errRes.nextMap
    expect(getRadicalStatus(map[first.id])).toBe('weak')
    expect(map[first.id]?.cleanStreak).toBe(0)
    expect(map[first.id]?.weakCount).toBe(1)
    expect(errRes.summary.demoted).toEqual([first.id])

    // Hint usage resets streak and marks weak
    map = mergeRadicalAttempts(map, [
      {
        id: second.id,
        glyph: second.glyph,
        code: second.code,
        elapsedMs: 800,
        hadError: false,
        usedHint: true,
      },
    ], { now: 3000 }).nextMap
    expect(getRadicalStatus(map[second.id])).toBe('weak')

    // Manual mastered demoted on error
    map = applyManualRadicalMastery(map, [second.id], 'mastered', 4000)
    expect(isRadicalMastered(map[second.id])).toBe(true)
    const manualDemote = mergeRadicalAttempts(map, [
      {
        id: second.id,
        glyph: second.glyph,
        code: second.code,
        elapsedMs: 500,
        hadError: true,
        usedHint: false,
      },
    ], { now: 5000 })
    expect(getRadicalStatus(manualDemote.nextMap[second.id])).toBe('weak')
    expect(manualDemote.summary.demoted).toEqual([second.id])
  })

  it('prioritizes weak > unseen > learning and skips mastered items', () => {
    const items = toDrillItems(radicals.entries.slice(0, 5), 'main')
    const [a, b, c, d, e] = items
    let map = applyManualRadicalMastery({}, [a!.id, b!.id], 'mastered')
    map = mergeRadicalAttempts(map, [
      {
        id: c!.id,
        glyph: c!.glyph,
        code: c!.code,
        elapsedMs: 500,
        hadError: true,
        usedHint: false,
      },
      {
        id: d!.id,
        glyph: d!.glyph,
        code: d!.code,
        elapsedMs: 500,
        hadError: false,
        usedHint: false,
      },
    ]).nextMap

    // c=weak, e=unseen, d=learning; asking for 2 should pick c and e
    const picked = selectAdaptiveRadicalQueue(items, 2, map, {
      skipMastered: true,
      rng: () => 0.1,
    })
    const pickedIds = new Set(picked.items.map(i => i.id))
    expect(pickedIds).toEqual(new Set([c!.id, e!.id]))
    expect(picked.stats.mastered).toBe(2)
    expect(picked.stats.remaining).toBe(3)
    expect(picked.allMastered).toBe(false)
  })

  it('highlights matching radical glyphs inside example breakdowns', () => {
    expect(highlightRootSegments('白勹丶', '白')).toEqual([
      { text: '白', match: true },
      { text: '勹', match: false },
      { text: '丶', match: false },
    ])
    expect(highlightRootSegments('没氵', '水', ['氵'])).toEqual([
      { text: '没', match: false },
      { text: '氵', match: true },
    ])
  })

  it('builds balanced main + variant example previews and supports click-to-focus filtering', () => {
    const items = toDrillItems(radicals.entries, 'main')
    const water = items.find(i => i.glyph === '水')!
    expect(water).toBeTruthy()
    expect(water.variantPreviews.map(v => v.glyph)).toEqual(expect.arrayContaining(['氵', '氺']))

    const mixed = buildDisplayExamples(water, null, 4)
    expect(mixed).toHaveLength(4)
    expect(new Set(mixed.map(e => e.char)).size).toBe(4)
    expect(mixed.some(e => !e.isVariantExample && e.sourceGlyph === '水')).toBe(true)
    expect(mixed.some(e => e.isVariantExample && e.sourceGlyph === '氵')).toBe(true)
    expect(mixed.some(e => e.isVariantExample && e.sourceGlyph === '氺')).toBe(true)

    const onlySanDianShui = buildDisplayExamples(water, '氵', 4)
    expect(onlySanDianShui.length).toBeGreaterThan(0)
    expect(onlySanDianShui.every(e => e.isVariantExample && e.sourceGlyph === '氵')).toBe(true)

    const onlyMainWater = buildDisplayExamples(water, '水', 4)
    expect(onlyMainWater.length).toBeGreaterThan(0)
    expect(onlyMainWater.every(e => !e.isVariantExample && e.sourceGlyph === '水')).toBe(true)

    const white = items.find(i => i.glyph === '白')!
    expect(white.variantPreviews).toHaveLength(0)
    const whiteEx = buildDisplayExamples(white, null, 4)
    expect(whiteEx.length).toBeGreaterThan(0)
    expect(whiteEx.every(e => !e.isVariantExample && e.sourceGlyph === '白')).toBe(true)
  })
})
