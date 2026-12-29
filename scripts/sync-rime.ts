import type {
  ArticleItem,
  ArticleMeta,
  DictMeta,
  PinyinEntryTuple,
  TigerCoreFile,
  TigerEntryTuple,
  TigerRadicalEntry,
  TigerRadicalExample,
  TigerRadicalsFile,
  TigerRadicalVariant,
} from '../src/engine/types.ts'
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import process from 'node:process'
import { splitArticleIntoSegments } from '../src/engine/articles.ts'
import { SEED_ARTICLES } from './articles-seed.ts'
import {
  TIGER_MAIN_ROOTS,
  TIGER_RADICAL_NOTES,
  TIGER_SHARED_CODE_VARIANT_PARENT,
  TIGER_VARIANT_ROOTS,
} from './tiger-radicals-seed.ts'

const CATEGORY_CHUNK_MAP: Record<string, string> = {
  近现代散文: 'modern-prose',
  近现代小说: 'modern-fiction',
  经典古诗: 'classic-poetry',
  古文名篇: 'classic-prose',
  现代随笔: 'modern-essays',
}

function getArticleChunkName(category: string): string {
  return CATEGORY_CHUNK_MAP[category] ?? 'misc'
}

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

function isPuaGlyph(glyph: string): boolean {
  const cp = glyph.codePointAt(0)
  return cp !== undefined && cp >= 0xE000 && cp <= 0xF8FF
}

function toRadicalExample(entry: TigerEntryTuple): TigerRadicalExample {
  const [char, codes, , roots, fullCode] = entry
  return {
    char,
    code: codes[0] ?? '',
    roots,
    fullCode: fullCode.split(/\s+/)[0] ?? '',
  }
}

function pickExamples(
  primaryList: readonly TigerEntryTuple[],
  targetGlyph: string,
  fallbackLists: readonly (readonly TigerEntryTuple[])[] = [],
  limit = 4,
): TigerRadicalExample[] {
  const result: TigerRadicalExample[] = []
  const seen = new Set<string>()

  const pushUnique = (entry: TigerEntryTuple): void => {
    if (result.length >= limit || seen.has(entry[0]))
      return
    seen.add(entry[0])
    result.push(toRadicalExample(entry))
  }

  for (const entry of primaryList) {
    if (entry[0] !== targetGlyph)
      pushUnique(entry)
  }
  for (const entry of primaryList) {
    if (entry[0] === targetGlyph)
      pushUnique(entry)
  }
  for (const list of fallbackLists) {
    for (const entry of list) {
      if (entry[0] !== targetGlyph)
        pushUnique(entry)
    }
    for (const entry of list) {
      if (entry[0] === targetGlyph)
        pushUnique(entry)
    }
  }

  return result
}

function buildTigerRadicalsFile(
  coreEntries: readonly TigerEntryTuple[],
  tigerVersion: string,
): TigerRadicalsFile {
  const coreByGlyph = new Map<string, TigerEntryTuple[]>()
  for (const entry of coreEntries) {
    const roots = entry[3]
    if (!roots)
      continue
    const uniqueInChar = new Set([
      ...roots,
    ])
    for (const g of uniqueInChar) {
      let list = coreByGlyph.get(g)
      if (!list) {
        list = []
        coreByGlyph.set(g, list)
      }
      list.push(entry)
    }
  }

  const mainByGlyph = new Map<string, { id: string, glyph: string, code: string, seedIndex: number }>()
  const mainsByCode = new Map<string, Array<{ id: string, glyph: string, code: string, seedIndex: number }>>()

  for (let i = 0; i < TIGER_MAIN_ROOTS.length; i++) {
    const [glyph, code] = TIGER_MAIN_ROOTS[i]!
    const info = {
      id: `main:${code}:${glyph}`,
      glyph,
      code,
      seedIndex: i,
    }
    mainByGlyph.set(glyph, info)
    let list = mainsByCode.get(code)
    if (!list) {
      list = []
      mainsByCode.set(code, list)
    }
    list.push(info)
  }

  const variantsByParentId = new Map<string, TigerRadicalVariant[]>()
  let variantCount = 0

  for (const [glyph, code] of TIGER_VARIANT_ROOTS) {
    if (isPuaGlyph(glyph))
      continue
    const matches = coreByGlyph.get(glyph) ?? []
    if (matches.length === 0)
      continue

    const explicitParentGlyph = TIGER_SHARED_CODE_VARIANT_PARENT[glyph]
    const parent = (explicitParentGlyph
      ? mainByGlyph.get(explicitParentGlyph)
      : undefined)
    ?? mainsByCode.get(code)?.[0]
    if (!parent)
      continue

    const variant: TigerRadicalVariant = {
      id: `var:${code}:${glyph}`,
      glyph,
      mainKey: code[0] ?? '',
      subKey: code[1] ?? '',
      code,
      parentId: parent.id,
      parentGlyph: parent.glyph,
      coreCount: matches.length,
      examples: pickExamples(matches, glyph, [], 4),
    }

    let list = variantsByParentId.get(parent.id)
    if (!list) {
      list = []
      variantsByParentId.set(parent.id, list)
    }
    list.push(variant)
    variantCount++
  }

  const ranked: Array<{ entry: TigerRadicalEntry, totalWeight: number, seedIndex: number }> = []

  for (let i = 0; i < TIGER_MAIN_ROOTS.length; i++) {
    const [glyph, code] = TIGER_MAIN_ROOTS[i]!
    const info = mainByGlyph.get(glyph)!
    const directMatches = coreByGlyph.get(glyph) ?? []
    const variants = (variantsByParentId.get(info.id) ?? []).sort((a, b) => b.coreCount - a.coreCount)

    const combinedChars = new Map<string, number>()
    for (const e of directMatches) {
      combinedChars.set(e[0], e[2])
    }
    const variantMatchLists: TigerEntryTuple[][] = []
    for (const v of variants) {
      const vMatches = coreByGlyph.get(v.glyph) ?? []
      variantMatchLists.push(vMatches)
      for (const e of vMatches) {
        if (!combinedChars.has(e[0]))
          combinedChars.set(e[0], e[2])
      }
    }

    let totalWeight = 0
    for (const w of combinedChars.values()) {
      totalWeight += w
    }

    const note = TIGER_RADICAL_NOTES[glyph]
    const entry: TigerRadicalEntry = {
      id: info.id,
      glyph,
      mainKey: code[0] ?? '',
      subKey: code[1] ?? '',
      code,
      rank: 0,
      coreCount: combinedChars.size,
      variants,
      examples: pickExamples(directMatches, glyph, variantMatchLists, 4),
      ...(note
        ? { note }
        : {}),
    }

    ranked.push({ entry, totalWeight, seedIndex: i })
  }

  ranked.sort((a, b) =>
    b.entry.coreCount - a.entry.coreCount
    || b.totalWeight - a.totalWeight
    || a.seedIndex - b.seedIndex,
  )

  const entries = ranked.map((item, idx) => ({
    ...item.entry,
    rank: idx + 1,
  }))

  return {
    version: tigerVersion,
    mainCount: entries.length,
    variantCount,
    entries,
  }
}

async function main(): Promise<void> {
  const rimeDir = resolveRimeDir()
  const outDir = path.resolve(import.meta.dirname, '../public/data')
  const articlesChunkDir = path.join(outDir, 'articles')
  await mkdir(articlesChunkDir, { recursive: true })

  const [
    dict8105Text,
    core2022Text,
    huCfText,
    tigerDictText,
    articles,
  ] = await Promise.all([
    readFile(path.join(rimeDir, 'cn_dicts/8105.dict.yaml'), 'utf8'),
    readFile(path.join(rimeDir, 'core2022.dict.yaml'), 'utf8'),
    readFile(path.join(rimeDir, 'opencc/hu_cf.txt'), 'utf8'),
    readFile(path.join(rimeDir, 'tiger.dict.yaml'), 'utf8'),
    loadMergedArticles(),
  ])

  const articlesIndex: ArticleMeta[] = []
  const chunksByName = new Map<string, Record<string, string>>()

  for (const item of articles) {
    const chunk = getArticleChunkName(item.category)
    const flatText = item.content.replace(/\n+/g, ' ').trim()
    const chars = [
      ...item.content.replace(/\n/g, ''),
    ]
    const segments = splitArticleIntoSegments(item.content)

    articlesIndex.push({
      id: item.id,
      title: item.title,
      category: item.category,
      ...(item.source
        ? {
            source: item.source,
          }
        : {}),
      charCount: chars.length,
      segmentCount: segments.length,
      excerpt: [
        ...flatText,
      ].slice(0, 90).join(''),
      chunk,
    })

    let bucket = chunksByName.get(chunk)
    if (!bucket) {
      bucket = {}
      chunksByName.set(chunk, bucket)
    }
    bucket[item.id] = item.content
  }

  const pinyin = parse8105(dict8105Text)
  const core2022 = parseCore2022(core2022Text)
  const cfMap = parseHuCf(huCfText)
  const tiger = parseTigerDict(tigerDictText, cfMap, core2022.chars)

  const tigerCoreFile: TigerCoreFile = {
    entries: tiger.coreEntries,
  }
  const tigerRadicalsFile = buildTigerRadicalsFile(tiger.coreEntries, tiger.version)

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
      articles: articles.length,
    },
  }

  await Promise.all([
    writeFile(path.join(outDir, 'pinyin-core.json'), JSON.stringify(pinyin.entries)),
    writeFile(path.join(outDir, 'tiger-core.json'), JSON.stringify(tigerCoreFile)),
    writeFile(path.join(outDir, 'tiger-full.json'), JSON.stringify(tiger.fullEntries)),
    writeFile(path.join(outDir, 'tiger-radicals.json'), JSON.stringify(tigerRadicalsFile)),
    writeFile(path.join(outDir, 'articles-index.json'), JSON.stringify(articlesIndex, null, 2)),
    writeFile(path.join(outDir, 'meta.json'), JSON.stringify(meta, null, 2)),
    rm(path.join(outDir, 'articles.json'), { force: true }),
    ...[
      ...chunksByName.entries(),
    ].map(([chunk, map]) =>
      writeFile(path.join(articlesChunkDir, `${chunk}.json`), JSON.stringify(map)),
    ),
  ])

  console.log('✓ Synced Rime static DB from:', rimeDir)
  console.log('  - pinyin-core.json:', meta.counts.pinyinChars, 'chars')
  console.log('  - tiger-core.json:', meta.counts.tigerCoreChars, 'chars,', meta.counts.tigerCollisionGroups, 'collision groups')
  console.log('  - tiger-full.json:', meta.counts.tigerFullChars, 'chars,', meta.counts.tigerMultiCodeChars, 'multi-code chars')
  console.log('  - tiger-radicals.json:', tigerRadicalsFile.mainCount, 'main roots,', tigerRadicalsFile.variantCount, 'variants')
  console.log('  - articles-index.json:', meta.counts.articles, 'articles across', chunksByName.size, 'chunks')
}

main().catch((err) => {
  console.error('Failed to sync Rime data:', err)
  process.exit(1)
})
