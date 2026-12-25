import type { DictionaryIndex } from './dictionary.ts'
import type { ArticleItem, SchemeId } from './types.ts'
import { splitTigerCodeHint } from './tiger.ts'
import { pinyinToZiranma } from './ziranma.ts'

export interface SchemeMeta {
  id: SchemeId
  label: string
  shortLabel: string
  badge: string
  maxCodeLength: number
  description: string
}

export const SCHEME_META: Record<SchemeId, SchemeMeta> = {
  quanpin: {
    id: 'quanpin',
    label: '全拼',
    shortLabel: '全拼',
    badge: '8105',
    maxCodeLength: 6,
    description: '基于雾凇拼音 8105 字表与字频，支持多音字匹配。',
  },
  ziranma: {
    id: 'ziranma',
    label: '双拼 · 自然码',
    shortLabel: '自然码',
    badge: '双拼',
    maxCodeLength: 2,
    description: '严格还原 Rime double_pinyin.schema.yaml 拼写代数。',
  },
  tiger: {
    id: 'tiger',
    label: '虎码单字',
    shortLabel: '虎码',
    badge: '最简码',
    maxCodeLength: 4,
    description: '以 Rime 虎码实际最简码为准，附字根拆解与重码选重。',
  },
}

export interface TargetCharHint {
  char: string
  primaryCode: string
  acceptedCodes: string[]
  candidateRank: number
  selectorHint: string | null
  pinyinDisplay?: string
  tigerRoots?: string
  tigerOmittedSuffix?: string
}

export function getCandidateSelectorLabel(scheme: SchemeId, rank: number): string {
  if (rank === 0)
    return '␣'
  if (scheme === 'tiger' && rank === 1)
    return ';'
  if (scheme === 'tiger' && rank === 2)
    return '\''
  return String(rank + 1)
}

export function getCandidateSelectorKey(scheme: SchemeId, rank: number): string {
  if (rank === 0)
    return ' '
  if (scheme === 'tiger' && rank === 1)
    return ';'
  if (scheme === 'tiger' && rank === 2)
    return '\''
  return String(rank + 1)
}

export function lookupCandidates(
  scheme: SchemeId,
  code: string,
  index: DictionaryIndex,
  limit = 9,
): string[] {
  if (!code)
    return []
  if (scheme === 'tiger') {
    const exact = index.charsByTigerCode.get(code)
    if (exact && exact.length > 0)
      return exact.slice(0, limit)
    if (code === ';') {
      return index.tigerFastSymbols.slice(0, limit).map(item => item.symbol)
    }
    return []
  }
  if (scheme === 'ziranma') {
    return (index.charsByZiranma.get(code) ?? []).slice(0, limit)
  }
  return (index.charsByQuanpin.get(code) ?? []).slice(0, limit)
}

export function getTargetCharHint(
  scheme: SchemeId,
  char: string,
  index: DictionaryIndex,
): TargetCharHint | null {
  if (scheme === 'tiger') {
    const record = index.tigerByChar.get(char)
    if (!record || record.codes.length === 0)
      return null
    const primaryCode = record.codes[0]!
    const candidates = lookupCandidates('tiger', primaryCode, index, 9)
    const candidateRank = candidates.indexOf(char)
    const { omittedSuffix } = splitTigerCodeHint(primaryCode, record.fullCode)
    return {
      char,
      primaryCode,
      acceptedCodes: [...record.codes],
      candidateRank,
      selectorHint: candidateRank > 0
        ? getCandidateSelectorKey('tiger', candidateRank)
        : null,
      tigerRoots: record.roots,
      tigerOmittedSuffix: omittedSuffix,
    }
  }

  const record = index.pinyinByChar.get(char)
  if (!record || record.pinyins.length === 0)
    return null

  if (scheme === 'quanpin') {
    const primaryCode = record.pinyins[0]!
    const candidates = lookupCandidates('quanpin', primaryCode, index, 9)
    const candidateRank = candidates.indexOf(char)
    return {
      char,
      primaryCode,
      acceptedCodes: [...record.pinyins],
      candidateRank,
      selectorHint: candidateRank > 0
        ? getCandidateSelectorKey('quanpin', candidateRank)
        : null,
      pinyinDisplay: record.pinyins.join(' / '),
    }
  }

  // ziranma
  const acceptedCodes: string[] = []
  let primaryCode = ''
  for (const py of record.pinyins) {
    const zrm = pinyinToZiranma(py)
    if (!primaryCode)
      primaryCode = zrm.primary
    for (const code of zrm.accepted) {
      if (!acceptedCodes.includes(code))
        acceptedCodes.push(code)
    }
  }
  const candidates = lookupCandidates('ziranma', primaryCode, index, 9)
  const candidateRank = candidates.indexOf(char)
  return {
    char,
    primaryCode,
    acceptedCodes,
    candidateRank,
    selectorHint: candidateRank > 0
      ? getCandidateSelectorKey('ziranma', candidateRank)
      : null,
    pinyinDisplay: record.pinyins.join(' / '),
  }
}

export function getNextExpectedKey(
  scheme: SchemeId,
  hint: TargetCharHint | null,
  buffer: string,
  index: DictionaryIndex,
): string | null {
  if (!hint)
    return null

  if (buffer.length > 0 && hint.acceptedCodes.includes(buffer)) {
    const candidates = lookupCandidates(scheme, buffer, index, 9)
    const rank = candidates.indexOf(hint.char)
    if (rank >= 0) {
      return getCandidateSelectorKey(scheme, rank)
    }
  }

  const matchingCode = hint.acceptedCodes.find(code => code.startsWith(buffer))
  if (matchingCode && matchingCode.length > buffer.length) {
    return matchingCode[buffer.length] ?? null
  }

  if (buffer.length > 0)
    return 'Backspace'

  return hint.primaryCode[0] ?? null
}

const PUNCTUATION_RE = /^[\s，。！？；：“”‘’（）《》、…—·,.!?;:'"()\-【】「」『』]$/

export function isChinesePunctuation(char: string): boolean {
  return PUNCTUATION_RE.test(char)
}

function pickRandomSequence(pool: string[], count: number): string {
  if (pool.length === 0)
    return ''
  const result: string[] = []
  let prev = ''
  for (let i = 0; i < count; i++) {
    let pick = pool[Math.floor(Math.random() * pool.length)]!
    if (pool.length > 1 && pick === prev) {
      pick = pool[(pool.indexOf(pick) + 1 + Math.floor(Math.random() * (pool.length - 1))) % pool.length]!
    }
    result.push(pick)
    prev = pick
  }
  return result.join('')
}

function shuffleArray<T>(items: readonly T[]): T[] {
  const arr = [...items]
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const tmp = arr[i]!
    arr[i] = arr[j]!
    arr[j] = tmp
  }
  return arr
}

export interface PresetOption {
  id: string
  label: string
  isArticle: boolean
}

export function getPresetOptions(scheme: SchemeId, articles: ArticleItem[]): PresetOption[] {
  const base: PresetOption[] = []
  if (scheme === 'tiger') {
    base.push({ id: 'tiger-one', label: '虎码一简 26 字', isArticle: false })
  }
  base.push(
    { id: 'freq-100', label: '高频前 100 字', isArticle: false },
    { id: 'freq-500', label: '高频前 500 字', isArticle: false },
    { id: 'freq-1500', label: '常用前 1500 字', isArticle: false },
    { id: 'freq-3000', label: '常用前 3000 字', isArticle: false },
  )
  for (const article of articles) {
    base.push({
      id: `article:${article.id}`,
      label: `文章 · ${article.title}`,
      isArticle: true,
    })
  }
  return base
}

export function buildDrillText(
  scheme: SchemeId,
  presetId: string,
  count: number,
  index: DictionaryIndex,
  articles: ArticleItem[],
): { title: string, text: string, isArticle: boolean } {
  if (presetId.startsWith('article:')) {
    const id = presetId.slice('article:'.length)
    const found = articles.find(item => item.id === id) ?? articles[0]
    if (found) {
      return {
        title: found.title,
        text: found.content,
        isArticle: true,
      }
    }
  }

  if (presetId === 'tiger-one' && scheme === 'tiger') {
    const pool = index.tigerOneKeyChars.length > 0
      ? index.tigerOneKeyChars
      : ['的', '一', '是']
    const text = count <= pool.length
      ? shuffleArray(pool).slice(0, count).join('')
      : pickRandomSequence(pool, count)
    return {
      title: '虎码一简 26 字',
      text,
      isArticle: false,
    }
  }

  const sizeMap: Record<string, number> = {
    'freq-100': 100,
    'freq-500': 500,
    'freq-1500': 1500,
    'freq-3000': 3000,
  }
  const poolSize = sizeMap[presetId] ?? 100
  const entries = scheme === 'tiger'
    ? index.tigerEntries
    : index.pinyinEntries
  const pool = entries.slice(0, poolSize).map(item => item[0])

  return {
    title: `高频前 ${poolSize} 字`,
    text: pickRandomSequence(pool, Math.max(1, count)),
    isArticle: false,
  }
}
