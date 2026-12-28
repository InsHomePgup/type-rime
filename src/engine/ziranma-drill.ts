import type { ZiranmaDirectAttempt, ZiranmaSyllableInfo } from './ziranma-mastery.ts'

export interface ZiranmaDrillRecord extends ZiranmaDirectAttempt {
  item: ZiranmaSyllableInfo
}

export interface ZiranmaDrillResult {
  event: 'noop' | 'compose' | 'correct' | 'wrong' | 'finish'
  errorPosition?: 'initial' | 'final'
}

export interface ZiranmaDrillSnapshot {
  cursor: number
  total: number
  currentItem: ZiranmaSyllableInfo | null
  buffer: string
  streak: number
  bestStreak: number
  accuracy: number
  avgReactionMs: number
  totalInitialErrors: number
  totalFinalErrors: number
  isFinished: boolean
  weakItems: ZiranmaDrillRecord[]
  records: ZiranmaDrillRecord[]
}

export interface ZiranmaSyllableSession {
  handleKey: (rawKey: string, now?: number) => ZiranmaDrillResult
  markHintRevealed: () => void
  getSnapshot: () => ZiranmaDrillSnapshot
}

export function createZiranmaSyllableSession(
  items: readonly ZiranmaSyllableInfo[],
): ZiranmaSyllableSession {
  const deck = [...items]
  const records: ZiranmaDrillRecord[] = []

  let cursor = 0
  let buffer = ''
  let streak = 0
  let bestStreak = 0
  let totalAttempts = 0
  let correctAttempts = 0
  let totalInitialErrors = 0
  let totalFinalErrors = 0

  let currentWrongCount = 0
  let currentInitialWrong = 0
  let currentFinalWrong = 0
  let currentUsedHint = false
  let cardStartTime: number | null = null

  function markHintRevealed(): void {
    if (cursor >= deck.length)
      return
    currentUsedHint = true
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

    // 首键校验（声母键或零声母首键）
    if (buffer.length === 0) {
      if (accepted.includes(key)) {
        // 极端兜底：若有单键合法码直接完成
        totalAttempts++
        correctAttempts++
        streak++
        if (streak > bestStreak)
          bestStreak = streak
        records.push({
          item: current,
          syllable: current.syllable,
          reactionMs: Math.max(0, Math.round(now - cardStartTime)),
          wrongCount: currentWrongCount,
          initialWrongCount: currentInitialWrong,
          finalWrongCount: currentFinalWrong,
          usedHint: currentUsedHint,
        })
        buffer = ''
        currentWrongCount = 0
        currentInitialWrong = 0
        currentFinalWrong = 0
        currentUsedHint = false
        cursor++
        cardStartTime = now
        return {
          event: cursor >= deck.length
            ? 'finish'
            : 'correct',
        }
      }

      if (accepted.some(c => c.startsWith(key))) {
        buffer = key
        return { event: 'compose' }
      }

      totalAttempts++
      totalInitialErrors++
      currentWrongCount++
      currentInitialWrong++
      streak = 0
      buffer = ''
      return { event: 'wrong', errorPosition: 'initial' }
    }

    // 次键校验（韵母键）
    const next = buffer + key
    if (accepted.includes(next)) {
      totalAttempts++
      correctAttempts++
      streak++
      if (streak > bestStreak)
        bestStreak = streak
      records.push({
        item: current,
        syllable: current.syllable,
        reactionMs: Math.max(0, Math.round(now - cardStartTime)),
        wrongCount: currentWrongCount,
        initialWrongCount: currentInitialWrong,
        finalWrongCount: currentFinalWrong,
        usedHint: currentUsedHint,
      })
      buffer = ''
      currentWrongCount = 0
      currentInitialWrong = 0
      currentFinalWrong = 0
      currentUsedHint = false
      cursor++
      cardStartTime = now
      return {
        event: cursor >= deck.length
          ? 'finish'
          : 'correct',
      }
    }

    totalAttempts++
    totalFinalErrors++
    currentWrongCount++
    currentFinalWrong++
    streak = 0
    buffer = ''
    return { event: 'wrong', errorPosition: 'final' }
  }

  function getSnapshot(): ZiranmaDrillSnapshot {
    const total = deck.length
    const isFinished = cursor >= total
    const accuracy = totalAttempts > 0
      ? Number(((correctAttempts / totalAttempts) * 100).toFixed(1))
      : 100
    const avgReactionMs = records.length > 0
      ? Math.round(records.reduce((sum, r) => sum + r.reactionMs, 0) / records.length)
      : 0
    const weakItems = records
      .filter(r => r.wrongCount > 0 || r.usedHint || r.reactionMs > 1000)
      .sort((a, b) => b.wrongCount - a.wrongCount || b.reactionMs - a.reactionMs)

    return {
      cursor,
      total,
      currentItem: isFinished
        ? null
        : (deck[cursor] ?? null),
      buffer,
      streak,
      bestStreak,
      accuracy,
      avgReactionMs,
      totalInitialErrors,
      totalFinalErrors,
      isFinished,
      weakItems,
      records: [...records],
    }
  }

  return {
    handleKey,
    markHintRevealed,
    getSnapshot,
  }
}
