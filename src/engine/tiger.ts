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
