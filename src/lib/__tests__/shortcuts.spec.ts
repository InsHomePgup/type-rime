import { describe, expect, it } from 'vitest'
import {
  extractPhysicalLetter,
  isEditableEventTarget,
  isSpaceKey,
  matchesShortcut,
  SHORTCUT_LIST,
  SHORTCUTS,
} from '../shortcuts'

function keyEvent(init: Partial<KeyboardEvent>): KeyboardEvent {
  return {
    key: '',
    code: '',
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    shiftKey: false,
    ...init,
  } as KeyboardEvent
}

describe('global shortcuts single source of truth', () => {
  it('defines all 6 shortcuts in SHORTCUT_LIST', () => {
    expect(SHORTCUT_LIST.map(s => s.id)).toEqual([
      'restart',
      'nextGroup',
      'nextStep',
      'peekHint',
      'clearInput',
      'quickPick',
    ])
    expect(SHORTCUTS.restart.key).toBe('F4')
    expect(SHORTCUTS.nextGroup.key).toBe('F5')
    expect(SHORTCUTS.nextStep.key).toBe('Enter')
    expect(SHORTCUTS.peekHint.key).toBe(' ')
  })

  it('matches each shortcut accurately and rejects unexpected modifiers', () => {
    expect(matchesShortcut(keyEvent({ key: 'F4' }), 'restart')).toBe(true)
    expect(matchesShortcut(keyEvent({ key: 'F4', ctrlKey: true }), 'restart')).toBe(false)

    expect(matchesShortcut(keyEvent({ key: 'F5' }), 'nextGroup')).toBe(true)
    expect(matchesShortcut(keyEvent({ key: 'F5', altKey: true }), 'nextGroup')).toBe(false)

    expect(matchesShortcut(keyEvent({ key: 'Enter' }), 'nextStep')).toBe(true)
    expect(matchesShortcut(keyEvent({ key: 'Enter', metaKey: true }), 'nextStep')).toBe(false)

    expect(matchesShortcut(keyEvent({ key: ' ' }), 'peekHint')).toBe(true)
    expect(matchesShortcut(keyEvent({ key: ' ', ctrlKey: true }), 'peekHint')).toBe(false)

    expect(isSpaceKey(keyEvent({ key: ' ' }))).toBe(true)
    expect(isSpaceKey(keyEvent({ code: 'Space' }))).toBe(true)
    expect(isSpaceKey(keyEvent({ key: ' ', shiftKey: true }))).toBe(true)
    expect(isSpaceKey(keyEvent({ key: ' ', ctrlKey: true }))).toBe(false)
    expect(isSpaceKey(keyEvent({ key: 'Enter', code: 'Enter' }))).toBe(false)

    expect(matchesShortcut(keyEvent({ key: 'Escape' }), 'clearInput')).toBe(true)
    expect(matchesShortcut(keyEvent({ key: 'Backspace' }), 'clearInput')).toBe(true)
    expect(matchesShortcut(keyEvent({ key: 'Backspace', ctrlKey: true }), 'clearInput')).toBe(false)

    expect(matchesShortcut(keyEvent({ key: 'k', ctrlKey: true }), 'quickPick')).toBe(true)
    expect(matchesShortcut(keyEvent({ key: 'K', metaKey: true }), 'quickPick')).toBe(true)
    expect(matchesShortcut(keyEvent({ key: 'k' }), 'quickPick')).toBe(false)
    expect(matchesShortcut(keyEvent({ key: 'k', ctrlKey: true, altKey: true }), 'quickPick')).toBe(false)
  })

  it('detects editable targets and extracts physical letters even under IME', () => {
    expect(isEditableEventTarget({ tagName: 'INPUT' } as unknown as EventTarget)).toBe(true)
    expect(isEditableEventTarget({ tagName: 'textarea' } as unknown as EventTarget)).toBe(true)
    expect(isEditableEventTarget({ tagName: 'DIV', isContentEditable: true } as unknown as EventTarget)).toBe(true)
    expect(isEditableEventTarget({ tagName: 'DIV', isContentEditable: false } as unknown as EventTarget)).toBe(false)

    expect(extractPhysicalLetter(keyEvent({ key: 'Process', code: 'KeyU' }))).toBe('u')
    expect(extractPhysicalLetter(keyEvent({ key: 'H' }))).toBe('h')
    expect(extractPhysicalLetter(keyEvent({ key: 'u', ctrlKey: true }))).toBe(null)
    expect(extractPhysicalLetter(keyEvent({ key: 'Enter', code: 'Enter' }))).toBe(null)
  })
})
