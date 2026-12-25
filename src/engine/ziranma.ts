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

/**
 * 自然码双拼 26 键位图（用于虚拟键盘与双拼韵母速记训练）
 */
export const ZIRANMA_KEYMAP: readonly ZiranmaKeyInfo[] = [
  {
    key: 'q',
    finals: ['iu'],
  },
  {
    key: 'w',
    initial: 'w',
    finals: ['ia', 'ua'],
  },
  {
    key: 'e',
    finals: ['e'],
  },
  {
    key: 'r',
    initial: 'r',
    finals: ['uan', 'er'],
  },
  {
    key: 't',
    initial: 't',
    finals: ['ue', 've'],
  },
  {
    key: 'y',
    initial: 'y',
    finals: ['ing', 'uai'],
  },
  {
    key: 'u',
    initial: 'sh',
    finals: ['u'],
  },
  {
    key: 'i',
    initial: 'ch',
    finals: ['i'],
  },
  {
    key: 'o',
    finals: ['o', 'uo'],
  },
  {
    key: 'p',
    initial: 'p',
    finals: ['un', 'vn'],
  },
  {
    key: 'a',
    finals: ['a'],
  },
  {
    key: 's',
    initial: 's',
    finals: ['ong', 'iong'],
  },
  {
    key: 'd',
    initial: 'd',
    finals: ['iang', 'uang'],
  },
  {
    key: 'f',
    initial: 'f',
    finals: ['en'],
  },
  {
    key: 'g',
    initial: 'g',
    finals: ['eng'],
  },
  {
    key: 'h',
    initial: 'h',
    finals: ['ang'],
  },
  {
    key: 'j',
    initial: 'j',
    finals: ['an'],
  },
  {
    key: 'k',
    initial: 'k',
    finals: ['ao'],
  },
  {
    key: 'l',
    initial: 'l',
    finals: ['ai'],
  },
  {
    key: 'z',
    initial: 'z',
    finals: ['ei'],
  },
  {
    key: 'x',
    initial: 'x',
    finals: ['ie'],
  },
  {
    key: 'c',
    initial: 'c',
    finals: ['iao'],
  },
  {
    key: 'v',
    initial: 'zh',
    finals: ['ui', 'v'],
  },
  {
    key: 'b',
    initial: 'b',
    finals: ['ou'],
  },
  {
    key: 'n',
    initial: 'n',
    finals: ['in'],
  },
  {
    key: 'm',
    initial: 'm',
    finals: ['ian'],
  },
] as const
