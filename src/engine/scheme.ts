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
    badge: '文章跟打',
    maxCodeLength: 6,
    description: '基于词组与整句上下文，使用文章练习速度与流畅度。',
  },
  ziranma: {
    id: 'ziranma',
    label: '双拼 · 自然码',
    shortLabel: '自然码',
    badge: '文章跟打',
    maxCodeLength: 2,
    description: '基于词组与整句上下文，严格还原 Rime 自然码提示。',
  },
  tiger: {
    id: 'tiger',
    label: '虎码单字',
    shortLabel: '虎码',
    badge: '最简码',
    maxCodeLength: 4,
    description: '支持乱序单字与文章跟打，以 Rime 虎码实际最简码为准。',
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

export interface SpecialDrillCard {
  id: string
  title: string
  badge: string
  description: string
  poolSize: number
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

function getTigerCollisionGroups(index: DictionaryIndex): string[][] {
  const groups: string[][] = []
  for (const [code, chars] of index.charsByTigerCode.entries()) {
    if (code.startsWith(';'))
      continue
    if (chars.length >= 2)
      groups.push(chars)
  }
  return groups
}

function getTigerSpecialPool(
  presetId: string,
  index: DictionaryIndex,
): { title: string, pool: string[] } | null {
  if (presetId === 'tiger-one') {
    return {
      title: '虎码一简 26 字',
      pool: index.tigerOneKeyChars.length > 0
        ? index.tigerOneKeyChars
        : ['的', '一', '是'],
    }
  }
  if (presetId === 'tiger-two') {
    const pool = index.tigerEntries
      .filter(([, codes]) => (codes[0]?.length ?? 0) === 2)
      .slice(0, 400)
      .map(item => item[0])
    return { title: '虎码二简字专项', pool }
  }
  if (presetId === 'tiger-three') {
    const pool = index.tigerEntries
      .filter(([, codes]) => (codes[0]?.length ?? 0) === 3)
      .slice(0, 500)
      .map(item => item[0])
    return { title: '虎码三简字专项', pool }
  }
  if (presetId === 'tiger-four') {
    const pool = index.tigerEntries
      .filter(([, codes]) => (codes[0]?.length ?? 0) === 4)
      .slice(0, 500)
      .map(item => item[0])
    return { title: '虎码四码全码专项', pool }
  }
  if (presetId === 'tiger-multi') {
    const pool = index.tigerEntries
      .filter(([, codes]) => codes.length > 1)
      .map(item => item[0])
    return { title: '虎码容错多码字专项', pool }
  }
  return null
}

export interface PresetOption {
  id: string
  label: string
  isArticle: boolean
}

/**
 * 全拼与自然码双拼依赖词组/整句上下文，仅提供文章跟打；
 * 虎码单字支持乱序单字阶梯/专项与文章跟打。
 */
export function getPresetOptions(scheme: SchemeId, articles: ArticleItem[]): PresetOption[] {
  const articleOptions: PresetOption[] = articles.map(article => ({
    id: `article:${article.id}`,
    label: `文章 · ${article.title}`,
    isArticle: true,
  }))

  if (scheme !== 'tiger') {
    return articleOptions
  }

  return [
    { id: 'tiger-one', label: '虎码 · 一简 26 字', isArticle: false },
    { id: 'tiger-two', label: '虎码 · 二简字专项', isArticle: false },
    { id: 'tiger-three', label: '虎码 · 三简字专项', isArticle: false },
    { id: 'tiger-four', label: '虎码 · 四码全码专项', isArticle: false },
    { id: 'tiger-collision', label: '虎码 · 常用重码选重', isArticle: false },
    { id: 'tiger-multi', label: '虎码 · 容错多码字', isArticle: false },
    { id: 'freq-100', label: '高频前 100 字', isArticle: false },
    { id: 'freq-500', label: '高频前 500 字', isArticle: false },
    { id: 'freq-1500', label: '常用前 1500 字', isArticle: false },
    { id: 'freq-3000', label: '常用前 3000 字', isArticle: false },
    { id: 'freq-all', label: '全部常用字库', isArticle: false },
    ...articleOptions,
  ]
}

export function getSpecialDrillCatalog(
  scheme: SchemeId,
  index: DictionaryIndex,
): SpecialDrillCard[] {
  if (scheme !== 'tiger') {
    return []
  }

  const totalCount = index.tigerEntries.length
  const twoCount = index.tigerEntries.filter(([, codes]) => (codes[0]?.length ?? 0) === 2).length
  const threeCount = index.tigerEntries.filter(([, codes]) => (codes[0]?.length ?? 0) === 3).length
  const fourCount = index.tigerEntries.filter(([, codes]) => (codes[0]?.length ?? 0) === 4).length
  const multiCount = index.tigerEntries.filter(([, codes]) => codes.length > 1).length
  const collisionGroups = getTigerCollisionGroups(index)

  return [
    {
      id: 'tiger-one',
      title: '一简 26 字',
      badge: '核心肌肉记忆',
      description: '一码一字高频基石，练到条件反射即可大幅拉高击键速度。',
      poolSize: index.tigerOneKeyChars.length,
    },
    {
      id: 'tiger-two',
      title: '二简字专项',
      badge: '提速关键',
      description: '优先抽取最高频的 400 个二码最简字，强化「出简不出全」习惯。',
      poolSize: Math.min(400, twoCount),
    },
    {
      id: 'tiger-three',
      title: '三简字专项',
      badge: '中坚字库',
      description: '高频 500 个三码字，减少习惯性多敲第四码的冗余击键。',
      poolSize: Math.min(500, threeCount),
    },
    {
      id: 'tiger-four',
      title: '四码全码专项',
      badge: '拆字功底',
      description: '高频 500 个四码全码字，扎实锤炼取码规则与末码识别。',
      poolSize: Math.min(500, fourCount),
    },
    {
      id: 'tiger-collision',
      title: '常用重码选重',
      badge: '实战痛点',
      description: '将同码重码组交叉编排，高频训练 ; 次选与 \' 三选肌肉记忆。',
      poolSize: collisionGroups.length,
    },
    {
      id: 'tiger-multi',
      title: '容错多码字专项',
      badge: 'Rime 同步',
      description: 'core2022 内自带容错多码的单字，两种合法码均判定正确。',
      poolSize: multiCount,
    },
    {
      id: 'freq-100',
      title: '高频前 100 字',
      badge: '入门必刷',
      description: '覆盖日常极高频单字，先建立稳定无思考的击键节奏。',
      poolSize: Math.min(100, totalCount),
    },
    {
      id: 'freq-500',
      title: '高频前 500 字',
      badge: '进阶提速',
      description: '日常阅读覆盖率极高，巩固肌肉记忆与连击流畅度。',
      poolSize: Math.min(500, totalCount),
    },
    {
      id: 'freq-1500',
      title: '常用前 1500 字',
      badge: '实战主力',
      description: '贴近真实写作与聊天场景，发现中低频薄弱字。',
      poolSize: Math.min(1500, totalCount),
    },
    {
      id: 'freq-3000',
      title: '常用前 3000 字',
      badge: '高手挑战',
      description: '大范围常用汉字检验，压低回改率与卡顿延迟。',
      poolSize: Math.min(3000, totalCount),
    },
  ]
}

export function buildDrillText(
  scheme: SchemeId,
  presetId: string,
  count: number,
  index: DictionaryIndex,
  articles: ArticleItem[],
): { title: string, text: string, isArticle: boolean } {
  // 全拼与自然码双拼强制走文章跟打
  if (scheme !== 'tiger' || presetId.startsWith('article:')) {
    const id = presetId.startsWith('article:')
      ? presetId.slice('article:'.length)
      : ''
    const found = (id
      ? articles.find(item => item.id === id)
      : undefined) ?? articles[0]
    if (found) {
      return {
        title: found.title,
        text: found.content,
        isArticle: true,
      }
    }
    return {
      title: '暂无文章',
      text: '我们每天都在和文字打交道，保持节奏，稳就是快。',
      isArticle: true,
    }
  }

  // 虎码重码组：交叉编排同码字，重点强化 ; / ' 选重
  if (presetId === 'tiger-collision') {
    const groups = shuffleArray(getTigerCollisionGroups(index))
    const picked: string[] = []
    for (const group of groups) {
      if (picked.length >= count)
        break
      if (group.length >= 2) {
        picked.push(group[1]!)
        if (picked.length < count)
          picked.push(group[0]!)
      }
      if (group.length >= 3 && picked.length < count) {
        picked.push(group[2]!)
      }
    }
    return {
      title: '虎码常用重码选重',
      text: picked.slice(0, count).join(''),
      isArticle: false,
    }
  }

  if (presetId === 'tiger-one') {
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

  const special = getTigerSpecialPool(presetId, index)
  if (special) {
    return {
      title: special.title,
      text: pickRandomSequence(special.pool, Math.max(1, count)),
      isArticle: false,
    }
  }

  const entries = index.tigerEntries
  const sizeMap: Record<string, number> = {
    'freq-100': 100,
    'freq-500': 500,
    'freq-1500': 1500,
    'freq-3000': 3000,
    'freq-all': entries.length,
  }
  const poolSize = sizeMap[presetId] ?? 100
  const pool = entries.slice(0, poolSize).map(item => item[0])

  return {
    title: presetId === 'freq-all'
      ? '全部常用字库'
      : `高频前 ${poolSize} 字`,
    text: pickRandomSequence(pool, Math.max(1, count)),
    isArticle: false,
  }
}
