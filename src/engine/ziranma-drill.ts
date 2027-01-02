import type { ZiranmaWordPrompt } from './ziranma.ts'

export interface ZiranmaDrillResult {
  event: 'noop' | 'compose' | 'correct' | 'wrong' | 'finish'
  wrongKey?: string
}

export interface ZiranmaComboAttempt {
  item: ZiranmaWordPrompt
  reactionMs: number
  wrongCount: number
  usedHint: boolean
}

export interface ZiranmaComboSnapshot {
  cursor: number
  total: number
  currentItem: ZiranmaWordPrompt | null
  buffer: string
  streak: number
  bestStreak: number
  accuracy: number
  avgReactionMs: number
  isFinished: boolean
  weakItems: ZiranmaComboAttempt[]
  records: ZiranmaComboAttempt[]
}

export interface ZiranmaComboSession {
  handleKey: (rawKey: string, now?: number) => ZiranmaDrillResult
  markHintRevealed: () => void
  getSnapshot: () => ZiranmaComboSnapshot
}

export function createZiranmaComboSession(
  items: readonly ZiranmaWordPrompt[],
): ZiranmaComboSession {
  const deck = [...items]
  const records: ZiranmaComboAttempt[] = []

  let cursor = 0
  let buffer = ''
  let streak = 0
  let bestStreak = 0
  let totalAttempts = 0
  let correctAttempts = 0
  let currentWrongCount = 0
  let currentUsedHint = false
  let cardStartTime: number | null = null

  function markHintRevealed(): void {
    if (cursor >= deck.length)
      return
    currentUsedHint = true
  }

  function advance(current: ZiranmaWordPrompt, now: number): ZiranmaDrillResult {
    totalAttempts++
    correctAttempts++
    streak++
    if (streak > bestStreak)
      bestStreak = streak
    records.push({
      item: current,
      reactionMs: Math.max(0, Math.round(now - (cardStartTime ?? now))),
      wrongCount: currentWrongCount,
      usedHint: currentUsedHint,
    })
    buffer = ''
    currentWrongCount = 0
    currentUsedHint = false
    cursor++
    cardStartTime = now
    return {
      event: cursor >= deck.length
        ? 'finish'
        : 'correct',
    }
  }

  function handleKey(rawKey: string, now = performance.now()): ZiranmaDrillResult {
    if (cursor >= deck.length)
      return { event: 'noop' }

    const current = deck[cursor]!
    if (cardStartTime === null)
      cardStartTime = now

    if (rawKey === 'Escape' || rawKey === 'Tab' || rawKey === 'Backspace') {
      buffer = ''
      return { event: 'noop' }
    }
    if (rawKey.length !== 1)
      return { event: 'noop' }

    const key = rawKey.toLowerCase()
    if (!/^[a-z]$/.test(key))
      return { event: 'noop' }

    const accepted = current.acceptedCodes.map(c => c.toLowerCase())
    const candidate = buffer + key

    if (accepted.includes(candidate))
      return advance(current, now)

    if (accepted.some(c => c.startsWith(candidate))) {
      buffer = candidate
      return { event: 'compose' }
    }

    totalAttempts++
    currentWrongCount++
    streak = 0
    return { event: 'wrong', wrongKey: key }
  }

  function getSnapshot(): ZiranmaComboSnapshot {
    const isFinished = cursor >= deck.length
    const avgReactionMs = records.length > 0
      ? Math.round(records.reduce((sum, r) => sum + r.reactionMs, 0) / records.length)
      : 0
    const accuracy = totalAttempts > 0
      ? Number(((correctAttempts / totalAttempts) * 100).toFixed(1))
      : 100
    const weakItems = records
      .filter(r => r.wrongCount > 0 || r.usedHint || r.reactionMs > 1800)
      .sort((a, b) => b.wrongCount - a.wrongCount || b.reactionMs - a.reactionMs)

    return {
      cursor,
      total: deck.length,
      currentItem: isFinished
        ? null
        : (deck[cursor] ?? null),
      buffer,
      streak,
      bestStreak,
      accuracy,
      avgReactionMs,
      isFinished,
      weakItems,
      records,
    }
  }

  return {
    handleKey,
    markHintRevealed,
    getSnapshot,
  }
}
