import type { MaybeRefOrGetter } from 'vue'
import { extractPhysicalLetter, isEditableEventTarget, isSpaceKey, matchesShortcut } from '@/lib/shortcuts'

export interface PracticeShortcutHandlers {
  enabled?: MaybeRefOrGetter<boolean>
  ignoreEditable?: boolean
  preventSpaceScroll?: boolean
  onEscape?: () => boolean
  onQuickPick?: () => boolean
  onRestart?: () => void
  onNextGroup?: () => void
  onNextStep?: () => boolean
  onPeekHint?: () => boolean
  onClearInput?: () => boolean
  onLetter?: (letter: string, e: KeyboardEvent) => boolean
}

export function usePracticeShortcuts(handlers: PracticeShortcutHandlers): void {
  const ignoreEditable = handlers.ignoreEditable ?? true
  const preventSpaceScroll = handlers.preventSpaceScroll ?? true

  useEventListener(window, 'keydown', (e: KeyboardEvent) => {
    if (e.key === 'Escape' && !e.ctrlKey && !e.metaKey && !e.altKey && handlers.onEscape?.()) {
      e.preventDefault()
      return
    }

    if (handlers.onQuickPick && matchesShortcut(e, 'quickPick')) {
      if (handlers.onQuickPick()) {
        e.preventDefault()
        return
      }
    }

    if (handlers.enabled !== undefined && !toValue(handlers.enabled))
      return

    if (ignoreEditable && isEditableEventTarget(e.target))
      return

    if (handlers.onRestart && matchesShortcut(e, 'restart')) {
      e.preventDefault()
      handlers.onRestart()
      return
    }

    if (handlers.onNextGroup && matchesShortcut(e, 'nextGroup')) {
      e.preventDefault()
      handlers.onNextGroup()
      return
    }

    if (handlers.onNextStep && matchesShortcut(e, 'nextStep')) {
      if (handlers.onNextStep()) {
        e.preventDefault()
        return
      }
    }

    if (matchesShortcut(e, 'peekHint')) {
      const handled = handlers.onPeekHint?.() ?? false
      if (handled || (preventSpaceScroll && !e.isComposing && !isEditableEventTarget(e.target))) {
        e.preventDefault()
        return
      }
    }
    else if (preventSpaceScroll && !e.isComposing && !isEditableEventTarget(e.target) && isSpaceKey(e)) {
      e.preventDefault()
      return
    }

    if (handlers.onClearInput && matchesShortcut(e, 'clearInput')) {
      if (handlers.onClearInput()) {
        e.preventDefault()
        return
      }
    }

    if (handlers.onLetter) {
      const letter = extractPhysicalLetter(e)
      if (letter && handlers.onLetter(letter, e))
        e.preventDefault()
    }
  })
}
