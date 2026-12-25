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

function getSpecialPool(
  scheme: SchemeId,
  presetId: string,
  index: DictionaryIndex,
): { title: string, pool: string[] } | null {
  if (scheme === 'quanpin') {
    if (presetId === 'qp-flat-retro') {
      const pool = index.pinyinEntries
        .filter(([, pys]) => pys.some(p => /^[zcs]h?/.test(p)))
        .slice(0, 300)
        .map(item => item[0])
      return { title: '平翘舌专项 (z/zh·c/ch·s/sh)', pool }
    }
    if (presetId === 'qp-nasal') {
      const pool = index.pinyinEntries
        .filter(([, pys]) => pys.some(p => /(?:in|ing|en|eng)$/.test(p)))
        .slice(0, 300)
        .map(item => item[0])
      return { title: '前后鼻音专项 (in/ing·en/eng)', pool }
    }
    if (presetId === 'qp-nl') {
      const pool = index.pinyinEntries
        .filter(([, pys]) => pys.some(p => /^[nl]/.test(p)))
        .slice(0, 300)
        .map(item => item[0])
      return { title: '边鼻音专项 (n/l)', pool }
    }
  }

  if (scheme === 'ziranma') {
    if (presetId === 'zrm-zero-initial') {
      const pool = index.pinyinEntries
        .filter(([, pys]) => pys.some(p => /^[aoe]/.test(p)))
        .map(item => item[0])
      return { title: '零声母专项 (aa/ee/oo/ah/eg…)', pool }
    }
    if (presetId === 'zrm-shchzh') {
      const pool = index.pinyinEntries
        .filter(([, pys]) => pys.some(p => /^(?:zh|ch|sh)/.test(p)))
        .slice(0, 300)
        .map(item => item[0])
      return { title: '翘舌声母专项 (v/i/u)', pool }
    }
    if (presetId === 'zrm-compound') {
      const pool = index.pinyinEntries
        .filter(([, pys]) => pys.some(p => /(?:iang|uang|iong|uai|uan|iao|ian)$/.test(p)))
        .slice(0, 300)
        .map(item => item[0])
      return { title: '三拼/复杂韵母专项', pool }
    }
  }

  if (scheme === 'tiger') {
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
  }

  return null
}

export interface PresetOption {
  id: string
  label: string
  isArticle: boolean
}

export function getPresetOptions(scheme: SchemeId, articles: ArticleItem[]): PresetOption[] {
  const base: PresetOption[] = []
  if (scheme === 'tiger') {
    base.push(
      { id: 'tiger-one', label: '虎码 · 一简 26 字', isArticle: false },
      { id: 'tiger-two', label: '虎码 · 二简字专项', isArticle: false },
      { id: 'tiger-three', label: '虎码 · 三简字专项', isArticle: false },
      { id: 'tiger-four', label: '虎码 · 四码全码专项', isArticle: false },
      { id: 'tiger-collision', label: '虎码 · 常用重码选重', isArticle: false },
      { id: 'tiger-multi', label: '虎码 · 容错多码字', isArticle: false },
    )
  }
  else if (scheme === 'ziranma') {
    base.push(
      { id: 'zrm-zero-initial', label: '自然码 · 零声母专项', isArticle: false },
      { id: 'zrm-shchzh', label: '自然码 · zh/ch/sh 专项', isArticle: false },
      { id: 'zrm-compound', label: '自然码 · 复杂韵母专项', isArticle: false },
    )
  }
  else {
    base.push(
      { id: 'qp-flat-retro', label: '全拼 · 平翘舌专项', isArticle: false },
      { id: 'qp-nasal', label: '全拼 · 前后鼻音专项', isArticle: false },
      { id: 'qp-nl', label: '全拼 · 边鼻音 n/l 专项', isArticle: false },
    )
  }

  base.push(
    { id: 'freq-100', label: '高频前 100 字', isArticle: false },
    { id: 'freq-500', label: '高频前 500 字', isArticle: false },
    { id: 'freq-1500', label: '常用前 1500 字', isArticle: false },
    { id: 'freq-3000', label: '常用前 3000 字', isArticle: false },
    { id: 'freq-all', label: '全部常用字库', isArticle: false },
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

export function getSpecialDrillCatalog(
  scheme: SchemeId,
  index: DictionaryIndex,
): SpecialDrillCard[] {
  const totalCount = scheme === 'tiger'
    ? index.tigerEntries.length
    : index.pinyinEntries.length
  const tiers: SpecialDrillCard[] = [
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

  if (scheme === 'tiger') {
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
      ...tiers,
    ]
  }

  if (scheme === 'ziranma') {
    const zeroCount = index.pinyinEntries.filter(([, pys]) => pys.some(p => /^[aoe]/.test(p))).length
    const shchzhCount = Math.min(300, index.pinyinEntries.filter(([, pys]) => pys.some(p => /^(?:zh|ch|sh)/.test(p))).length)
    const compCount = Math.min(300, index.pinyinEntries.filter(([, pys]) => pys.some(p => /(?:iang|uang|iong|uai|uan|iao|ian)$/.test(p))).length)
    return [
      {
        id: 'zrm-zero-initial',
        title: '零声母专项',
        badge: '自然码难点',
        description: '覆盖 a/e/o 开头音节（如 aa、ah、eg、ai/al 等 Rime 派生规则）。',
        poolSize: zeroCount,
      },
      {
        id: 'zrm-shchzh',
        title: '翘舌声母专项 (v/i/u)',
        badge: '高频转换',
        description: '强化 zh→v、ch→i、sh→u 声母键位直觉，告别思考停顿。',
        poolSize: shchzhCount,
      },
      {
        id: 'zrm-compound',
        title: '复杂韵母专项',
        badge: '易混韵母',
        description: '专项训练 iang/uang/iong/uai/uan/iao/ian 等三拼长韵母键位。',
        poolSize: compCount,
      },
      ...tiers,
    ]
  }

  const flatCount = Math.min(300, index.pinyinEntries.filter(([, pys]) => pys.some(p => /^[zcs]h?/.test(p))).length)
  const nasalCount = Math.min(300, index.pinyinEntries.filter(([, pys]) => pys.some(p => /(?:in|ing|en|eng)$/.test(p))).length)
  const nlCount = Math.min(300, index.pinyinEntries.filter(([, pys]) => pys.some(p => /^[nl]/.test(p))).length)
  return [
    {
      id: 'qp-flat-retro',
      title: '平翘舌专项 (z/zh·c/ch·s/sh)',
      badge: '易混音',
      description: '高频平翘舌汉字对比混练，显著降低多敲或漏敲 h 的错误。',
      poolSize: flatCount,
    },
    {
      id: 'qp-nasal',
      title: '前后鼻音专项 (in/ing·en/eng)',
      badge: '易混音',
      description: '集中训练前后鼻音字，稳固结尾 g 的精准敲击。',
      poolSize: nasalCount,
    },
    {
      id: 'qp-nl',
      title: '边鼻音专项 (n/l)',
      badge: '易混音',
      description: '高频 n/l 声母汉字混练，强化首字母反应准确率。',
      poolSize: nlCount,
    },
    ...tiers,
  ]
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

  // 虎码重码组：交叉编排同码字，重点强化 ; / ' 选重
  if (presetId === 'tiger-collision' && scheme === 'tiger') {
    const groups = shuffleArray(getTigerCollisionGroups(index))
    const picked: string[] = []
    for (const group of groups) {
      if (picked.length >= count)
        break
      // 优先把第 2/3 位候选和首选配对出现，直击重码痛点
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

  const special = getSpecialPool(scheme, presetId, index)
  if (special) {
    return {
      title: special.title,
      text: pickRandomSequence(special.pool, Math.max(1, count)),
      isArticle: false,
    }
  }

  const entries = scheme === 'tiger'
    ? index.tigerEntries
    : index.pinyinEntries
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
