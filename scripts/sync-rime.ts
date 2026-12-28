import type {
  ArticleItem,
  DictMeta,
  PinyinEntryTuple,
  TigerCoreFile,
  TigerEntryTuple,
  TigerSymbolEntry,
} from '../src/engine/types.ts'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import process from 'node:process'
import { SEED_ARTICLES } from './articles-seed.ts'

function resolveRimeDir(): string {
  const args = process.argv.slice(2)
  const flagIdx = args.indexOf('--rime-dir')
  if (flagIdx !== -1 && args[flagIdx + 1])
    return path.resolve(args[flagIdx + 1]!)
  if (process.env.RIME_DIR)
    return path.resolve(process.env.RIME_DIR)
  return path.resolve(import.meta.dirname, '../../MyRimeConfig/rime')
}

function extractYamlVersion(text: string): string {
  const match = text.match(/^version:\s*["']?([^"'\r\n]+)["']?/m)
  return match?.[1]?.trim() ?? 'unknown'
}

function parseDictBody(text: string): string[] {
  const lines = text.split(/\r?\n/)
  let inBody = false
  const body: string[] = []
  for (const raw of lines) {
    const line = raw.trim()
    if (!inBody) {
      if (line === '...')
        inBody = true
      continue
    }
    if (!line || line.startsWith('#'))
      continue
    body.push(raw.replace(/\r$/, ''))
  }
  return body
}

function parse8105(text: string): { entries: PinyinEntryTuple[], version: string } {
  const version = extractYamlVersion(text)
  const map = new Map<string, { readings: Map<string, number>, maxWeight: number }>()

  for (const line of parseDictBody(text)) {
    const parts = line.split('\t')
    const char = parts[0]?.trim()
    const py = parts[1]?.trim().toLowerCase()
    const weight = Number.parseInt(parts[2] ?? '0', 10) || 0
    if (!char || !py)
      continue

    let record = map.get(char)
    if (!record) {
      record = {
        readings: new Map(),
        maxWeight: 0,
      }
      map.set(char, record)
    }
    const prev = record.readings.get(py) ?? -1
    if (weight > prev)
      record.readings.set(py, weight)
    if (weight > record.maxWeight)
      record.maxWeight = weight
  }

  const entries: PinyinEntryTuple[] = []
  for (const [char, record] of map.entries()) {
    const pinyins = [
      ...record.readings.entries(),
    ]
      .sort((a, b) => b[1] - a[1])
      .map(([py]) => py)
    entries.push([char, pinyins, record.maxWeight])
  }

  entries.sort((a, b) => b[2] - a[2])
  return { entries, version }
}

function parseCore2022(text: string): { chars: Set<string>, version: string } {
  const version = extractYamlVersion(text)
  const chars = new Set<string>()
  for (const line of parseDictBody(text)) {
    const char = line.split('\t')[0]?.trim()
    if (char)
      chars.add(char)
  }
  return { chars, version }
}

function parseHuCf(text: string): Map<string, { roots: string, fullCode: string }> {
  const map = new Map<string, { roots: string, fullCode: string }>()
  for (const raw of text.split(/\r?\n/)) {
    if (!raw)
      continue
    const tabIdx = raw.indexOf('\t')
    if (tabIdx === -1)
      continue
    const char = raw.slice(0, tabIdx)
    const info = raw.slice(tabIdx + 1)
    const match = info.match(/〔(.+?)&nbsp;·&nbsp;([a-z]+)〕/)
    if (match) {
      map.set(char, { roots: match[1]!, fullCode: match[2]! })
    }
    else {
      const clean = info.replaceAll('&nbsp;', ' ').replace(/^〔|〕$/g, '').trim()
      const sep = clean.split('·').map(s => s.trim())
      map.set(char, { roots: sep[0] ?? clean, fullCode: sep[1] ?? '' })
    }
  }
  return map
}

function parseTigerFastSymbols(text: string): TigerSymbolEntry[] {
  const symbols: TigerSymbolEntry[] = []
  let inSymbolSection = false
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (line.includes('标点符号 快符')) {
      inSymbolSection = true
      continue
    }
    if (inSymbolSection && line.includes('#----------其他符号'))
      break
    if (!inSymbolSection)
      continue

    // 快符行通常是注释示例，如：#？\t;w
    const stripped = line.replace(/^#\s*/, '')
    const parts = stripped.split('\t')
    if (parts.length >= 2) {
      const symbol = parts[0]?.trim()
      const code = parts[1]?.trim()
      if (symbol && code && code.startsWith(';'))
        symbols.push({ symbol, code })
    }
  }
  return symbols
}

function parseTigerDict(
  text: string,
  cfMap: Map<string, { roots: string, fullCode: string }>,
  coreSet: Set<string>,
): {
  coreEntries: TigerEntryTuple[]
  fullEntries: TigerEntryTuple[]
  version: string
  multiCodeCount: number
  coreCollisionGroups: number
} {
  const version = extractYamlVersion(text)
  const byChar = new Map<string, { codes: Map<string, number>, maxWeight: number }>()
  const coreByCode = new Map<string, Set<string>>()

  for (const line of parseDictBody(text)) {
    const parts = line.split('\t')
    const char = parts[0]?.trim()
    const code = parts[1]?.trim()
    const weight = Number.parseInt(parts[2] ?? '0', 10) || 0
    if (!char || !code)
      continue

    let record = byChar.get(char)
    if (!record) {
      record = {
        codes: new Map(),
        maxWeight: 0,
      }
      byChar.set(char, record)
    }
    const prev = record.codes.get(code) ?? -1
    if (weight > prev)
      record.codes.set(code, weight)
    if (weight > record.maxWeight)
      record.maxWeight = weight

    if (coreSet.has(char)) {
      let charsForCode = coreByCode.get(code)
      if (!charsForCode) {
        charsForCode = new Set()
        coreByCode.set(code, charsForCode)
      }
      charsForCode.add(char)
    }
  }

  let multiCodeCount = 0
  const fullEntries: TigerEntryTuple[] = []
  const coreEntries: TigerEntryTuple[] = []

  for (const [char, record] of byChar.entries()) {
    const codes = [
      ...record.codes.entries(),
    ]
      .sort((a, b) => b[1] - a[1] || a[0].length - b[0].length)
      .map(([c]) => c)
    if (codes.length > 1)
      multiCodeCount++

    const cf = cfMap.get(char)
    const entry: TigerEntryTuple = [
      char,
      codes,
      record.maxWeight,
      cf?.roots ?? '',
      cf?.fullCode ?? '',
    ]
    fullEntries.push(entry)
    if (coreSet.has(char))
      coreEntries.push(entry)
  }

  fullEntries.sort((a, b) => b[2] - a[2])
  coreEntries.sort((a, b) => b[2] - a[2])

  let coreCollisionGroups = 0
  for (const set of coreByCode.values()) {
    if (set.size > 1)
      coreCollisionGroups++
  }

  return {
    coreEntries,
    fullEntries,
    version,
    multiCodeCount,
    coreCollisionGroups,
  }
}

async function loadMergedArticles(): Promise<ArticleItem[]> {
  let classics: ArticleItem[] = []
  try {
    const raw = await readFile(path.resolve(import.meta.dirname, './classics-corpus.json'), 'utf8')
    classics = JSON.parse(raw) as ArticleItem[]
  }
  catch {
    classics = []
  }

  const seen = new Set<string>()
  const merged: ArticleItem[] = []
  for (const item of [
    ...classics,
    ...SEED_ARTICLES,
  ]) {
    if (seen.has(item.id))
      continue
    seen.add(item.id)
    merged.push(item)
  }
  return merged
}

async function main(): Promise<void> {
  const rimeDir = resolveRimeDir()
  const outDir = path.resolve(import.meta.dirname, '../public/data')
  await mkdir(outDir, { recursive: true })

  const [
    dict8105Text,
    core2022Text,
    huCfText,
    tigerDictText,
    tigerExtText,
    articles,
  ] = await Promise.all([
    readFile(path.join(rimeDir, 'cn_dicts/8105.dict.yaml'), 'utf8'),
    readFile(path.join(rimeDir, 'core2022.dict.yaml'), 'utf8'),
    readFile(path.join(rimeDir, 'opencc/hu_cf.txt'), 'utf8'),
    readFile(path.join(rimeDir, 'tiger.dict.yaml'), 'utf8'),
    readFile(path.join(rimeDir, 'tiger.extended.dict.yaml'), 'utf8'),
    loadMergedArticles(),
  ])

  const pinyin = parse8105(dict8105Text)
  const core2022 = parseCore2022(core2022Text)
  const cfMap = parseHuCf(huCfText)
  const fastSymbols = parseTigerFastSymbols(tigerExtText)
  const tiger = parseTigerDict(tigerDictText, cfMap, core2022.chars)

  const tigerCoreFile: TigerCoreFile = {
    entries: tiger.coreEntries,
    fastSymbols,
  }

  const meta: DictMeta = {
    generatedAt: new Date().toISOString(),
    rimeSource: `${path.basename(path.dirname(rimeDir))}/${path.basename(rimeDir)}`,
    versions: {
      pinyin: pinyin.version,
      tiger: tiger.version,
      core2022: core2022.version,
    },
    counts: {
      pinyinChars: pinyin.entries.length,
      tigerCoreChars: tiger.coreEntries.length,
      tigerFullChars: tiger.fullEntries.length,
      tigerMultiCodeChars: tiger.multiCodeCount,
      tigerCollisionGroups: tiger.coreCollisionGroups,
      tigerFastSymbols: fastSymbols.length,
      articles: articles.length,
    },
  }

  await Promise.all([
    writeFile(path.join(outDir, 'pinyin-core.json'), JSON.stringify(pinyin.entries)),
    writeFile(path.join(outDir, 'tiger-core.json'), JSON.stringify(tigerCoreFile)),
    writeFile(path.join(outDir, 'tiger-full.json'), JSON.stringify(tiger.fullEntries)),
    writeFile(path.join(outDir, 'articles.json'), JSON.stringify(articles, null, 2)),
    writeFile(path.join(outDir, 'meta.json'), JSON.stringify(meta, null, 2)),
  ])

  console.log('✓ Synced Rime static DB from:', rimeDir)
  console.log('  - pinyin-core.json:', meta.counts.pinyinChars, 'chars')
  console.log('  - tiger-core.json:', meta.counts.tigerCoreChars, 'chars,', meta.counts.tigerFastSymbols, 'fast symbols,', meta.counts.tigerCollisionGroups, 'collision groups')
  console.log('  - tiger-full.json:', meta.counts.tigerFullChars, 'chars,', meta.counts.tigerMultiCodeChars, 'multi-code chars')
  console.log('  - articles.json:', meta.counts.articles, 'articles')
}

main().catch((err) => {
  console.error('Failed to sync Rime data:', err)
  process.exit(1)
})
