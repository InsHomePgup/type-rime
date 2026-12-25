import type { DictionaryIndex } from '../dictionary'
import type { ArticleItem, PinyinEntryTuple, TigerCoreFile } from '../types'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import { buildDictionaryIndex } from '../dictionary'
import {
  buildTigerRootsDeck,
  buildTigerSymbolsDeck,
  buildZiranmaFinalsDeck,
  createFlashcardSession,
} from '../flashcard'
import { buildDrillText, getSpecialDrillCatalog } from '../scheme'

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

describe('special drills & catalogs', () => {
  it('builds valid catalogs for all 3 schemes', () => {
    expect(getSpecialDrillCatalog('tiger', index).length).toBeGreaterThanOrEqual(9)
    expect(getSpecialDrillCatalog('ziranma', index).length).toBeGreaterThanOrEqual(6)
    expect(getSpecialDrillCatalog('quanpin', index).length).toBeGreaterThanOrEqual(6)
  })

  it('generates Tiger 1/2/3/4-code, collision, and multi-code drills', () => {
    const one = buildDrillText('tiger', 'tiger-one', 26, index, articles)
    expect([...one.text]).toHaveLength(26)
    for (const ch of one.text)
      expect(index.tigerByChar.get(ch)?.codes[0]).toHaveLength(1)

    const two = buildDrillText('tiger', 'tiger-two', 20, index, articles)
    for (const ch of two.text)
      expect(index.tigerByChar.get(ch)?.codes[0]).toHaveLength(2)

    const three = buildDrillText('tiger', 'tiger-three', 20, index, articles)
    for (const ch of three.text)
      expect(index.tigerByChar.get(ch)?.codes[0]).toHaveLength(3)

    const four = buildDrillText('tiger', 'tiger-four', 20, index, articles)
    for (const ch of four.text)
      expect(index.tigerByChar.get(ch)?.codes[0]).toHaveLength(4)

    const multi = buildDrillText('tiger', 'tiger-multi', 15, index, articles)
    for (const ch of multi.text)
      expect((index.tigerByChar.get(ch)?.codes.length ?? 0)).toBeGreaterThan(1)

    const collision = buildDrillText('tiger', 'tiger-collision', 20, index, articles)
    expect([...collision.text].length).toBe(20)
    for (const ch of collision.text) {
      const codes = index.tigerByChar.get(ch)?.codes ?? []
      const hasCollision = codes.some(c => (index.charsByTigerCode.get(c)?.length ?? 0) >= 2)
      expect(hasCollision).toBe(true)
    }
  })

  it('generates Ziranma and Quanpin special drill pools accurately', () => {
    const zero = buildDrillText('ziranma', 'zrm-zero-initial', 20, index, articles)
    for (const ch of zero.text) {
      const pys = index.pinyinByChar.get(ch)?.pinyins ?? []
      expect(pys.some(p => /^[aoe]/.test(p))).toBe(true)
    }

    const shchzh = buildDrillText('ziranma', 'zrm-shchzh', 20, index, articles)
    for (const ch of shchzh.text) {
      const pys = index.pinyinByChar.get(ch)?.pinyins ?? []
      expect(pys.some(p => /^(?:zh|ch|sh)/.test(p))).toBe(true)
    }

    const nasal = buildDrillText('quanpin', 'qp-nasal', 20, index, articles)
    for (const ch of nasal.text) {
      const pys = index.pinyinByChar.get(ch)?.pinyins ?? []
      expect(pys.some(p => /(?:in|ing|en|eng)$/.test(p))).toBe(true)
    }
  })
})

describe('flashcard decks & session', () => {
  it('filters Tiger roots deck by keyboard scope', () => {
    const all = buildTigerRootsDeck('all')
    expect(new Set(all.map(c => c.expectedCode)).size).toBe(26)

    const left = buildTigerRootsDeck('left')
    const leftSet = new Set('qwertasdfgzxcvb'.split(''))
    expect(left.length).toBeGreaterThan(0)
    for (const card of left)
      expect(leftSet.has(card.expectedCode)).toBe(true)
  })

  it('builds Ziranma finals decks', () => {
    const all = buildZiranmaFinalsDeck('all')
    const hard = buildZiranmaFinalsDeck('hard')
    expect(all.length).toBeGreaterThan(hard.length)
    expect(hard.some(c => c.prompt === 'zh-' && c.expectedCode === 'v')).toBe(true)
  })

  it('handles 1-key and 2-key Tiger fast symbols in flashcard session', () => {
    const deck = buildTigerSymbolsDeck([
      { symbol: '；', code: ';' },
      { symbol: '？', code: ';w' },
    ])
    const session = createFlashcardSession(deck)

    for (let i = 0; i < 2; i++) {
      const current = session.getSnapshot().currentItem!
      if (current.expectedCode === ';') {
        session.handleKey('x', 100) // wrong attempt
        const res = session.handleKey(';', 200)
        expect(res.event === 'correct' || res.event === 'finish').toBe(true)
      }
      else {
        expect(session.handleKey(';', 300).event).toBe('compose')
        const res = session.handleKey('w', 400)
        expect(res.event === 'correct' || res.event === 'finish').toBe(true)
      }
    }

    const snap = session.getSnapshot()
    expect(snap.isFinished).toBe(true)
    expect(snap.weakItems.length).toBeGreaterThanOrEqual(1)
  })
})
