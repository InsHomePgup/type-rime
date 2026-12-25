import type { TigerSymbolEntry } from './types.ts'
import { TIGER_KEYMAP } from './tiger.ts'
import { ZIRANMA_KEYMAP } from './ziranma.ts'

export type FlashcardMode = 'tiger-roots' | 'ziranma-finals' | 'tiger-symbols'
export type KeyboardScope = 'all' | 'top' | 'middle' | 'bottom' | 'left' | 'right'
export type ZiranmaDeckScope = 'all' | 'finals' | 'hard'

export interface FlashcardItem {
  id: string
  prompt: string
  subPrompt?: string
  expectedCode: string
  hint: string
}

export interface FlashcardRecord {
  item: FlashcardItem
  reactionMs: number
  wrongCount: number
}

export interface FlashcardResult {
  event: 'noop' | 'compose' | 'correct' | 'wrong' | 'finish'
}

export interface FlashcardSnapshot {
  cursor: number
  total: number
  currentItem: FlashcardItem | null
  buffer: string
  streak: number
  bestStreak: number
  accuracy: number
  avgReactionMs: number
  isFinished: boolean
  weakItems: FlashcardRecord[]
  records: FlashcardRecord[]
}

export interface FlashcardSession {
  handleKey: (rawKey: string, now?: number) => FlashcardResult
  getSnapshot: () => FlashcardSnapshot
}

const SCOPE_KEYS: Record<KeyboardScope, Set<string> | null> = {
  all: null,
  top: new Set('qwertyuiop'.split('')),
  middle: new Set('asdfghjkl'.split('')),
  bottom: new Set('zxcvbnm'.split('')),
  left: new Set('qwertasdfgzxcvb'.split('')),
  right: new Set('yuiophjklnm'.split('')),
}

const HARD_ZIRANMA_KEYS = new Set([
  'q',
  'w',
  'r',
  't',
  'y',
  'p',
  's',
  'd',
  'c',
  'v',
  'm',
  'u',
  'i',
])

function shuffle<T>(items: readonly T[]): T[] {
  const arr = [...items]
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const tmp = arr[i]!
    arr[i] = arr[j]!
    arr[j] = tmp
  }
  return arr
}

export function buildTigerRootsDeck(scope: KeyboardScope = 'all'): FlashcardItem[] {
  const allowed = SCOPE_KEYS[scope]
  const deck: FlashcardItem[] = []
  for (const entry of TIGER_KEYMAP) {
    if (allowed && !allowed.has(entry.key))
      continue
    for (const root of entry.mainRoots) {
      deck.push({
        id: `tiger-root-${entry.key}-${root}`,
        prompt: root,
        subPrompt: `一简：${entry.oneKeyChar}`,
        expectedCode: entry.key,
        hint: `${entry.key.toUpperCase()} · ${entry.mainRoots.join(' ')}`,
      })
    }
  }
  return deck
}

export function buildZiranmaFinalsDeck(scope: ZiranmaDeckScope = 'all'): FlashcardItem[] {
  const deck: FlashcardItem[] = []
  for (const entry of ZIRANMA_KEYMAP) {
    const isMultiInitial = Boolean(entry.initial && entry.initial.length > 1)
    if (scope === 'hard' && !HARD_ZIRANMA_KEYS.has(entry.key))
      continue

    // 复杂声母 zh/ch/sh
    if (scope !== 'finals' && isMultiInitial) {
      deck.push({
        id: `zrm-init-${entry.key}`,
        prompt: `${entry.initial}-`,
        subPrompt: '双拼声母',
        expectedCode: entry.key,
        hint: `${entry.key.toUpperCase()} · 声母 ${entry.initial}`,
      })
    }

    // 跳过仅作为单韵母的 a/e/i/o/u（在 finals 与 hard 模式里重点练多字母韵母）
    const compoundFinals = entry.finals.filter(f => f.length > 1)
    const displayFinals = compoundFinals.length > 0
      ? compoundFinals
      : (scope === 'all'
          ? entry.finals
          : [])
    if (displayFinals.length > 0) {
      deck.push({
        id: `zrm-final-${entry.key}`,
        prompt: displayFinals.join(' / '),
        subPrompt: isMultiInitial
          ? `韵母（同键声母 ${entry.initial}）`
          : '双拼韵母',
        expectedCode: entry.key,
        hint: `${entry.key.toUpperCase()} · ${displayFinals.join(' / ')}`,
      })
    }
  }
  return deck
}

export function buildTigerSymbolsDeck(fastSymbols: readonly TigerSymbolEntry[]): FlashcardItem[] {
  return fastSymbols.map((item, idx) => ({
    id: `tiger-sym-${idx}-${item.code}`,
    prompt: item.symbol,
    subPrompt: item.code.length === 1
      ? '单键快符'
      : '双键快符（; 引导）',
    expectedCode: item.code,
    hint: item.code,
  }))
}

export function createFlashcardSession(items: readonly FlashcardItem[]): FlashcardSession {
  const deck = shuffle(items)
  const records: FlashcardRecord[] = []

  let cursor = 0
  let buffer = ''
  let streak = 0
  let bestStreak = 0
  let totalAttempts = 0
  let correctAttempts = 0
  let currentWrongCount = 0
  let cardStartTime: number | null = null

  function handleKey(rawKey: string, now = performance.now()): FlashcardResult {
    if (cursor >= deck.length)
      return { event: 'noop' }

    const current = deck[cursor]!
    if (cardStartTime === null)
      cardStartTime = now

    if (rawKey === 'Escape' || rawKey === 'Tab') {
      buffer = ''
      return { event: 'noop' }
    }

    if (rawKey === 'Backspace') {
      if (buffer.length > 0)
        buffer = buffer.slice(0, -1)
      return { event: 'noop' }
    }

    if (rawKey.length !== 1)
      return { event: 'noop' }

    const key = rawKey.toLowerCase()
    // 忽略空格等无关控制键
    if (!/^[a-z;']$/.test(key))
      return { event: 'noop' }

    const next = buffer + key
    const expected = current.expectedCode.toLowerCase()

    if (next === expected) {
      totalAttempts++
      correctAttempts++
      streak++
      if (streak > bestStreak)
        bestStreak = streak
      records.push({
        item: current,
        reactionMs: Math.max(0, Math.round(now - cardStartTime)),
        wrongCount: currentWrongCount,
      })
      buffer = ''
      currentWrongCount = 0
      cursor++
      cardStartTime = now
      return {
        event: cursor >= deck.length
          ? 'finish'
          : 'correct',
      }
    }

    if (expected.startsWith(next)) {
      buffer = next
      return { event: 'compose' }
    }

    totalAttempts++
    currentWrongCount++
    streak = 0
    buffer = ''
    return { event: 'wrong' }
  }

  function getSnapshot(): FlashcardSnapshot {
    const total = deck.length
    const isFinished = cursor >= total
    const accuracy = totalAttempts > 0
      ? Number(((correctAttempts / totalAttempts) * 100).toFixed(1))
      : 100
    const avgReactionMs = records.length > 0
      ? Math.round(records.reduce((sum, r) => sum + r.reactionMs, 0) / records.length)
      : 0
    const weakItems = records
      .filter(r => r.wrongCount > 0 || r.reactionMs > 1500)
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
      isFinished,
      weakItems,
      records: [...records],
    }
  }

  return {
    handleKey,
    getSnapshot,
  }
}
