import type { DictionaryIndex } from './dictionary.ts'
import type { TargetCharHint } from './scheme.ts'
import type { PracticeMode } from './types.ts'
import { getTargetCharHint, isChinesePunctuation } from './scheme.ts'

export type HintMode = 'full' | 'structure' | 'hesitate' | 'blind'
export type FontSizeOption = 'md' | 'lg' | 'xl'
export type CharStatus = 'pending' | 'active' | 'correct' | 'error' | 'skipped'

export interface DisplayCharCell {
  index: number
  char: string
  status: CharStatus
  typedChar?: string
  isPunctuation: boolean
}

export interface CharRecord {
  index: number
  char: string
  expectedCode: string
  totalMs: number
  hadError: boolean
  usedHint: boolean
}

export interface TypingSessionOptions {
  mode: PracticeMode
  skipPunctuation: boolean
}

export interface WeakCharSummary {
  char: string
  expectedCode: string
  totalMs: number
  hadError: boolean
}

export interface UpdateTextResult {
  event: 'noop' | 'progress' | 'error' | 'backspace' | 'finish'
  normalizedText: string
}

export interface TypingSnapshot {
  cells: DisplayCharCell[]
  cursorTypableIndex: number
  activeDisplayIndex: number
  targetChar: string | null
  targetHint: TargetCharHint | null
  typedText: string
  isFinished: boolean
  hasErrors: boolean
  errorCount: number
  completedCount: number
  totalTypableCount: number
  elapsedMs: number
  cpm: number
  kps: number
  accuracy: number
  avgCodeLength: number
  totalKeystrokes: number
  backspaceCount: number
  weakChars: WeakCharSummary[]
  records: CharRecord[]
}

export interface TypingSession {
  readonly options: TypingSessionOptions
  recordKeydown: (key: string, now?: number) => void
  updateTypedText: (rawText: string, now?: number) => UpdateTextResult
  forceFinish: (now?: number) => void
  markHintRevealed: () => void
  getSnapshot: (now?: number) => TypingSnapshot
}

const IGNORED_KEYS = new Set([
  'Shift',
  'Control',
  'Alt',
  'Meta',
  'CapsLock',
  'NumLock',
  'ScrollLock',
  'Escape',
  'Tab',
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
  'Home',
  'End',
  'PageUp',
  'PageDown',
  'F1',
  'F2',
  'F3',
  'F4',
  'F5',
  'F6',
  'F7',
  'F8',
  'F9',
  'F10',
  'F11',
  'F12',
])

export function createTypingSession(
  text: string,
  index: DictionaryIndex,
  options: TypingSessionOptions,
): TypingSession {
  const originalChars = [...text]
  const typableDisplayIndices: number[] = []
  const typableChars: string[] = []

  for (let i = 0; i < originalChars.length; i++) {
    const ch = originalChars[i]!
    const isPunct = isChinesePunctuation(ch)
    if (options.skipPunctuation && isPunct)
      continue
    typableDisplayIndices.push(i)
    typableChars.push(ch)
  }

  const totalTypableCount = typableChars.length
  const hadErrorByPos: boolean[] = Array.from<boolean>({ length: totalTypableCount }).fill(false)
  const usedHintByPos: boolean[] = Array.from<boolean>({ length: totalTypableCount }).fill(false)
  const recordedByPos = new Map<number, CharRecord>()

  let typedChars: string[] = []
  let startTime: number | null = null
  let endTime: number | null = null
  let lastProgressTime: number | null = null
  let totalKeystrokes = 0
  let backspaceCount = 0
  let totalErrorEvents = 0
  let forcedFinished = false

  function isPositionFinished(): boolean {
    if (forcedFinished)
      return true
    if (totalTypableCount === 0)
      return true
    if (typedChars.length < totalTypableCount)
      return false
    for (let i = 0; i < totalTypableCount; i++) {
      if (typedChars[i] !== typableChars[i])
        return false
    }
    return true
  }

  function normalizeRawText(rawText: string): string[] {
    const rawChars = [...rawText]
    const filtered = options.skipPunctuation
      ? rawChars.filter(ch => !isChinesePunctuation(ch))
      : rawChars
    return filtered.slice(0, totalTypableCount)
  }

  function recordKeydown(key: string, now = performance.now()): void {
    if (isPositionFinished())
      return
    if (IGNORED_KEYS.has(key))
      return
    if (startTime === null) {
      startTime = now
      lastProgressTime = now
    }
    totalKeystrokes++
    if (key === 'Backspace')
      backspaceCount++
  }

  function updateTypedText(rawText: string, now = performance.now()): UpdateTextResult {
    const nextChars = normalizeRawText(rawText)
    const normalizedText = nextChars.join('')

    if (isPositionFinished()) {
      return { event: 'noop', normalizedText }
    }

    const prevLen = typedChars.length
    const prevChars = typedChars

    if (nextChars.join('') === prevChars.join('')) {
      return { event: 'noop', normalizedText }
    }

    if (startTime === null && nextChars.length > 0) {
      startTime = now
      lastProgressTime = now
    }

    const isBackspace = nextChars.length < prevLen
    let newlyIntroducedError = false
    const newlyMatchedCount = Math.max(0, nextChars.length - prevLen)
    const perCharMs = newlyMatchedCount > 0 && lastProgressTime !== null
      ? Math.max(0, (now - lastProgressTime) / newlyMatchedCount)
      : 0

    for (let i = 0; i < nextChars.length; i++) {
      const actual = nextChars[i]!
      const expected = typableChars[i]!
      if (actual !== expected) {
        hadErrorByPos[i] = true
        if (prevChars[i] !== actual) {
          totalErrorEvents++
          newlyIntroducedError = true
        }
      }
      else if (!recordedByPos.has(i)) {
        const hint = getTargetCharHint(options.mode, expected, index)
        recordedByPos.set(i, {
          index: typableDisplayIndices[i]!,
          char: expected,
          expectedCode: hint?.primaryCode ?? '',
          totalMs: perCharMs,
          hadError: hadErrorByPos[i] ?? false,
          usedHint: usedHintByPos[i] ?? false,
        })
      }
    }

    // 同步曾经出错但后来修正的记录
    for (let i = 0; i < nextChars.length; i++) {
      const rec = recordedByPos.get(i)
      if (rec && hadErrorByPos[i])
        rec.hadError = true
    }

    typedChars = nextChars
    if (nextChars.length > prevLen)
      lastProgressTime = now

    if (isPositionFinished()) {
      endTime = now
      return { event: 'finish', normalizedText }
    }
    if (isBackspace)
      return { event: 'backspace', normalizedText }
    if (newlyIntroducedError)
      return { event: 'error', normalizedText }
    return { event: 'progress', normalizedText }
  }

  function forceFinish(now = performance.now()): void {
    if (endTime === null)
      endTime = now
    forcedFinished = true
  }

  function markHintRevealed(): void {
    const pos = Math.min(typedChars.length, totalTypableCount - 1)
    if (pos >= 0)
      usedHintByPos[pos] = true
  }

  function getSnapshot(now = performance.now()): TypingSnapshot {
    const isFinished = isPositionFinished()
    const activeTypablePos = isFinished
      ? -1
      : Math.min(typedChars.length, totalTypableCount - 1)
    const activeDisplayIndex = activeTypablePos >= 0
      ? (typableDisplayIndices[activeTypablePos] ?? -1)
      : -1

    const typablePosByDisplay = new Map<number, number>()
    for (let pos = 0; pos < typableDisplayIndices.length; pos++) {
      typablePosByDisplay.set(typableDisplayIndices[pos]!, pos)
    }

    let errorCount = 0
    let completedCount = 0
    const cells: DisplayCharCell[] = originalChars.map((ch, idx) => {
      const isPunctuation = isChinesePunctuation(ch)
      const pos = typablePosByDisplay.get(idx)
      if (pos === undefined) {
        return {
          index: idx,
          char: ch,
          status: 'skipped',
          isPunctuation,
        }
      }
      if (pos < typedChars.length) {
        const typedChar = typedChars[pos]!
        if (typedChar === ch) {
          completedCount++
          return {
            index: idx,
            char: ch,
            status: 'correct',
            typedChar,
            isPunctuation,
          }
        }
        errorCount++
        return {
          index: idx,
          char: ch,
          status: 'error',
          typedChar,
          isPunctuation,
        }
      }
      if (pos === activeTypablePos && !isFinished) {
        return {
          index: idx,
          char: ch,
          status: 'active',
          isPunctuation,
        }
      }
      return {
        index: idx,
        char: ch,
        status: 'pending',
        isPunctuation,
      }
    })

    const effectiveEnd = isFinished
      ? (endTime ?? now)
      : now
    const elapsedMs = startTime === null
      ? 0
      : Math.max(0, effectiveEnd - startTime)
    const minutes = elapsedMs / 60000
    const seconds = elapsedMs / 1000

    const cpm = minutes > 0.005
      ? Math.round(completedCount / minutes)
      : 0
    const kps = seconds > 0.2
      ? Number((totalKeystrokes / seconds).toFixed(1))
      : 0
    const avgCodeLength = completedCount > 0
      ? Number((totalKeystrokes / completedCount).toFixed(2))
      : 0
    const totalChecked = completedCount + totalErrorEvents
    const accuracy = totalChecked > 0
      ? Number(((completedCount / totalChecked) * 100).toFixed(1))
      : 100

    const records = [
      ...recordedByPos.values(),
    ].sort((a, b) => a.index - b.index)
    const weakChars: WeakCharSummary[] = records
      .filter(r => r.hadError || r.totalMs > 1500)
      .sort((a, b) => Number(b.hadError) - Number(a.hadError) || b.totalMs - a.totalMs)
      .slice(0, 12)
      .map(r => ({
        char: r.char,
        expectedCode: r.expectedCode,
        totalMs: Math.round(r.totalMs),
        hadError: r.hadError,
      }))

    const targetChar = activeTypablePos >= 0
      ? (typableChars[activeTypablePos] ?? null)
      : null
    const targetHint = targetChar
      ? getTargetCharHint(options.mode, targetChar, index)
      : null

    return {
      cells,
      cursorTypableIndex: typedChars.length,
      activeDisplayIndex,
      targetChar,
      targetHint,
      typedText: typedChars.join(''),
      isFinished,
      hasErrors: errorCount > 0,
      errorCount,
      completedCount,
      totalTypableCount,
      elapsedMs,
      cpm,
      kps,
      accuracy,
      avgCodeLength,
      totalKeystrokes,
      backspaceCount,
      weakChars,
      records,
    }
  }

  return {
    options,
    recordKeydown,
    updateTypedText,
    forceFinish,
    markHintRevealed,
    getSnapshot,
  }
}
