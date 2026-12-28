import type { DictionaryIndex } from './dictionary.ts'
import type { TigerMasteryMap, TigerMasteryRules } from './tiger-mastery.ts'
import type { ArticleItem, SchemeId } from './types.ts'
import {
  DEFAULT_TIGER_MASTERY_RULES,
  getTigerCharStatus,
  isTigerCharMastered,
  selectAdaptiveTigerPool,
} from './tiger-mastery.ts'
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

export interface TigerChunkDef {
  id: string
  stageId: string
  indexInStage: number
  label: string
  shortLabel: string
  rangeLabel: string
  start: number
  end: number
}

export interface TigerStageDef {
  id: string
  title: string
  rangeLabel: string
  badge: string
  description: string
  start: number
  end: number
  chunks: readonly TigerChunkDef[]
}

export interface TigerChunkCard extends TigerChunkDef {
  poolSize: number
  sampleChars: string[]
}

export interface TigerStageCard extends Omit<TigerStageDef, 'chunks'> {
  poolSize: number
  chunks: TigerChunkCard[]
}

function buildStageChunks(
  stageId: string,
  stageLabel: string,
  prefix: string,
  baseStart: number,
): readonly TigerChunkDef[] {
  return Array.from({ length: 5 }, (_, idx) => {
    const start = baseStart + idx * 100
    const end = start + 100
    const num = idx + 1
    return {
      id: `${prefix}-${num}`,
      stageId,
      indexInStage: num,
      label: `${stageLabel} · 第${num}组 (${start + 1}-${end})`,
      shortLabel: `第${num}组`,
      rangeLabel: `${start + 1}–${end}`,
      start,
      end,
    }
  })
}

export const TIGER_FREQ_STAGES: readonly TigerStageDef[] = [
  {
    id: 'tiger-front-500',
    title: '前 500',
    rangeLabel: '1–500',
    badge: '基础高频',
    description: '日常文本覆盖率最高的 500 字，先按每 100 字练到无思考条件反射，再整段合练。',
    start: 0,
    end: 500,
    chunks: buildStageChunks('tiger-front-500', '前500', 'tiger-front', 0),
  },
  {
    id: 'tiger-mid-500',
    title: '中 500',
    rangeLabel: '501–1000',
    badge: '次高频提速',
    description: '次高频主力汉字，巩固二简与三简「出简不出全」，拉开打字速度差距。',
    start: 500,
    end: 1000,
    chunks: buildStageChunks('tiger-mid-500', '中500', 'tiger-mid', 500),
  },
  {
    id: 'tiger-back-500',
    title: '后 500',
    rangeLabel: '1001–1500',
    badge: '常用字封顶',
    description: '完成常用前 1500 字闭环，彻底消灭日常写作里的拆字盲区与卡顿字。',
    start: 1000,
    end: 1500,
    chunks: buildStageChunks('tiger-back-500', '后500', 'tiger-back', 1000),
  },
]

const TIGER_STAGE_MAP = new Map<string, TigerStageDef>(
  TIGER_FREQ_STAGES.map(stage => [stage.id, stage]),
)

const TIGER_CHUNK_MAP = new Map<string, TigerChunkDef>(
  TIGER_FREQ_STAGES.flatMap(stage => stage.chunks.map(chunk => [chunk.id, chunk])),
)

export interface SpecialDrillCard {
  id: string
  title: string
  badge: string
  description: string
  poolSize: number
  section: 'shortcut' | 'painpoint' | 'stage' | 'advanced'
}

export function getTigerStageCatalog(index: DictionaryIndex): TigerStageCard[] {
  const entries = index.tigerEntries
  const total = entries.length
  return TIGER_FREQ_STAGES.map(stage => ({
    id: stage.id,
    title: stage.title,
    rangeLabel: stage.rangeLabel,
    badge: stage.badge,
    description: stage.description,
    start: stage.start,
    end: stage.end,
    poolSize: Math.max(0, Math.min(stage.end, total) - stage.start),
    chunks: stage.chunks.map(chunk => ({
      ...chunk,
      poolSize: Math.max(0, Math.min(chunk.end, total) - chunk.start),
      sampleChars: entries.slice(chunk.start, Math.min(chunk.start + 8, chunk.end)).map(item => item[0]),
    })),
  }))
}

const TIGER_CHUNK_PROGRESSION: readonly { id: string, label: string }[] = [
  ...TIGER_FREQ_STAGES.flatMap(stage => [
    ...stage.chunks.map(chunk => ({ id: chunk.id, label: chunk.label })),
    { id: stage.id, label: `${stage.title} 合练` },
  ]),
  { id: 'freq-1500', label: '前 1500 综合' },
]

export function getTigerChunkProgression(): readonly { id: string, label: string }[] {
  return TIGER_CHUNK_PROGRESSION
}

export function getNextTigerChunkPresetId(presetId: string): { id: string, label: string } | null {
  const idx = TIGER_CHUNK_PROGRESSION.findIndex(item => item.id === presetId)
  if (idx === -1 || idx + 1 >= TIGER_CHUNK_PROGRESSION.length)
    return null
  return TIGER_CHUNK_PROGRESSION[idx + 1] ?? null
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

function pickShuffledSequence(pool: readonly string[], count: number): string {
  if (pool.length === 0 || count <= 0)
    return ''
  const result: string[] = []
  while (result.length < count) {
    const pass = shuffleArray(pool)
    if (result.length > 0 && pass.length > 1 && pass[0] === result[result.length - 1]) {
      const tmp = pass[0]!
      pass[0] = pass[1]!
      pass[1] = tmp
    }
    result.push(...pass)
  }
  return result.slice(0, count).join('')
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

function dedupeStrings(items: readonly string[]): string[] {
  const seen = new Set<string>()
  const result: string[] = []
  for (const item of items) {
    if (seen.has(item))
      continue
    seen.add(item)
    result.push(item)
  }
  return result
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

function getTigerWeakPool(
  index: DictionaryIndex,
  masteryMap?: TigerMasteryMap,
  rules: TigerMasteryRules = DEFAULT_TIGER_MASTERY_RULES,
): string[] {
  if (!masteryMap)
    return []
  const items: Array<{ char: string, weakCount: number, avgMs: number, weight: number }> = []
  for (const [char, , weight] of index.tigerEntries) {
    const rec = masteryMap[char]
    if (getTigerCharStatus(rec, rules) !== 'weak')
      continue
    items.push({
      char,
      weakCount: rec?.weakCount ?? 0,
      avgMs: rec?.avgMs ?? 0,
      weight,
    })
  }
  items.sort((a, b) => b.weakCount - a.weakCount || b.avgMs - a.avgMs || b.weight - a.weight)
  return items.map(item => item.char)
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

export function getTigerPresetPool(
  presetId: string,
  index: DictionaryIndex,
  masteryMap?: TigerMasteryMap,
  rules: TigerMasteryRules = DEFAULT_TIGER_MASTERY_RULES,
): { title: string, pool: string[] } | null {
  const chunk = TIGER_CHUNK_MAP.get(presetId)
  if (chunk) {
    return {
      title: chunk.label,
      pool: dedupeStrings(index.tigerEntries.slice(chunk.start, chunk.end).map(item => item[0])),
    }
  }

  const stage = TIGER_STAGE_MAP.get(presetId)
  if (stage) {
    return {
      title: `${stage.title} 合练 (${stage.rangeLabel})`,
      pool: dedupeStrings(index.tigerEntries.slice(stage.start, stage.end).map(item => item[0])),
    }
  }

  if (presetId === 'tiger-weak') {
    return {
      title: '虎码累计薄弱生字',
      pool: getTigerWeakPool(index, masteryMap, rules),
    }
  }

  if (presetId === 'tiger-collision') {
    const chars: string[] = []
    for (const group of getTigerCollisionGroups(index)) {
      chars.push(...group.slice(0, 3))
    }
    return {
      title: '虎码常用重码选重',
      pool: dedupeStrings(chars),
    }
  }

  const special = getTigerSpecialPool(presetId, index)
  if (special) {
    return {
      title: special.title,
      pool: dedupeStrings(special.pool),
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
  if (presetId in sizeMap) {
    const poolSize = Math.min(sizeMap[presetId]!, entries.length)
    return {
      title: presetId === 'freq-all'
        ? '全部常用字库'
        : (presetId === 'freq-1500'
            ? '前 1500 综合'
            : `高频前 ${poolSize} 字`),
      pool: dedupeStrings(entries.slice(0, poolSize).map(item => item[0])),
    }
  }

  return null
}

export function getTigerPresetPoolSize(presetId: string, index: DictionaryIndex): number | null {
  const chunk = TIGER_CHUNK_MAP.get(presetId)
  if (chunk)
    return Math.max(0, Math.min(chunk.end, index.tigerEntries.length) - chunk.start)

  const stage = TIGER_STAGE_MAP.get(presetId)
  if (stage)
    return Math.max(0, Math.min(stage.end, index.tigerEntries.length) - stage.start)

  if (presetId === 'tiger-one')
    return index.tigerOneKeyChars.length

  const special = getTigerSpecialPool(presetId, index)
  if (special)
    return special.pool.length

  if (presetId === 'tiger-collision') {
    const groups = getTigerCollisionGroups(index)
    return groups.reduce((sum, g) => sum + Math.min(3, g.length), 0)
  }

  const sizeMap: Record<string, number> = {
    'freq-100': 100,
    'freq-500': 500,
    'freq-1500': 1500,
    'freq-3000': 3000,
    'freq-all': index.tigerEntries.length,
  }
  if (presetId in sizeMap)
    return Math.min(sizeMap[presetId]!, index.tigerEntries.length)

  return null
}

export interface PresetOption {
  id: string
  label: string
  isArticle: boolean
  group?: string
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
    group: scheme === 'tiger'
      ? '文章跟打'
      : undefined,
  }))

  if (scheme !== 'tiger') {
    return articleOptions
  }

  const stageOptions: PresetOption[] = TIGER_FREQ_STAGES.flatMap((stage) => {
    const group = `${stage.title}（#${stage.rangeLabel}）`
    return [
      ...stage.chunks.map(chunk => ({
        id: chunk.id,
        label: chunk.label,
        isArticle: false,
        group,
      })),
      {
        id: stage.id,
        label: `${stage.title} 合练 (${stage.rangeLabel.replace('–', '-')})`,
        isArticle: false,
        group,
      },
    ]
  })

  return [
    ...stageOptions,
    {
      id: 'tiger-weak',
      label: '虎码 · 累计薄弱生字',
      isArticle: false,
      group: '简码与痛点专项',
    },
    {
      id: 'tiger-one',
      label: '虎码 · 一简 26 字',
      isArticle: false,
      group: '简码与痛点专项',
    },
    {
      id: 'tiger-two',
      label: '虎码 · 二简字专项',
      isArticle: false,
      group: '简码与痛点专项',
    },
    {
      id: 'tiger-three',
      label: '虎码 · 三简字专项',
      isArticle: false,
      group: '简码与痛点专项',
    },
    {
      id: 'tiger-four',
      label: '虎码 · 四码全码专项',
      isArticle: false,
      group: '简码与痛点专项',
    },
    {
      id: 'tiger-collision',
      label: '虎码 · 常用重码选重',
      isArticle: false,
      group: '简码与痛点专项',
    },
    {
      id: 'tiger-multi',
      label: '虎码 · 容错多码字',
      isArticle: false,
      group: '简码与痛点专项',
    },
    {
      id: 'freq-1500',
      label: '前 1500 综合',
      isArticle: false,
      group: '大词池综合',
    },
    {
      id: 'freq-3000',
      label: '常用前 3000 字',
      isArticle: false,
      group: '大词池综合',
    },
    {
      id: 'freq-all',
      label: '全部常用字库',
      isArticle: false,
      group: '大词池综合',
    },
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
      section: 'shortcut',
    },
    {
      id: 'tiger-two',
      title: '二简字专项',
      badge: '提速关键',
      description: '优先抽取最高频的 400 个二码最简字，强化「出简不出全」习惯。',
      poolSize: Math.min(400, twoCount),
      section: 'shortcut',
    },
    {
      id: 'tiger-three',
      title: '三简字专项',
      badge: '中坚字库',
      description: '高频 500 个三码字，减少习惯性多敲第四码的冗余击键。',
      poolSize: Math.min(500, threeCount),
      section: 'shortcut',
    },
    {
      id: 'tiger-four',
      title: '四码全码专项',
      badge: '拆字功底',
      description: '高频 500 个四码全码字，扎实锤炼取码规则与末码识别。',
      poolSize: Math.min(500, fourCount),
      section: 'painpoint',
    },
    {
      id: 'tiger-collision',
      title: '常用重码选重',
      badge: '实战痛点',
      description: '将同码重码组交叉编排，高频训练 ; 次选与 \' 三选肌肉记忆。',
      poolSize: collisionGroups.length,
      section: 'painpoint',
    },
    {
      id: 'tiger-multi',
      title: '容错多码字专项',
      badge: 'Rime 同步',
      description: 'core2022 内自带容错多码的单字，两种合法码均判定正确。',
      poolSize: multiCount,
      section: 'painpoint',
    },
    ...TIGER_FREQ_STAGES.map(stage => ({
      id: stage.id,
      title: `${stage.title} 合练`,
      badge: stage.badge,
      description: stage.description,
      poolSize: Math.max(0, Math.min(stage.end, totalCount) - stage.start),
      section: 'stage' as const,
    })),
    {
      id: 'freq-1500',
      title: '前 1500 综合',
      badge: '周期验收',
      description: '覆盖前、中、后 500 全部常用字，用于整周期速度与卡顿验收。',
      poolSize: Math.min(1500, totalCount),
      section: 'advanced',
    },
    {
      id: 'freq-3000',
      title: '常用前 3000 字',
      badge: '高手挑战',
      description: '大范围常用汉字检验，压低回改率与卡顿延迟。',
      poolSize: Math.min(3000, totalCount),
      section: 'advanced',
    },
    {
      id: 'freq-all',
      title: '全部常用字库',
      badge: '极限覆盖',
      description: 'core2022 全量字池乱序抽查，全面检阅拆字功底。',
      poolSize: totalCount,
      section: 'advanced',
    },
  ]
}

export interface BuildDrillOptions {
  masteryMap?: TigerMasteryMap
  skipMastered?: boolean
  masteryRules?: TigerMasteryRules
  rng?: () => number
}

export interface BuiltDrill {
  title: string
  text: string
  isArticle: boolean
  totalPoolSize?: number
  remainingCount?: number
  masteredCount?: number
  allMastered?: boolean
}

export function buildDrillText(
  scheme: SchemeId,
  presetId: string,
  count: number,
  index: DictionaryIndex,
  articles: ArticleItem[],
  options?: BuildDrillOptions,
): BuiltDrill {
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

  const masteryMap = options?.masteryMap
  const skipMastered = Boolean(options?.skipMastered)
  const rules = options?.masteryRules ?? DEFAULT_TIGER_MASTERY_RULES
  const rng = options?.rng ?? Math.random

  // 虎码重码组：交叉编排同码字，重点强化 ; / ' 选重
  if (presetId === 'tiger-collision') {
    const allGroups = getTigerCollisionGroups(index)
    const activeGroups = masteryMap && skipMastered
      ? allGroups.filter(group => group.slice(0, 3).some(ch => !isTigerCharMastered(masteryMap[ch], rules)))
      : allGroups

    const allChars = dedupeStrings(allGroups.flatMap(g => g.slice(0, 3)))
    const masteredCount = masteryMap
      ? allChars.filter(ch => isTigerCharMastered(masteryMap[ch], rules)).length
      : undefined
    const remainingCount = masteredCount !== undefined
      ? allChars.length - masteredCount
      : undefined

    if (masteryMap && skipMastered && activeGroups.length === 0) {
      return {
        title: '虎码常用重码选重',
        text: '',
        isArticle: false,
        totalPoolSize: allChars.length,
        remainingCount: 0,
        masteredCount: allChars.length,
        allMastered: true,
      }
    }

    const groups = masteryMap
      ? (() => {
          const arr = [...activeGroups]
          for (let i = arr.length - 1; i > 0; i--) {
            const j = Math.floor(rng() * (i + 1))
            const tmp = arr[i]!
            arr[i] = arr[j]!
            arr[j] = tmp
          }
          return arr
        })()
      : shuffleArray(activeGroups)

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
      ...(masteryMap
        ? {
            totalPoolSize: allChars.length,
            remainingCount,
            masteredCount,
            allMastered: remainingCount === 0,
          }
        : {}),
    }
  }

  const preset = getTigerPresetPool(presetId, index, masteryMap, rules)
  if (preset) {
    if (presetId === 'tiger-weak' && preset.pool.length === 0) {
      return {
        title: preset.title,
        text: '',
        isArticle: false,
        totalPoolSize: 0,
        remainingCount: 0,
        masteredCount: 0,
        allMastered: true,
      }
    }

    if (masteryMap) {
      const selected = selectAdaptiveTigerPool(preset.pool, count, masteryMap, {
        skipMastered,
        rules,
        rng,
      })
      return {
        title: preset.title,
        text: selected.chars.join(''),
        isArticle: false,
        totalPoolSize: selected.stats.total,
        remainingCount: selected.stats.remaining,
        masteredCount: selected.stats.mastered,
        allMastered: selected.allMastered,
      }
    }

    return {
      title: preset.title,
      text: pickShuffledSequence(preset.pool, Math.max(1, count)),
      isArticle: false,
    }
  }

  const entries = index.tigerEntries
  const poolSize = 100
  const pool = entries.slice(0, poolSize).map(item => item[0])

  if (masteryMap) {
    const selected = selectAdaptiveTigerPool(pool, count, masteryMap, {
      skipMastered,
      rules,
      rng,
    })
    return {
      title: `高频前 ${poolSize} 字`,
      text: selected.chars.join(''),
      isArticle: false,
      totalPoolSize: selected.stats.total,
      remainingCount: selected.stats.remaining,
      masteredCount: selected.stats.mastered,
      allMastered: selected.allMastered,
    }
  }

  return {
    title: `高频前 ${poolSize} 字`,
    text: pickShuffledSequence(pool, Math.max(1, count)),
    isArticle: false,
  }
}
