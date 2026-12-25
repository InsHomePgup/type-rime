import type { DictionaryIndex } from './dictionary.ts'
import type { TargetCharHint } from './scheme.ts'
import type { SchemeId } from './types.ts'
import {
  getNextExpectedKey,
  getTargetCharHint,
  isChinesePunctuation,
  lookupCandidates,
  SCHEME_META,
} from './scheme.ts'

export type InputMode = 'simulator' | 'ime'
export type HintMode = 'full' | 'structure' | 'hesitate' | 'blind'
export type CharStatus = 'pending' | 'active' | 'correct' | 'error' | 'skipped'

export interface CharRecord {
  index: number
  char: string
  expectedCode: string
  actualCode: string
  firstKeyMs: number
  totalMs: number
  wrongAttempts: number
  usedHint: boolean
}

export interface TypingSessionOptions {
  scheme: SchemeId
  inputMode: InputMode
  tigerAutoCommit4: boolean
  skipPunctuation: boolean
}

export interface KeyHandleResult {
  event: 'noop' | 'compose' | 'commit-correct' | 'commit-wrong' | 'clear' | 'backspace' | 'finish'
  committedChar?: string
}

export interface WeakCharSummary {
  char: string
  expectedCode: string
  totalMs: number
  wrongAttempts: number
}

export interface TypingSnapshot {
  chars: string[]
  statuses: CharStatus[]
  cursor: number
  targetChar: string | null
  targetHint: TargetCharHint | null
  nextExpectedKey: string | null
  buffer: string
  candidates: string[]
  isFinished: boolean
  completedCount: number
  totalTypableCount: number
  elapsedMs: number
  cpm: number
  kps: number
  accuracy: number
  avgCodeLength: number
  totalKeystrokes: number
  backspaceCount: number
  wrongCommitCount: number
  weakChars: WeakCharSummary[]
  records: CharRecord[]
}

export interface TypingSession {
  readonly options: TypingSessionOptions
  handleKey: (key: string, now?: number) => KeyHandleResult
  commitImeText: (text: string, now?: number) => KeyHandleResult
  markHintRevealed: () => void
  getSnapshot: (now?: number) => TypingSnapshot
}

export function createTypingSession(
  text: string,
  index: DictionaryIndex,
  options: TypingSessionOptions,
): TypingSession {
  const chars = [...text]
  const statuses: CharStatus[] = chars.map(() => 'pending')
  const records: CharRecord[] = []

  let cursor = 0
  let buffer = ''
  let candidates: string[] = []
  let startTime: number | null = null
  let endTime: number | null = null
  let totalKeystrokes = 0
  let correctKeystrokes = 0
  let backspaceCount = 0
  let wrongCommitCount = 0
  let currentWrongAttempts = 0
  let currentCharStartTime: number | null = null
  let currentFirstKeyTime: number | null = null
  let currentUsedHint = false

  const totalTypableCount = chars.reduce((acc, ch) => {
    if (options.skipPunctuation && isChinesePunctuation(ch))
      return acc
    return acc + 1
  }, 0)

  function advanceToNextTypable(now?: number): boolean {
    while (cursor < chars.length) {
      const ch = chars[cursor]!
      if (options.skipPunctuation && isChinesePunctuation(ch)) {
        statuses[cursor] = 'skipped'
        cursor++
        continue
      }
      statuses[cursor] = 'active'
      currentCharStartTime = now ?? null
      currentFirstKeyTime = null
      currentWrongAttempts = 0
      currentUsedHint = false
      return true
    }
    if (endTime === null && now !== undefined)
      endTime = now
    return false
  }

  advanceToNextTypable()

  function getCurrentTargetHint(): TargetCharHint | null {
    if (cursor >= chars.length)
      return null
    return getTargetCharHint(options.scheme, chars[cursor]!, index)
  }

  function updateCandidates(): void {
    candidates = lookupCandidates(options.scheme, buffer, index, 9)
  }

  function commitCharacter(committedChar: string, usedCode: string, now: number): KeyHandleResult {
    if (cursor >= chars.length)
      return { event: 'noop' }

    const targetChar = chars[cursor]!
    if (startTime === null)
      startTime = now
    if (currentCharStartTime === null)
      currentCharStartTime = now
    if (currentFirstKeyTime === null)
      currentFirstKeyTime = now

    if (committedChar === targetChar) {
      const hint = getCurrentTargetHint()
      records.push({
        index: cursor,
        char: targetChar,
        expectedCode: hint?.primaryCode ?? '',
        actualCode: usedCode,
        firstKeyMs: Math.max(0, currentFirstKeyTime - currentCharStartTime),
        totalMs: Math.max(0, now - currentCharStartTime),
        wrongAttempts: currentWrongAttempts,
        usedHint: currentUsedHint,
      })
      statuses[cursor] = currentWrongAttempts > 0
        ? 'error'
        : 'correct'
      buffer = ''
      candidates = []
      cursor++
      const hasNext = advanceToNextTypable(now)
      return {
        event: hasNext ? 'commit-correct' : 'finish',
        committedChar,
      }
    }

    wrongCommitCount++
    currentWrongAttempts++
    buffer = ''
    candidates = []
    return {
      event: 'commit-wrong',
      committedChar,
    }
  }

  function handleKey(rawKey: string, now = performance.now()): KeyHandleResult {
    if (cursor >= chars.length)
      return { event: 'noop' }

    if (rawKey === 'Escape' || rawKey === 'Tab') {
      if (buffer.length === 0)
        return { event: 'noop' }
      buffer = ''
      candidates = []
      return { event: 'clear' }
    }

    if (rawKey === 'Backspace') {
      if (buffer.length === 0)
        return { event: 'noop' }
      buffer = buffer.slice(0, -1)
      backspaceCount++
      updateCandidates()
      return { event: 'backspace' }
    }

    if (rawKey === ' ') {
      if (buffer.length === 0)
        return { event: 'noop' }
      totalKeystrokes++
      if (candidates.length > 0) {
        const hint = getCurrentTargetHint()
        if (hint && candidates[0] === hint.char)
          correctKeystrokes++
        return commitCharacter(candidates[0]!, buffer, now)
      }
      // 空码按空格清屏（类似 Rime 清空）
      currentWrongAttempts++
      buffer = ''
      candidates = []
      return { event: 'clear' }
    }

    // 虎码专属选重：; 次选，' 三选；空缓冲时 ; 可开启快符标点
    if (options.scheme === 'tiger' && rawKey === ';') {
      if (buffer.length > 0 && candidates.length >= 2) {
        totalKeystrokes++
        const hint = getCurrentTargetHint()
        if (hint && candidates[1] === hint.char)
          correctKeystrokes++
        return commitCharacter(candidates[1]!, buffer, now)
      }
      if (buffer.length === 0) {
        if (startTime === null)
          startTime = now
        if (currentCharStartTime === null)
          currentCharStartTime = now
        if (currentFirstKeyTime === null)
          currentFirstKeyTime = now
        buffer = ';'
        totalKeystrokes++
        updateCandidates()
        return { event: 'compose' }
      }
      return { event: 'noop' }
    }

    if (options.scheme === 'tiger' && rawKey === '\'' && buffer.length > 0 && candidates.length >= 3) {
      totalKeystrokes++
      const hint = getCurrentTargetHint()
      if (hint && candidates[2] === hint.char)
        correctKeystrokes++
      return commitCharacter(candidates[2]!, buffer, now)
    }

    // 数字 2..9 选重
    if (/^[2-9]$/.test(rawKey) && buffer.length > 0) {
      const idx = Number.parseInt(rawKey, 10) - 1
      if (idx < candidates.length) {
        totalKeystrokes++
        const hint = getCurrentTargetHint()
        if (hint && candidates[idx] === hint.char)
          correctKeystrokes++
        return commitCharacter(candidates[idx]!, buffer, now)
      }
      return { event: 'noop' }
    }

    // 字母键输入编码
    if (/^[a-z]$/i.test(rawKey)) {
      const key = rawKey.toLowerCase()
      const maxLen = SCHEME_META[options.scheme].maxCodeLength
      if (buffer.length >= maxLen)
        return { event: 'noop' }

      if (startTime === null)
        startTime = now
      if (currentCharStartTime === null)
        currentCharStartTime = now
      if (currentFirstKeyTime === null)
        currentFirstKeyTime = now

      const nextBuffer = buffer + key
      const hint = getCurrentTargetHint()
      const matchesPrefix = hint
        ? hint.acceptedCodes.some(code => code.startsWith(nextBuffer))
        : false

      totalKeystrokes++
      if (matchesPrefix) {
        correctKeystrokes++
      }
      else {
        currentWrongAttempts++
      }

      buffer = nextBuffer
      updateCandidates()

      // 可选：虎码四码自动上屏训练
      if (
        options.scheme === 'tiger'
        && options.tigerAutoCommit4
        && buffer.length === 4
        && candidates.length > 0
      ) {
        return commitCharacter(candidates[0]!, buffer, now)
      }

      return { event: 'compose' }
    }

    return { event: 'noop' }
  }

  function commitImeText(text: string, now = performance.now()): KeyHandleResult {
    if (cursor >= chars.length || !text)
      return { event: 'noop' }
    let last: KeyHandleResult = { event: 'noop' }
    for (const ch of text) {
      if (cursor >= chars.length)
        break
      totalKeystrokes++
      if (ch === chars[cursor])
        correctKeystrokes++
      last = commitCharacter(ch, ch, now)
    }
    return last
  }

  function markHintRevealed(): void {
    currentUsedHint = true
  }

  function getSnapshot(now = performance.now()): TypingSnapshot {
    const isFinished = cursor >= chars.length
    const effectiveEnd = isFinished
      ? (endTime ?? now)
      : now
    const elapsedMs = startTime === null
      ? 0
      : Math.max(0, effectiveEnd - startTime)
    const minutes = elapsedMs / 60000
    const seconds = elapsedMs / 1000
    const completedCount = records.length

    const cpm = minutes > 0.005
      ? Math.round(completedCount / minutes)
      : 0
    const kps = seconds > 0.2
      ? Number((totalKeystrokes / seconds).toFixed(1))
      : 0
    const accuracy = totalKeystrokes > 0
      ? Number(((correctKeystrokes / totalKeystrokes) * 100).toFixed(1))
      : 100
    const avgCodeLength = completedCount > 0
      ? Number((totalKeystrokes / completedCount).toFixed(2))
      : 0

    const weakChars: WeakCharSummary[] = records
      .filter(r => r.wrongAttempts > 0 || r.totalMs > 1500)
      .sort((a, b) => b.wrongAttempts - a.wrongAttempts || b.totalMs - a.totalMs)
      .slice(0, 12)
      .map(r => ({
        char: r.char,
        expectedCode: r.expectedCode,
        totalMs: Math.round(r.totalMs),
        wrongAttempts: r.wrongAttempts,
      }))

    const targetChar = isFinished
      ? null
      : (chars[cursor] ?? null)
    const targetHint = getCurrentTargetHint()
    const nextExpectedKey = isFinished
      ? null
      : getNextExpectedKey(options.scheme, targetHint, buffer, index)

    return {
      chars: [...chars],
      statuses: [...statuses],
      cursor,
      targetChar,
      targetHint,
      nextExpectedKey,
      buffer,
      candidates: [...candidates],
      isFinished,
      completedCount,
      totalTypableCount,
      elapsedMs,
      cpm,
      kps,
      accuracy,
      avgCodeLength,
      totalKeystrokes,
      backspaceCount,
      wrongCommitCount,
      weakChars,
      records: [...records],
    }
  }

  return {
    options,
    handleKey,
    commitImeText,
    markHintRevealed,
    getSnapshot,
  }
}
