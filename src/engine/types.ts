export type SchemeId = 'quanpin' | 'ziranma' | 'tiger'

export const SCHEME_IDS = ['quanpin', 'ziranma', 'tiger'] as const

/**
 * 全拼单字紧凑元组（public/data/pinyin-core.json）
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

export interface TigerSymbolEntry {
  symbol: string
  code: string
}

export interface TigerCoreFile {
  entries: TigerEntryTuple[]
  fastSymbols: TigerSymbolEntry[]
}

export interface ArticleItem {
  id: string
  title: string
  category: string
  content: string
  source?: string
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
    tigerFastSymbols: number
    articles: number
  }
}

export interface ZiranmaResult {
  primary: string
  accepted: string[]
  initialKey: string
  finalKey: string
}

export interface ZiranmaKeyInfo {
  key: string
  initial?: string
  finals: string[]
}
