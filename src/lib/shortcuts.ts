export type ShortcutId = 'restart' | 'nextGroup' | 'nextStep' | 'peekHint' | 'clearInput' | 'quickPick'

export interface ShortcutDef {
  id: ShortcutId
  key: string
  altKey?: string
  mod?: boolean
  label: string
  shortLabel: string
  action: string
  scope: string
}

/**
 * 全局快捷键唯一来源（Single Source of Truth）
 * 全部练习页、弹层提示、设置页说明均从这里读取。
 */
export const SHORTCUTS: Record<ShortcutId, ShortcutDef> = {
  restart: {
    id: 'restart',
    key: 'F4',
    label: 'F4',
    shortLabel: 'F4',
    action: '重打 / 重练本轮',
    scope: '全部练习页',
  },
  nextGroup: {
    id: 'nextGroup',
    key: 'F5',
    label: 'F5',
    shortLabel: 'F5',
    action: '换一组 / 下一组',
    scope: '全部练习页',
  },
  nextStep: {
    id: 'nextStep',
    key: 'Enter',
    label: 'Enter',
    shortLabel: 'Enter',
    action: '完成后继续 / 下一步',
    scope: '全部练习页',
  },
  peekHint: {
    id: 'peekHint',
    key: ' ',
    label: '空格',
    shortLabel: 'Space',
    action: '偷看提示 / 答案',
    scope: '双拼 · 字根直击',
  },
  clearInput: {
    id: 'clearInput',
    key: 'Escape',
    altKey: 'Backspace',
    label: 'Esc / Backspace',
    shortLabel: 'Esc',
    action: '清空当前输入 / 关闭弹层',
    scope: '全局',
  },
  quickPick: {
    id: 'quickPick',
    key: 'k',
    mod: true,
    label: 'Ctrl / ⌘ + K',
    shortLabel: '⌘K',
    action: '快速切换练习内容',
    scope: '练习台',
  },
}

export const SHORTCUT_LIST: readonly ShortcutDef[] = [
  SHORTCUTS.restart,
  SHORTCUTS.nextGroup,
  SHORTCUTS.nextStep,
  SHORTCUTS.peekHint,
  SHORTCUTS.clearInput,
  SHORTCUTS.quickPick,
]

export function isEditableEventTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== 'object')
    return false
  const el = target as { tagName?: string, isContentEditable?: boolean }
  if (el.isContentEditable)
    return true
  const tag = el.tagName?.toUpperCase()
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT'
}

export function matchesShortcut(e: KeyboardEvent, id: ShortcutId): boolean {
  const def = SHORTCUTS[id]
  if (def.mod) {
    return (e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === def.key
  }
  if (e.ctrlKey || e.metaKey || e.altKey)
    return false
  if (e.key === def.key)
    return true
  if (def.altKey && e.key === def.altKey)
    return true
  return false
}

export function isSpaceKey(e: KeyboardEvent): boolean {
  if (e.ctrlKey || e.metaKey || e.altKey)
    return false
  return e.key === ' ' || e.code === 'Space'
}

export function extractPhysicalLetter(e: KeyboardEvent): string | null {
  if (e.ctrlKey || e.metaKey || e.altKey)
    return null
  if (e.code && /^Key[A-Z]$/.test(e.code))
    return e.code[3]!.toLowerCase()
  if (e.key.length === 1 && /^[a-z]$/i.test(e.key))
    return e.key.toLowerCase()
  return null
}
