import type { DictionaryIndex } from './dictionary.ts'
import type { ZiranmaKeyInfo, ZiranmaResult } from './types.ts'

/**
 * 严格遵循 MyRimeConfig/rime/double_pinyin.schema.yaml 的 speller/algebra 规则
 */
function applyZiranmaTransforms(raw: string): string {
  return raw
    .replace(/^([aoe])(ng)?$/, '$1$1$2')
    .replace(/iu$/, 'Ⓠ')
    .replace(/[iu]a$/, 'Ⓦ')
    .replace(/[uv]an$/, 'Ⓡ')
    .replace(/[uv]e$/, 'Ⓣ')
    .replace(/(?:ing|uai)$/, 'Ⓨ')
    .replace(/^sh/, 'Ⓤ')
    .replace(/^ch/, 'Ⓘ')
    .replace(/^zh/, 'Ⓥ')
    .replace(/uo$/, 'Ⓞ')
    .replace(/[uv]n$/, 'Ⓟ')
    .replace(/(.)i?ong$/, '$1Ⓢ')
    .replace(/[iu]ang$/, 'Ⓓ')
    .replace(/(.)en$/, '$1Ⓕ')
    .replace(/(.)eng$/, '$1Ⓖ')
    .replace(/(.)ang$/, '$1Ⓗ')
    .replace(/ian$/, 'Ⓜ')
    .replace(/(.)an$/, '$1Ⓙ')
    .replace(/iao$/, 'Ⓒ')
    .replace(/(.)ao$/, '$1Ⓚ')
    .replace(/(.)ai$/, '$1Ⓛ')
    .replace(/(.)ei$/, '$1Ⓩ')
    .replace(/ie$/, 'Ⓧ')
    .replace(/ui$/, 'Ⓥ')
    .replace(/(.)ou$/, '$1Ⓑ')
    .replace(/in$/, 'Ⓝ')
    .replaceAll('Ⓠ', 'q')
    .replaceAll('Ⓦ', 'w')
    .replaceAll('Ⓡ', 'r')
    .replaceAll('Ⓣ', 't')
    .replaceAll('Ⓨ', 'y')
    .replaceAll('Ⓤ', 'u')
    .replaceAll('Ⓘ', 'i')
    .replaceAll('Ⓞ', 'o')
    .replaceAll('Ⓟ', 'p')
    .replaceAll('Ⓢ', 's')
    .replaceAll('Ⓓ', 'd')
    .replaceAll('Ⓕ', 'f')
    .replaceAll('Ⓖ', 'g')
    .replaceAll('Ⓗ', 'h')
    .replaceAll('Ⓜ', 'm')
    .replaceAll('Ⓙ', 'j')
    .replaceAll('Ⓒ', 'c')
    .replaceAll('Ⓚ', 'k')
    .replaceAll('Ⓛ', 'l')
    .replaceAll('Ⓩ', 'z')
    .replaceAll('Ⓧ', 'x')
    .replaceAll('Ⓥ', 'v')
    .replaceAll('Ⓑ', 'b')
    .replaceAll('Ⓝ', 'n')
}

export function pinyinToZiranma(pinyin: string): ZiranmaResult {
  const normalized = pinyin.trim().toLowerCase().replaceAll('ü', 'v')
  const primary = applyZiranmaTransforms(normalized)
  const accepted: string[] = [primary]

  // derive/^([jqxy])u$/$1v/
  if (/^[jqxy]u$/.test(normalized)) {
    const derived = applyZiranmaTransforms(normalized.replace(/u$/, 'v'))
    if (!accepted.includes(derived))
      accepted.push(derived)
  }

  // derive/^([aoe])([ioun])$/$1$1$2/
  if (/^[aoe][ioun]$/.test(normalized)) {
    const derived = applyZiranmaTransforms(`${normalized[0]}${normalized}`)
    if (!accepted.includes(derived))
      accepted.push(derived)
  }

  return {
    primary,
    accepted,
    initialKey: primary[0] ?? '',
    finalKey: primary[1] ?? primary[0] ?? '',
  }
}

export function isZeroInitialPinyin(pinyin: string): boolean {
  return /^[aoe]/i.test(pinyin.trim())
}

export function splitPinyinParts(pinyin: string): {
  initial: string
  final: string
  isZeroInitial: boolean
} {
  const normalized = pinyin.trim().toLowerCase().replaceAll('ü', 'v')
  if (isZeroInitialPinyin(normalized)) {
    return {
      initial: '',
      final: normalized,
      isZeroInitial: true,
    }
  }
  const match = normalized.match(/^(zh|ch|sh|[bp-tj-nfdghxzcyw])(.*)$/)
  if (!match) {
    return {
      initial: '',
      final: normalized,
      isZeroInitial: true,
    }
  }
  return {
    initial: match[1] ?? '',
    final: match[2] ?? '',
    isZeroInitial: false,
  }
}

export const ZIRANMA_QWERTY_ROWS = [
  [
    'q',
    'w',
    'e',
    'r',
    't',
    'y',
    'u',
    'i',
    'o',
    'p',
  ],
  [
    'a',
    's',
    'd',
    'f',
    'g',
    'h',
    'j',
    'k',
    'l',
  ],
  ['z', 'x', 'c', 'v', 'b', 'n', 'm'],
] as const

export const ZIRANMA_KEYMAP: readonly ZiranmaKeyInfo[] = [
  {
    key: 'q',
    row: 0,
    hand: 'left',
    finals: ['iu'],
    mnemonic: '秋(Q) iu',
  },
  {
    key: 'w',
    row: 0,
    hand: 'left',
    initial: 'w',
    finals: ['ia', 'ua'],
    mnemonic: '娃(W) ia / ua',
  },
  {
    key: 'e',
    row: 0,
    hand: 'left',
    finals: ['e'],
    mnemonic: '单拼 e（ee = e）',
  },
  {
    key: 'r',
    row: 0,
    hand: 'left',
    initial: 'r',
    finals: ['uan', 'er'],
    mnemonic: '软(R) uan / er',
  },
  {
    key: 't',
    row: 0,
    hand: 'left',
    initial: 't',
    finals: ['ue', 've'],
    mnemonic: '月(T) ue / üe',
  },
  {
    key: 'y',
    row: 0,
    hand: 'right',
    initial: 'y',
    finals: ['ing', 'uai'],
    mnemonic: '英快(Y) ing / uai',
  },
  {
    key: 'u',
    row: 0,
    hand: 'right',
    initial: 'sh',
    isSpecialInitial: true,
    finals: ['u'],
    mnemonic: 'sh 开头 · 单拼 u',
  },
  {
    key: 'i',
    row: 0,
    hand: 'right',
    initial: 'ch',
    isSpecialInitial: true,
    finals: ['i'],
    mnemonic: 'ch 开头 · 单拼 i',
  },
  {
    key: 'o',
    row: 0,
    hand: 'right',
    finals: ['o', 'uo'],
    mnemonic: '我(O) o / uo',
  },
  {
    key: 'p',
    row: 0,
    hand: 'right',
    initial: 'p',
    finals: ['un', 'vn'],
    mnemonic: '云(P) un / ün',
  },
  {
    key: 'a',
    row: 1,
    hand: 'left',
    finals: ['a'],
    mnemonic: '单拼 a（aa = a）',
  },
  {
    key: 's',
    row: 1,
    hand: 'left',
    initial: 's',
    finals: ['ong', 'iong'],
    mnemonic: '松(S) ong / iong',
  },
  {
    key: 'd',
    row: 1,
    hand: 'left',
    initial: 'd',
    finals: ['iang', 'uang'],
    mnemonic: '两(D) iang / uang',
  },
  {
    key: 'f',
    row: 1,
    hand: 'left',
    initial: 'f',
    finals: ['en'],
    mnemonic: '分(F) en',
  },
  {
    key: 'g',
    row: 1,
    hand: 'left',
    initial: 'g',
    finals: ['eng'],
    mnemonic: '更(G) eng',
  },
  {
    key: 'h',
    row: 1,
    hand: 'right',
    initial: 'h',
    finals: ['ang'],
    mnemonic: '航(H) ang',
  },
  {
    key: 'j',
    row: 1,
    hand: 'right',
    initial: 'j',
    finals: ['an'],
    mnemonic: '安(J) an',
  },
  {
    key: 'k',
    row: 1,
    hand: 'right',
    initial: 'k',
    finals: ['ao'],
    mnemonic: '靠(K) ao',
  },
  {
    key: 'l',
    row: 1,
    hand: 'right',
    initial: 'l',
    finals: ['ai'],
    mnemonic: '来(L) ai',
  },
  {
    key: 'z',
    row: 2,
    hand: 'left',
    initial: 'z',
    finals: ['ei'],
    mnemonic: '飞(Z) ei',
  },
  {
    key: 'x',
    row: 2,
    hand: 'left',
    initial: 'x',
    finals: ['ie'],
    mnemonic: '些(X) ie',
  },
  {
    key: 'c',
    row: 2,
    hand: 'left',
    initial: 'c',
    finals: ['iao'],
    mnemonic: '小(C) iao',
  },
  {
    key: 'v',
    row: 2,
    hand: 'left',
    initial: 'zh',
    isSpecialInitial: true,
    finals: ['ui', 'v'],
    mnemonic: 'zh 开头 · ui / ü',
  },
  {
    key: 'b',
    row: 2,
    hand: 'right',
    initial: 'b',
    finals: ['ou'],
    mnemonic: '口(B) ou',
  },
  {
    key: 'n',
    row: 2,
    hand: 'right',
    initial: 'n',
    finals: ['in'],
    mnemonic: '心(N) in',
  },
  {
    key: 'm',
    row: 2,
    hand: 'right',
    initial: 'm',
    finals: ['ian'],
    mnemonic: '面(M) ian',
  },
] as const

export const ZIRANMA_KEY_BY_CHAR: ReadonlyMap<string, ZiranmaKeyInfo> = new Map(
  ZIRANMA_KEYMAP.map(item => [item.key, item]),
)

export interface ZiranmaZeroInitialRule {
  syllable: string
  code: string
  acceptedCodes: readonly string[]
  ruleGroup: '1 个字母按两下' | '2 个字母直接打' | '3 个字母：首字母 + 码表键'
  sampleChar: string
  mnemonic: string
}

export const ZIRANMA_ZERO_INITIAL_RULES: readonly ZiranmaZeroInitialRule[] = [
  {
    syllable: 'a',
    code: 'aa',
    acceptedCodes: ['aa'],
    ruleGroup: '1 个字母按两下',
    sampleChar: '啊',
    mnemonic: 'a 按两下 → aa',
  },
  {
    syllable: 'o',
    code: 'oo',
    acceptedCodes: ['oo'],
    ruleGroup: '1 个字母按两下',
    sampleChar: '哦',
    mnemonic: 'o 按两下 → oo',
  },
  {
    syllable: 'e',
    code: 'ee',
    acceptedCodes: ['ee'],
    ruleGroup: '1 个字母按两下',
    sampleChar: '鹅',
    mnemonic: 'e 按两下 → ee',
  },
  {
    syllable: 'ai',
    code: 'ai',
    acceptedCodes: ['ai', 'al'],
    ruleGroup: '2 个字母直接打',
    sampleChar: '爱',
    mnemonic: '直接打 ai（al 也能出）',
  },
  {
    syllable: 'an',
    code: 'an',
    acceptedCodes: ['an', 'aj'],
    ruleGroup: '2 个字母直接打',
    sampleChar: '安',
    mnemonic: '直接打 an（aj 也能出）',
  },
  {
    syllable: 'ao',
    code: 'ao',
    acceptedCodes: ['ao', 'ak'],
    ruleGroup: '2 个字母直接打',
    sampleChar: '奥',
    mnemonic: '直接打 ao（ak 也能出）',
  },
  {
    syllable: 'ei',
    code: 'ei',
    acceptedCodes: ['ei', 'ez'],
    ruleGroup: '2 个字母直接打',
    sampleChar: '诶',
    mnemonic: '直接打 ei（ez 也能出）',
  },
  {
    syllable: 'en',
    code: 'en',
    acceptedCodes: ['en', 'ef'],
    ruleGroup: '2 个字母直接打',
    sampleChar: '嗯',
    mnemonic: '直接打 en（ef 也能出）',
  },
  {
    syllable: 'er',
    code: 'er',
    acceptedCodes: ['er'],
    ruleGroup: '2 个字母直接打',
    sampleChar: '而',
    mnemonic: '直接打 er',
  },
  {
    syllable: 'ou',
    code: 'ou',
    acceptedCodes: ['ou', 'ob'],
    ruleGroup: '2 个字母直接打',
    sampleChar: '欧',
    mnemonic: '直接打 ou（ob 也能出）',
  },
  {
    syllable: 'ang',
    code: 'ah',
    acceptedCodes: ['ah'],
    ruleGroup: '3 个字母：首字母 + 码表键',
    sampleChar: '昂',
    mnemonic: 'a + h（ang 对应 h）',
  },
  {
    syllable: 'eng',
    code: 'eg',
    acceptedCodes: ['eg'],
    ruleGroup: '3 个字母：首字母 + 码表键',
    sampleChar: '鞥',
    mnemonic: 'e + g（eng 对应 g）',
  },
] as const

export const ZIRANMA_ROW_MNEMONICS = [
  {
    title: '上排键位（Q – P）',
    badge: '7 个组合',
    text: '秋(Q) iu · 娃(W) ia/ua · 软(R) uan/er · 月(T) ue/üe · 快英(Y) uai/ing · 我(O) o/uo · 云(P) un/ün',
  },
  {
    title: '中排键位（A – L）',
    badge: '8 个组合',
    text: '松(S) ong/iong · 两(D) iang/uang · 分(F) en · 更(G) eng · 航(H) ang · 安(J) an · 靠(K) ao · 来(L) ai',
  },
  {
    title: '下排键位（Z – M）',
    badge: '7 个组合',
    text: '飞(Z) ei · 些(X) ie · 小(C) iao · 追(V) ui/ü · 口(B) ou · 心(N) in · 面(M) ian',
  },
] as const

export interface ZiranmaWordPrompt {
  id: string
  char: string
  syllable: string
  primaryCode: string
  acceptedCodes: readonly string[]
  initialKey: string
  finalKey: string
  sampleChars: string[]
  subLabel?: string
  mnemonic?: string
  weight: number
  isTransformed: boolean
}

export interface ZiranmaKeyLessonDef {
  id: string
  stepLabel: string
  title: string
  badge: string
  description: string
  items: readonly ZiranmaWordPrompt[]
}

export function describeZiranmaBreakdown(syllable: string): string {
  const normalized = syllable.trim().toLowerCase().replaceAll('ü', 'v')
  const zr = pinyinToZiranma(normalized)
  const parts = splitPinyinParts(normalized)
  const compatSuffix = zr.accepted.length > 1
    ? `（兼容 ${zr.accepted.slice(1).join('/')}）`
    : ''

  if (parts.isZeroInitial) {
    if (normalized.length === 1)
      return `1 个字母，重复按两下${compatSuffix}`
    if (normalized.length === 2)
      return `2 个字母直接按${compatSuffix}`
    if (normalized === 'ang')
      return `首字母 a，ang → h${compatSuffix}`
    if (normalized === 'eng')
      return `首字母 e，eng → g${compatSuffix}`
    return `首字母 ${zr.initialKey}，${normalized} → ${zr.finalKey}${compatSuffix}`
  }

  const initLabel = (parts.initial === 'ch' || parts.initial === 'sh' || parts.initial === 'zh')
    ? `${parts.initial} → ${zr.initialKey}`
    : `${parts.initial} 不变`
  const displayFinal = parts.final === 've'
    ? 'üe'
    : (parts.final === 'vn'
        ? 'ün'
        : (parts.final === 'v'
            ? 'ü'
            : parts.final))
  const finalLabel = parts.final === zr.finalKey
    ? `${displayFinal} 不变`
    : `${displayFinal} → ${zr.finalKey}`
  return `${initLabel}，${finalLabel}${compatSuffix}`
}

function makeLessonPrompt(spec: {
  id: string
  char: string
  syllable: string
  subLabel: string
  mnemonic?: string
}): ZiranmaWordPrompt {
  const zr = pinyinToZiranma(spec.syllable)
  return {
    id: spec.id,
    char: spec.char,
    syllable: spec.syllable,
    primaryCode: zr.primary,
    acceptedCodes: zr.accepted,
    initialKey: zr.initialKey,
    finalKey: zr.finalKey,
    sampleChars: [spec.char],
    subLabel: spec.subLabel,
    mnemonic: describeZiranmaBreakdown(spec.syllable),
    weight: 1000,
    isTransformed: zr.primary !== spec.syllable,
  }
}

const IUV_ITEMS: readonly ZiranmaWordPrompt[] = [
  makeLessonPrompt({
    id: 'iuv-chi',
    char: '吃',
    syllable: 'chi',
    subLabel: '特殊开头练习',
    mnemonic: 'ch → i，i 不变',
  }),
  makeLessonPrompt({
    id: 'iuv-cheng',
    char: '成',
    syllable: 'cheng',
    subLabel: '特殊开头练习',
    mnemonic: 'ch → i，eng → g',
  }),
  makeLessonPrompt({
    id: 'iuv-chang',
    char: '长',
    syllable: 'chang',
    subLabel: '特殊开头练习',
    mnemonic: 'ch → i，ang → h',
  }),
  makeLessonPrompt({
    id: 'iuv-chu',
    char: '出',
    syllable: 'chu',
    subLabel: '特殊开头练习',
    mnemonic: 'ch → i，u 不变',
  }),
  makeLessonPrompt({
    id: 'iuv-shang',
    char: '上',
    syllable: 'shang',
    subLabel: '特殊开头练习',
    mnemonic: 'sh → u，ang → h',
  }),
  makeLessonPrompt({
    id: 'iuv-shi',
    char: '是',
    syllable: 'shi',
    subLabel: '特殊开头练习',
    mnemonic: 'sh → u，i 不变',
  }),
  makeLessonPrompt({
    id: 'iuv-shuo',
    char: '说',
    syllable: 'shuo',
    subLabel: '特殊开头练习',
    mnemonic: 'sh → u，uo → o',
  }),
  makeLessonPrompt({
    id: 'iuv-sheng',
    char: '生',
    syllable: 'sheng',
    subLabel: '特殊开头练习',
    mnemonic: 'sh → u，eng → g',
  }),
  makeLessonPrompt({
    id: 'iuv-zhong',
    char: '中',
    syllable: 'zhong',
    subLabel: '特殊开头练习',
    mnemonic: 'zh → v，ong → s',
  }),
  makeLessonPrompt({
    id: 'iuv-zhe',
    char: '这',
    syllable: 'zhe',
    subLabel: '特殊开头练习',
    mnemonic: 'zh → v，e 不变',
  }),
  makeLessonPrompt({
    id: 'iuv-zhi',
    char: '知',
    syllable: 'zhi',
    subLabel: '特殊开头练习',
    mnemonic: 'zh → v，i 不变',
  }),
  makeLessonPrompt({
    id: 'iuv-zhu',
    char: '主',
    syllable: 'zhu',
    subLabel: '特殊开头练习',
    mnemonic: 'zh → v，u 不变',
  }),
]

const TOP_ROW_ITEMS: readonly ZiranmaWordPrompt[] = [
  makeLessonPrompt({
    id: 'top-qiu',
    char: '秋',
    syllable: 'qiu',
    subLabel: '上排键位',
    mnemonic: 'iu → q',
  }),
  makeLessonPrompt({
    id: 'top-jiu',
    char: '就',
    syllable: 'jiu',
    subLabel: '上排键位',
    mnemonic: 'iu → q',
  }),
  makeLessonPrompt({
    id: 'top-jia',
    char: '家',
    syllable: 'jia',
    subLabel: '上排键位',
    mnemonic: 'ia → w',
  }),
  makeLessonPrompt({
    id: 'top-hua',
    char: '花',
    syllable: 'hua',
    subLabel: '上排键位',
    mnemonic: 'ua → w',
  }),
  makeLessonPrompt({
    id: 'top-ruan',
    char: '软',
    syllable: 'ruan',
    subLabel: '上排键位',
    mnemonic: 'uan → r',
  }),
  makeLessonPrompt({
    id: 'top-quan',
    char: '全',
    syllable: 'quan',
    subLabel: '上排键位',
    mnemonic: 'uan → r',
  }),
  makeLessonPrompt({
    id: 'top-yue',
    char: '月',
    syllable: 'yue',
    subLabel: '上排键位',
    mnemonic: 'ue → t',
  }),
  makeLessonPrompt({
    id: 'top-xue',
    char: '学',
    syllable: 'xue',
    subLabel: '上排键位',
    mnemonic: 'ue → t',
  }),
  makeLessonPrompt({
    id: 'top-ming',
    char: '明',
    syllable: 'ming',
    subLabel: '上排键位',
    mnemonic: 'ing → y',
  }),
  makeLessonPrompt({
    id: 'top-kuai',
    char: '快',
    syllable: 'kuai',
    subLabel: '上排键位',
    mnemonic: 'uai → y',
  }),
  makeLessonPrompt({
    id: 'top-guo',
    char: '国',
    syllable: 'guo',
    subLabel: '上排键位',
    mnemonic: 'uo → o',
  }),
  makeLessonPrompt({
    id: 'top-shuo',
    char: '说',
    syllable: 'shuo',
    subLabel: '上排键位',
    mnemonic: 'sh → u，uo → o',
  }),
  makeLessonPrompt({
    id: 'top-yun',
    char: '云',
    syllable: 'yun',
    subLabel: '上排键位',
    mnemonic: 'un → p',
  }),
  makeLessonPrompt({
    id: 'top-chun',
    char: '春',
    syllable: 'chun',
    subLabel: '上排键位',
    mnemonic: 'ch → i，un → p',
  }),
]

const HOME_ROW_ITEMS: readonly ZiranmaWordPrompt[] = [
  makeLessonPrompt({
    id: 'home-zhong',
    char: '中',
    syllable: 'zhong',
    subLabel: '中排键位',
    mnemonic: 'zh → v，ong → s',
  }),
  makeLessonPrompt({
    id: 'home-xiong',
    char: '兄',
    syllable: 'xiong',
    subLabel: '中排键位',
    mnemonic: 'iong → s',
  }),
  makeLessonPrompt({
    id: 'home-xiang',
    char: '想',
    syllable: 'xiang',
    subLabel: '中排键位',
    mnemonic: 'iang → d',
  }),
  makeLessonPrompt({
    id: 'home-guang',
    char: '光',
    syllable: 'guang',
    subLabel: '中排键位',
    mnemonic: 'uang → d',
  }),
  makeLessonPrompt({
    id: 'home-men',
    char: '门',
    syllable: 'men',
    subLabel: '中排键位',
    mnemonic: 'en → f',
  }),
  makeLessonPrompt({
    id: 'home-ren',
    char: '人',
    syllable: 'ren',
    subLabel: '中排键位',
    mnemonic: 'en → f',
  }),
  makeLessonPrompt({
    id: 'home-geng',
    char: '更',
    syllable: 'geng',
    subLabel: '中排键位',
    mnemonic: 'eng → g',
  }),
  makeLessonPrompt({
    id: 'home-sheng',
    char: '生',
    syllable: 'sheng',
    subLabel: '中排键位',
    mnemonic: 'sh → u，eng → g',
  }),
  makeLessonPrompt({
    id: 'home-shang',
    char: '上',
    syllable: 'shang',
    subLabel: '中排键位',
    mnemonic: 'sh → u，ang → h',
  }),
  makeLessonPrompt({
    id: 'home-chang',
    char: '长',
    syllable: 'chang',
    subLabel: '中排键位',
    mnemonic: 'ch → i，ang → h',
  }),
  makeLessonPrompt({
    id: 'home-kan',
    char: '看',
    syllable: 'kan',
    subLabel: '中排键位',
    mnemonic: 'an → j',
  }),
  makeLessonPrompt({
    id: 'home-dan',
    char: '但',
    syllable: 'dan',
    subLabel: '中排键位',
    mnemonic: 'an → j',
  }),
  makeLessonPrompt({
    id: 'home-hao',
    char: '好',
    syllable: 'hao',
    subLabel: '中排键位',
    mnemonic: 'ao → k',
  }),
  makeLessonPrompt({
    id: 'home-dao',
    char: '道',
    syllable: 'dao',
    subLabel: '中排键位',
    mnemonic: 'ao → k',
  }),
  makeLessonPrompt({
    id: 'home-lai',
    char: '来',
    syllable: 'lai',
    subLabel: '中排键位',
    mnemonic: 'ai → l',
  }),
  makeLessonPrompt({
    id: 'home-zai',
    char: '在',
    syllable: 'zai',
    subLabel: '中排键位',
    mnemonic: 'ai → l',
  }),
]

const BOTTOM_ROW_ITEMS: readonly ZiranmaWordPrompt[] = [
  makeLessonPrompt({
    id: 'bot-fei',
    char: '飞',
    syllable: 'fei',
    subLabel: '下排键位',
    mnemonic: 'ei → z',
  }),
  makeLessonPrompt({
    id: 'bot-mei',
    char: '没',
    syllable: 'mei',
    subLabel: '下排键位',
    mnemonic: 'ei → z',
  }),
  makeLessonPrompt({
    id: 'bot-xie',
    char: '写',
    syllable: 'xie',
    subLabel: '下排键位',
    mnemonic: 'ie → x',
  }),
  makeLessonPrompt({
    id: 'bot-bie',
    char: '别',
    syllable: 'bie',
    subLabel: '下排键位',
    mnemonic: 'ie → x',
  }),
  makeLessonPrompt({
    id: 'bot-xiao',
    char: '小',
    syllable: 'xiao',
    subLabel: '下排键位',
    mnemonic: 'iao → c',
  }),
  makeLessonPrompt({
    id: 'bot-yao',
    char: '要',
    syllable: 'yao',
    subLabel: '下排键位',
    mnemonic: 'iao → c',
  }),
  makeLessonPrompt({
    id: 'bot-dui',
    char: '对',
    syllable: 'dui',
    subLabel: '下排键位',
    mnemonic: 'ui → v',
  }),
  makeLessonPrompt({
    id: 'bot-shui',
    char: '水',
    syllable: 'shui',
    subLabel: '下排键位',
    mnemonic: 'sh → u，ui → v',
  }),
  makeLessonPrompt({
    id: 'bot-kou',
    char: '口',
    syllable: 'kou',
    subLabel: '下排键位',
    mnemonic: 'ou → b',
  }),
  makeLessonPrompt({
    id: 'bot-you',
    char: '有',
    syllable: 'you',
    subLabel: '下排键位',
    mnemonic: 'ou → b',
  }),
  makeLessonPrompt({
    id: 'bot-xin',
    char: '心',
    syllable: 'xin',
    subLabel: '下排键位',
    mnemonic: 'in → n',
  }),
  makeLessonPrompt({
    id: 'bot-jin',
    char: '今',
    syllable: 'jin',
    subLabel: '下排键位',
    mnemonic: 'in → n',
  }),
  makeLessonPrompt({
    id: 'bot-tian',
    char: '天',
    syllable: 'tian',
    subLabel: '下排键位',
    mnemonic: 'ian → m',
  }),
  makeLessonPrompt({
    id: 'bot-mian',
    char: '面',
    syllable: 'mian',
    subLabel: '下排键位',
    mnemonic: 'ian → m',
  }),
]

const AOE_ITEMS: readonly ZiranmaWordPrompt[] = ZIRANMA_ZERO_INITIAL_RULES.map(rule =>
  makeLessonPrompt({
    id: `aoe-${rule.syllable}`,
    char: rule.sampleChar,
    syllable: rule.syllable,
    subLabel: rule.ruleGroup,
    mnemonic: rule.mnemonic,
  }),
)

const ALL_KEYS_ITEMS: readonly ZiranmaWordPrompt[] = [
  IUV_ITEMS[0]!, // 吃 chi
  IUV_ITEMS[4]!, // 上 shang
  IUV_ITEMS[8]!, // 中 zhong
  TOP_ROW_ITEMS[0]!, // 秋 qiu
  TOP_ROW_ITEMS[2]!, // 家 jia
  TOP_ROW_ITEMS[4]!, // 软 ruan
  TOP_ROW_ITEMS[6]!, // 月 yue
  TOP_ROW_ITEMS[8]!, // 明 ming
  TOP_ROW_ITEMS[10]!, // 国 guo
  TOP_ROW_ITEMS[12]!, // 云 yun
  HOME_ROW_ITEMS[1]!, // 兄 xiong
  HOME_ROW_ITEMS[2]!, // 想 xiang
  HOME_ROW_ITEMS[4]!, // 门 men
  HOME_ROW_ITEMS[6]!, // 更 geng
  HOME_ROW_ITEMS[9]!, // 长 chang
  HOME_ROW_ITEMS[10]!, // 看 kan
  HOME_ROW_ITEMS[12]!, // 好 hao
  HOME_ROW_ITEMS[14]!, // 来 lai
  BOTTOM_ROW_ITEMS[0]!, // 飞 fei
  BOTTOM_ROW_ITEMS[2]!, // 写 xie
  BOTTOM_ROW_ITEMS[4]!, // 小 xiao
  BOTTOM_ROW_ITEMS[6]!, // 对 dui
  BOTTOM_ROW_ITEMS[8]!, // 口 kou
  BOTTOM_ROW_ITEMS[10]!, // 心 xin
  BOTTOM_ROW_ITEMS[12]!, // 天 tian
]

export const ZIRANMA_KEY_LESSONS: readonly ZiranmaKeyLessonDef[] = [
  {
    id: 'lesson-iuv',
    stepLabel: '特殊开头',
    title: 'i / u / v',
    badge: '12 字双键',
    description: '围绕 i=ch、u=sh、v=zh 三个特殊开头，直接打完整两键汉字。',
    items: IUV_ITEMS,
  },
  {
    id: 'lesson-top-row',
    stepLabel: '上排',
    title: 'Q – P',
    badge: '14 字双键',
    description: 'iu / ia / ua / uan / ue / ing / uai / uo / un 的完整两键汉字练习。',
    items: TOP_ROW_ITEMS,
  },
  {
    id: 'lesson-home-row',
    stepLabel: '中排',
    title: 'A – L',
    badge: '16 字双键',
    description: 'ong / iang / en / eng / ang / an / ao / ai 的完整两键汉字练习。',
    items: HOME_ROW_ITEMS,
  },
  {
    id: 'lesson-bottom-row',
    stepLabel: '下排',
    title: 'Z – M',
    badge: '14 字双键',
    description: 'ei / ie / iao / ui / ou / in / ian 的完整两键汉字练习。',
    items: BOTTOM_ROW_ITEMS,
  },
  {
    id: 'lesson-aoe',
    stepLabel: 'a/o/e 开头',
    title: 'aa / oo / ee',
    badge: '12 字双键',
    description: '1 个字母重复打（aa/oo/ee），2 个字母直接打，ang/eng 为 ah/eg。',
    items: AOE_ITEMS,
  },
  {
    id: 'lesson-all-keys',
    stepLabel: '全表混练',
    title: '全部 25 字',
    badge: '乱序',
    description: '覆盖 i/u/v 和上中下三排，每个键位打完整两键汉字。',
    items: ALL_KEYS_ITEMS,
  },
] as const

export function getZiranmaLessonById(lessonId: string): ZiranmaKeyLessonDef {
  return ZIRANMA_KEY_LESSONS.find(item => item.id === lessonId) ?? ZIRANMA_KEY_LESSONS[0]!
}

export function getNextZiranmaLesson(lessonId: string): ZiranmaKeyLessonDef | null {
  const idx = ZIRANMA_KEY_LESSONS.findIndex(item => item.id === lessonId)
  if (idx === -1 || idx + 1 >= ZIRANMA_KEY_LESSONS.length)
    return null
  return ZIRANMA_KEY_LESSONS[idx + 1] ?? null
}

function shuffleItems<T>(items: readonly T[]): T[] {
  const arr = [...items]
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const tmp = arr[i]!
    arr[i] = arr[j]!
    arr[j] = tmp
  }
  return arr
}

export function buildLessonItems(
  lessonId: string,
  index?: DictionaryIndex,
): ZiranmaWordPrompt[] {
  const lesson = getZiranmaLessonById(lessonId)
  const enriched = lesson.items.map((item) => {
    if (!index)
      return item
    const chars = index.charsByPinyin.get(item.syllable)
    if (!chars || chars.length === 0)
      return item
    const sampleChars = [
      item.char,
      ...chars.filter(c => c !== item.char),
    ].slice(0, 4)
    return {
      ...item,
      sampleChars,
    }
  })

  return shuffleItems(enriched)
}

export function buildZiranmaPracticePool(
  index: DictionaryIndex,
  options?: {
    filterKey?: string
    limit?: number
    shuffle?: boolean
  },
): ZiranmaWordPrompt[] {
  const grouped = new Map<string, {
    weight: number
    chars: Array<{ char: string, weight: number }>
  }>()

  for (const [char, pinyins, weight] of index.pinyinEntries) {
    const primaryPy = pinyins[0]
    if (!primaryPy)
      continue
    const normalized = primaryPy.trim().toLowerCase().replaceAll('ü', 'v')
    if (!/^[a-z]+$/.test(normalized))
      continue
    let bucket = grouped.get(normalized)
    if (!bucket) {
      bucket = { weight: 0, chars: [] }
      grouped.set(normalized, bucket)
    }
    bucket.weight += weight
    bucket.chars.push({ char, weight })
  }

  const filterKey = options?.filterKey?.toLowerCase()
  const items: ZiranmaWordPrompt[] = []
  for (const [syllable, bucket] of grouped.entries()) {
    const zr = pinyinToZiranma(syllable)
    const isTransformed = zr.primary !== syllable
    if (filterKey) {
      if (zr.initialKey !== filterKey && zr.finalKey !== filterKey)
        continue
    }
    else if (!isTransformed) {
      continue
    }
    bucket.chars.sort((a, b) => b.weight - a.weight)
    const sampleChars = bucket.chars.slice(0, 4).map(c => c.char)
    items.push({
      id: `pool-${syllable}`,
      char: sampleChars[0]!,
      syllable,
      primaryCode: zr.primary,
      acceptedCodes: zr.accepted,
      initialKey: zr.initialKey,
      finalKey: zr.finalKey,
      sampleChars,
      mnemonic: describeZiranmaBreakdown(syllable),
      weight: bucket.weight,
      isTransformed,
    })
  }

  items.sort((a, b) => {
    if (filterKey) {
      const aMatch = Number(a.finalKey === filterKey)
      const bMatch = Number(b.finalKey === filterKey)
      if (aMatch !== bMatch)
        return bMatch - aMatch
    }
    if (a.isTransformed !== b.isTransformed)
      return Number(b.isTransformed) - Number(a.isTransformed)
    return b.weight - a.weight
  })

  const limit = options?.limit ?? 30
  const sliced = limit > 0
    ? items.slice(0, limit)
    : items
  return options?.shuffle === false
    ? sliced
    : shuffleItems(sliced)
}
