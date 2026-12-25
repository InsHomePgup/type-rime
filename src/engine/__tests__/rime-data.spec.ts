import type { DictMeta, PinyinEntryTuple, TigerCoreFile, TigerEntryTuple } from '../types'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const dataDir = path.resolve(import.meta.dirname, '../../../public/data')

async function readJson<T>(file: string): Promise<T> {
  const raw = await readFile(path.join(dataDir, file), 'utf8')
  return JSON.parse(raw) as T
}

describe('generated Rime static database', () => {
  it('contains valid metadata counts', async () => {
    const meta = await readJson<DictMeta>('meta.json')
    expect(meta.counts.pinyinChars).toBeGreaterThan(8000)
    expect(meta.counts.tigerCoreChars).toBeGreaterThan(9700)
    expect(meta.counts.tigerFullChars).toBeGreaterThan(99000)
    expect(meta.counts.tigerCollisionGroups).toBeGreaterThan(200)
    expect(meta.counts.tigerFastSymbols).toBeGreaterThan(20)
    expect(meta.counts.articles).toBeGreaterThanOrEqual(8)
  })

  it('preserves Tiger shortest codes, full codes, and fault-tolerant multi-codes', async () => {
    const core = await readJson<TigerCoreFile>('tiger-core.json')
    const byChar = new Map(core.entries.map(item => [item[0], item]))

    expect(byChar.get('的')?.[1]).toEqual(['u'])
    expect(byChar.get('的')?.[4]).toBe('unid')

    expect(byChar.get('一')?.[1]).toEqual(['f'])
    expect(byChar.get('一')?.[4]).toBe('fi')

    expect(byChar.get('好')?.[1]).toEqual(['bh'])
    expect(byChar.get('好')?.[4]).toBe('bhi')

    expect(byChar.get('想')?.[1]).toEqual(['eqh'])
    expect(byChar.get('想')?.[4]).toBe('eqhx')

    expect(byChar.get('燕')?.[1]).toEqual(['ldac', 'ladc'])
    expect(core.fastSymbols.some(s => s.code === ';w' && s.symbol === '？')).toBe(true)
  })

  it('preserves full Tiger dictionary entries', async () => {
    const full = await readJson<TigerEntryTuple[]>('tiger-full.json')
    expect(full.length).toBeGreaterThan(99000)
  })

  it('preserves Quanpin readings including multi-pronunciation and lve', async () => {
    const pinyin = await readJson<PinyinEntryTuple[]>('pinyin-core.json')
    const byChar = new Map(pinyin.map(item => [item[0], item]))

    expect(byChar.get('的')?.[1]).toContain('de')
    expect(byChar.get('中')?.[1]).toContain('zhong')
    expect(byChar.get('长')?.[1]).toEqual(expect.arrayContaining(['chang', 'zhang']))
    expect(byChar.get('略')?.[1]).toContain('lve')
  })
})
