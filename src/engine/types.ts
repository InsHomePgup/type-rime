export type PracticeMode = 'pinyin' | 'ziranma' | 'shape'

export const PRACTICE_MODES = ['pinyin', 'ziranma', 'shape'] as const

export interface ZiranmaResult {
  primary: string
  accepted: string[]
  initialKey: string
  finalKey: string
}

export interface ZiranmaKeyInfo {
  key: string
  row: 0 | 1 | 2
  hand: 'left' | 'right'
  initial?: string
  isSpecialInitial?: boolean
  finals: readonly string[]
  mnemonic: string
}

/**
 * 拼音单字紧凑元组（public/data/pinyin-core.json）
 * [汉字, 按字频降序的合法拼音数组(ü 写作 v), 最大字频权重]
 */
export type PinyinEntryTuple = [
  char: string,
  pinyins: string[],
  weight: number,
]

/**
 * 虎码单字紧凑元组（public/data/tiger-core.json / tiger-full.json）
 * [汉字, 最简码及容错多码(按权重降序), 最大字频权重, 字根拆解(可能含 PUA), 完整四码]
 */
export type TigerEntryTuple = [
  char: string,
  codes: string[],
  weight: number,
  roots: string,
  fullCode: string,
]

export interface TigerCoreFile {
  entries: TigerEntryTuple[]
}

export interface TigerRadicalExample {
  char: string
  code: string
  roots: string
  fullCode: string
}

export interface TigerRadicalVariant {
  id: string
  glyph: string
  mainKey: string
  subKey: string
  code: string
  parentId: string
  parentGlyph: string
  coreCount: number
  examples: TigerRadicalExample[]
}

export interface TigerRadicalEntry {
  id: string
  glyph: string
  mainKey: string
  subKey: string
  code: string
  rank: number
  coreCount: number
  variants: TigerRadicalVariant[]
  examples: TigerRadicalExample[]
  note?: string
}

export interface TigerRadicalsFile {
  version: string
  mainCount: number
  variantCount: number
  entries: TigerRadicalEntry[]
}

export interface ArticleItem {
  id: string
  title: string
  category: string
  content: string
  source?: string
}

export interface ArticleMeta {
  id: string
  title: string
  category: string
  source?: string
  charCount: number
  segmentCount: number
  excerpt: string
  chunk: string
}

export interface DictMeta {
  generatedAt: string
  rimeSource: string
  versions: {
    pinyin: string
    tiger: string
    core2022: string
  }
  counts: {
    pinyinChars: number
    tigerCoreChars: number
    tigerFullChars: number
    tigerMultiCodeChars: number
    tigerCollisionGroups: number
    articles: number
  }
}
