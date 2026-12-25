export interface TigerKeyInfo {
  key: string
  oneKeyChar: string
  mainRoots: readonly string[]
}

/**
 * 虎码 26 键位速查表（一简字源自 MyRimeConfig/rime/tiger.dict.yaml，主字根源自 opencc/hu_cf.txt）
 */
export const TIGER_KEYMAP: readonly TigerKeyInfo[] = [
  {
    key: 'q',
    oneKeyChar: '都',
    mainRoots: ['目', '田', '耳'],
  },
  {
    key: 'w',
    oneKeyChar: '得',
    mainRoots: ['宀', '冖', '五'],
  },
  {
    key: 'e',
    oneKeyChar: '也',
    mainRoots: ['木', '见', '干'],
  },
  {
    key: 'r',
    oneKeyChar: '了',
    mainRoots: ['又', '竹', '瓦'],
  },
  {
    key: 't',
    oneKeyChar: '我',
    mainRoots: ['衣', '雨', '斤'],
  },
  {
    key: 'y',
    oneKeyChar: '到',
    mainRoots: ['小', '车', '至'],
  },
  {
    key: 'u',
    oneKeyChar: '的',
    mainRoots: ['手', '工', '白'],
  },
  {
    key: 'i',
    oneKeyChar: '为',
    mainRoots: ['立', '舟', '糸'],
  },
  {
    key: 'o',
    oneKeyChar: '是',
    mainRoots: ['日', '自', '贝'],
  },
  {
    key: 'p',
    oneKeyChar: '行',
    mainRoots: ['走', '足', '刀'],
  },
  {
    key: 'a',
    oneKeyChar: '来',
    mainRoots: ['门', '丁', '丰'],
  },
  {
    key: 's',
    oneKeyChar: '说',
    mainRoots: ['言', '力', '止'],
  },
  {
    key: 'd',
    oneKeyChar: '中',
    mainRoots: ['口', '里', '民'],
  },
  {
    key: 'f',
    oneKeyChar: '一',
    mainRoots: ['一', '示', '亡'],
  },
  {
    key: 'g',
    oneKeyChar: '就',
    mainRoots: ['土', '士', '羊'],
  },
  {
    key: 'h',
    oneKeyChar: '道',
    mainRoots: ['心', '子', '八'],
  },
  {
    key: 'j',
    oneKeyChar: '人',
    mainRoots: ['人', '入', '斗'],
  },
  {
    key: 'k',
    oneKeyChar: '能',
    mainRoots: ['水', '氵', '寸'],
  },
  {
    key: 'l',
    oneKeyChar: '而',
    mainRoots: ['生', '方', '夕'],
  },
  {
    key: 'z',
    oneKeyChar: '可',
    mainRoots: ['金', '身', '豆'],
  },
  {
    key: 'x',
    oneKeyChar: '和',
    mainRoots: ['广', '厂', '鸟'],
  },
  {
    key: 'c',
    oneKeyChar: '不',
    mainRoots: ['火', '尸', '古'],
  },
  {
    key: 'v',
    oneKeyChar: '要',
    mainRoots: ['月', '山', '文'],
  },
  {
    key: 'b',
    oneKeyChar: '如',
    mainRoots: ['女', '面', '云'],
  },
  {
    key: 'n',
    oneKeyChar: '在',
    mainRoots: ['王', '十', '马'],
  },
  {
    key: 'm',
    oneKeyChar: '大',
    mainRoots: ['大', '石', '户'],
  },
] as const

/**
 * 拆分虎码最简码与被省略的尾码（用于提示区直观强化「出简不出全」记忆）
 * 示例：('eqh', 'eqhx') -> { code: 'eqh', omittedSuffix: 'x' }
 */
export function splitTigerCodeHint(
  shortestCode: string,
  fullCode: string,
): { code: string, omittedSuffix: string } {
  if (fullCode && fullCode.length > shortestCode.length && fullCode.startsWith(shortestCode)) {
    return {
      code: shortestCode,
      omittedSuffix: fullCode.slice(shortestCode.length),
    }
  }
  return {
    code: shortestCode,
    omittedSuffix: '',
  }
}
