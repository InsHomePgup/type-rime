import type {
  ArticleItem,
  DictMeta,
  PinyinEntryTuple,
  TigerCoreFile,
  TigerEntryTuple,
  TigerSymbolEntry,
} from './types.ts'
import { pinyinToZiranma } from './ziranma.ts'

export interface PinyinRecord {
  pinyins: string[]
  weight: number
}

export interface TigerRecord {
  codes: string[]
  weight: number
  roots: string
  fullCode: string
}

export interface DictionaryIndex {
  pinyinEntries: PinyinEntryTuple[]
  pinyinByChar: Map<string, PinyinRecord>
  charsByQuanpin: Map<string, string[]>
  charsByZiranma: Map<string, string[]>
  tigerEntries: TigerEntryTuple[]
  tigerByChar: Map<string, TigerRecord>
  charsByTigerCode: Map<string, string[]>
  tigerFastSymbols: TigerSymbolEntry[]
  tigerOneKeyChars: string[]
}

export interface LoadedCoreData {
  index: DictionaryIndex
  articles: ArticleItem[]
  meta: DictMeta
}

function appendUniqueSorted(
  map: Map<string, Array<{ char: string, weight: number }>>,
  code: string,
  char: string,
  weight: number,
): void {
  let list = map.get(code)
  if (!list) {
    list = []
    map.set(code, list)
  }
  const existing = list.find(item => item.char === char)
  if (existing) {
    if (weight > existing.weight)
      existing.weight = weight
    return
  }
  list.push({ char, weight })
}

function finalizeSortedMap(
  raw: Map<string, Array<{ char: string, weight: number }>>,
): Map<string, string[]> {
  const result = new Map<string, string[]>()
  for (const [code, list] of raw.entries()) {
    list.sort((a, b) => b.weight - a.weight)
    result.set(code, list.map(item => item.char))
  }
  return result
}

export function buildDictionaryIndex(
  pinyinEntries: PinyinEntryTuple[],
  tigerCore: TigerCoreFile,
): DictionaryIndex {
  const pinyinByChar = new Map<string, PinyinRecord>()
  const rawQuanpin = new Map<string, Array<{ char: string, weight: number }>>()
  const rawZiranma = new Map<string, Array<{ char: string, weight: number }>>()

  for (const [char, pinyins, weight] of pinyinEntries) {
    pinyinByChar.set(char, { pinyins, weight })
    for (const py of pinyins) {
      appendUniqueSorted(rawQuanpin, py, char, weight)
      const zrm = pinyinToZiranma(py)
      for (const code of zrm.accepted)
        appendUniqueSorted(rawZiranma, code, char, weight)
    }
  }

  const tigerByChar = new Map<string, TigerRecord>()
  const rawTiger = new Map<string, Array<{ char: string, weight: number }>>()
  const oneKeyCandidates: Array<{ char: string, weight: number }> = []

  for (const [char, codes, weight, roots, fullCode] of tigerCore.entries) {
    tigerByChar.set(char, { codes, weight, roots, fullCode })
    for (const code of codes) {
      appendUniqueSorted(rawTiger, code, char, weight)
    }
    if (codes.some(code => code.length === 1)) {
      oneKeyCandidates.push({ char, weight })
    }
  }

  for (const item of tigerCore.fastSymbols) {
    appendUniqueSorted(rawTiger, item.code, item.symbol, 1)
  }

  oneKeyCandidates.sort((a, b) => b.weight - a.weight)

  return {
    pinyinEntries,
    pinyinByChar,
    charsByQuanpin: finalizeSortedMap(rawQuanpin),
    charsByZiranma: finalizeSortedMap(rawZiranma),
    tigerEntries: tigerCore.entries,
    tigerByChar,
    charsByTigerCode: finalizeSortedMap(rawTiger),
    tigerFastSymbols: tigerCore.fastSymbols,
    tigerOneKeyChars: oneKeyCandidates.map(item => item.char),
  }
}

let cachedCorePromise: Promise<LoadedCoreData> | null = null

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url)
  if (!res.ok)
    throw new Error(`加载词库失败 (${res.status}): ${url}`)
  return await res.json() as T
}

export function loadCoreDictionary(): Promise<LoadedCoreData> {
  if (!cachedCorePromise) {
    cachedCorePromise = Promise.all([
      fetchJson<PinyinEntryTuple[]>('/data/pinyin-core.json'),
      fetchJson<TigerCoreFile>('/data/tiger-core.json'),
      fetchJson<ArticleItem[]>('/data/articles.json'),
      fetchJson<DictMeta>('/data/meta.json'),
    ]).then(([pinyinEntries, tigerCore, articles, meta]) => ({
      index: buildDictionaryIndex(pinyinEntries, tigerCore),
      articles,
      meta,
    })).catch((err) => {
      cachedCorePromise = null
      throw err
    })
  }
  return cachedCorePromise
}
