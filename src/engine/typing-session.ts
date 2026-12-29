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
  hadCorrection?: boolean
}

export interface KeydownMeta {
  code?: string
  isComposing?: boolean
  hasModifier?: boolean
}

export interface CharRecord {
  index: number
  char: string
  expectedCode: string
  totalMs: number
  hadError: boolean
  hadCorrection: boolean
  usedHint: boolean
}

export interface TypingSessionOptions {
  mode: PracticeMode
  skipPunctuation: boolean
  fastThresholdMs?: number
}

export interface WeakCharSummary {
  char: string
  expectedCode: string
  totalMs: number
  hadError: boolean
  hadCorrection: boolean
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
  recordKeydown: (key: string, now?: number, meta?: KeydownMeta) => void
  recordCompositionStart: (now?: number) => void
  recordCompositionUpdate: (data: string, now?: number) => void
  recordCompositionEnd: (data: string, now?: number) => void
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

function isAsciiCodeLike(data: string): boolean {
  const s = data.replace(/\s+/g, '')
  return s.length > 0 && /^[`a-z0-9;'-]+$/i.test(s)
}

function normalizePreeditCode(data: string): string {
  return data.replace(/\s+/g, '').toLowerCase()
}

function extractCodeKey(key: string, meta?: KeydownMeta): string | null {
  if (meta?.hasModifier)
    return null
  if (key.length === 1 && /^[a-z`]$/i.test(key))
    return key.toLowerCase()
  if ((key === 'Process' || key === 'Unidentified') && meta?.code) {
    if (/^Key[A-Z]$/.test(meta.code))
      return meta.code[3]!.toLowerCase()
    if (meta.code === 'Backquote')
      return '`'
  }
  return null
}

function isBackspaceKey(key: string, meta?: KeydownMeta): boolean {
  return key === 'Backspace' || meta?.code === 'Backspace'
}

function isDeleteKey(key: string, meta?: KeydownMeta): boolean {
  return key === 'Delete' || meta?.code === 'Delete'
}

function isEscapeKey(key: string, meta?: KeydownMeta): boolean {
  return key === 'Escape' || meta?.code === 'Escape'
}

function isAcceptedOrPrefixTigerCode(code: string, acceptedCodes: readonly string[]): boolean {
  if (acceptedCodes.some(c => c.startsWith(code)))
    return true
  if (code.length === 5 && acceptedCodes.some(c => c.length === 4 && code.startsWith(c)))
    return true
  return false
}

export function createTypingSession(
  text: string,
  index: DictionaryIndex,
  options: TypingSessionOptions,
): TypingSession {
  const fastThresholdMs = options.fastThresholdMs ?? 1500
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
  const hadCorrectionByPos: boolean[] = Array.from<boolean>({ length: totalTypableCount }).fill(false)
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

  let inComposition = false
  let compositionTargetPos = 0
  let lastCompositionData = ''
  let lastAsciiPreedit = ''
  let maxCompositionDataLen = 0
  let compositionKeystrokes = 0
  let observedAsciiPreedits: string[] = []
  let uncommittedCodeKeys = ''
  let unmatchedBackspaceKeydowns = 0
  let pendingNonComposingBackspacePos: number | null = null
  let pendingCompositionCommit: {
    targetPos: number
    observedAsciiPreedits: string[]
    hadInput: boolean
  } | null = null

  function markCorrectionAt(pos: number): void {
    if (pos < 0 || pos >= totalTypableCount)
      return
    hadCorrectionByPos[pos] = true
    const rec = recordedByPos.get(pos)
    if (rec)
      rec.hadCorrection = true
  }

  function findFirstErrorPos(chars: readonly string[]): number {
    for (let i = 0; i < chars.length; i++) {
      if (chars[i] !== typableChars[i])
        return i
    }
    return -1
  }

  function getCurrentTargetPos(): number {
    const firstErr = findFirstErrorPos(typedChars)
    return firstErr !== -1
      ? firstErr
      : typedChars.length
  }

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

  function recordKeydown(key: string, now = performance.now(), meta?: KeydownMeta): void {
    if (isPositionFinished())
      return

    const composing = Boolean(inComposition || meta?.isComposing)
    if (isEscapeKey(key, meta)) {
      if (!composing)
        return
      if (startTime === null) {
        startTime = now
        lastProgressTime = now
      }
      totalKeystrokes++
      backspaceCount++
      unmatchedBackspaceKeydowns++
      markCorrectionAt(compositionTargetPos)
      uncommittedCodeKeys = ''
      return
    }

    if (IGNORED_KEYS.has(key) && !isBackspaceKey(key, meta) && !isDeleteKey(key, meta))
      return
    if (startTime === null) {
      startTime = now
      lastProgressTime = now
    }
    totalKeystrokes++
    if (composing)
      compositionKeystrokes++

    if (isBackspaceKey(key, meta) || isDeleteKey(key, meta)) {
      backspaceCount++
      unmatchedBackspaceKeydowns++
      if (composing) {
        markCorrectionAt(compositionTargetPos)
        uncommittedCodeKeys = uncommittedCodeKeys.slice(0, -1)
      }
      else if (key === 'Process') {
        markCorrectionAt(getCurrentTargetPos())
        uncommittedCodeKeys = uncommittedCodeKeys.slice(0, -1)
      }
      else if (uncommittedCodeKeys.length > 0) {
        pendingNonComposingBackspacePos = getCurrentTargetPos()
        uncommittedCodeKeys = uncommittedCodeKeys.slice(0, -1)
      }
      return
    }

    const codeKey = extractCodeKey(key, meta)
    if (codeKey)
      uncommittedCodeKeys += codeKey
  }

  function recordCompositionStart(now = performance.now()): void {
    if (isPositionFinished())
      return
    if (pendingCompositionCommit?.hadInput)
      markCorrectionAt(pendingCompositionCommit.targetPos)
    pendingCompositionCommit = null
    if (startTime === null) {
      startTime = now
      lastProgressTime = now
    }
    inComposition = true
    compositionTargetPos = getCurrentTargetPos()
    lastCompositionData = ''
    lastAsciiPreedit = ''
    maxCompositionDataLen = 0
    compositionKeystrokes = 0
    observedAsciiPreedits = []
    unmatchedBackspaceKeydowns = 0
  }

  function recordCompositionUpdate(data: string, now = performance.now()): void {
    if (isPositionFinished())
      return
    if (!inComposition)
      recordCompositionStart(now)

    const prevData = lastCompositionData
    lastCompositionData = data
    if (data.length > maxCompositionDataLen)
      maxCompositionDataLen = data.length

    if (prevData.length > 0 && data.length === 0) {
      markCorrectionAt(compositionTargetPos)
      if (unmatchedBackspaceKeydowns > 0)
        unmatchedBackspaceKeydowns--
      else
        backspaceCount++
      return
    }

    if (isAsciiCodeLike(data)) {
      const nextCode = normalizePreeditCode(data)
      if (lastAsciiPreedit.length > 0 && nextCode.length < lastAsciiPreedit.length) {
        markCorrectionAt(compositionTargetPos)
        if (unmatchedBackspaceKeydowns > 0)
          unmatchedBackspaceKeydowns--
        else
          backspaceCount++
      }
      lastAsciiPreedit = nextCode
      if (/^[`a-z]+$/.test(nextCode) && observedAsciiPreedits[observedAsciiPreedits.length - 1] !== nextCode) {
        observedAsciiPreedits.push(nextCode)
      }
    }
  }

  function recordCompositionEnd(data: string, _now = performance.now()): void {
    if (!inComposition)
      return
    const hadInput = maxCompositionDataLen > 0 || compositionKeystrokes > 0
    const targetPos = compositionTargetPos
    const preedits = [...observedAsciiPreedits]

    inComposition = false
    lastCompositionData = ''
    lastAsciiPreedit = ''
    maxCompositionDataLen = 0
    compositionKeystrokes = 0
    observedAsciiPreedits = []

    if (hadInput && data.length === 0) {
      markCorrectionAt(targetPos)
      uncommittedCodeKeys = ''
      pendingCompositionCommit = null
      return
    }

    pendingCompositionCommit = {
      targetPos,
      observedAsciiPreedits: preedits,
      hadInput,
    }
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
    const prevFirstErrorPos = findFirstErrorPos(prevChars)
    const nextFirstErrorPos = findFirstErrorPos(nextChars)
    let newlyIntroducedError = false
    const newlyMatchedCount = Math.max(0, nextChars.length - prevLen)
    const perCharMs = newlyMatchedCount > 0 && lastProgressTime !== null
      ? Math.max(0, (now - lastProgressTime) / newlyMatchedCount)
      : 0

    if (isBackspace) {
      const maxCorrectionPos = prevFirstErrorPos !== -1
        ? Math.min(prevLen - 1, prevFirstErrorPos)
        : prevLen - 1
      for (let i = nextChars.length; i <= maxCorrectionPos; i++) {
        markCorrectionAt(i)
      }
      pendingNonComposingBackspacePos = null
      uncommittedCodeKeys = ''
      pendingCompositionCommit = null
      unmatchedBackspaceKeydowns = Math.max(0, unmatchedBackspaceKeydowns - 1)
    }
    else if (newlyMatchedCount > 0) {
      if (pendingNonComposingBackspacePos !== null && (pendingNonComposingBackspacePos === prevLen || pendingNonComposingBackspacePos === prevFirstErrorPos))
        markCorrectionAt(pendingNonComposingBackspacePos)
      pendingNonComposingBackspacePos = null
      unmatchedBackspaceKeydowns = 0

      if (options.mode === 'shape' && newlyMatchedCount === 1 && prevFirstErrorPos === -1) {
        const commitPos = prevLen
        const actual = nextChars[commitPos]!
        const expected = typableChars[commitPos]!
        let carriedCodeKeys = ''

        if (actual === expected) {
          const hint = getTargetCharHint('shape', expected, index)
          if (hint && hint.acceptedCodes.length > 0) {
            if (pendingCompositionCommit && pendingCompositionCommit.targetPos === commitPos && pendingCompositionCommit.observedAsciiPreedits.length > 0) {
              for (const preedit of pendingCompositionCommit.observedAsciiPreedits) {
                if (!isAcceptedOrPrefixTigerCode(preedit, hint.acceptedCodes))
                  markCorrectionAt(commitPos)
              }
            }
            else if (uncommittedCodeKeys.length > 0) {
              if (!isAcceptedOrPrefixTigerCode(uncommittedCodeKeys, hint.acceptedCodes))
                markCorrectionAt(commitPos)
            }

            if (uncommittedCodeKeys.length === 5 && hint.acceptedCodes.some(c => c.length === 4 && uncommittedCodeKeys.startsWith(c))) {
              carriedCodeKeys = uncommittedCodeKeys.slice(4)
            }
          }
        }

        uncommittedCodeKeys = carriedCodeKeys
        pendingCompositionCommit = null
      }
      else {
        uncommittedCodeKeys = ''
        pendingCompositionCommit = null
      }
    }

    const recordLimit = nextFirstErrorPos !== -1
      ? nextFirstErrorPos
      : nextChars.length

    for (let i = 0; i < recordLimit; i++) {
      const expected = typableChars[i]!
      if (!recordedByPos.has(i)) {
        const hint = getTargetCharHint(options.mode, expected, index)
        recordedByPos.set(i, {
          index: typableDisplayIndices[i]!,
          char: expected,
          expectedCode: hint?.primaryCode ?? '',
          totalMs: perCharMs,
          hadError: hadErrorByPos[i] ?? false,
          hadCorrection: hadCorrectionByPos[i] ?? false,
          usedHint: usedHintByPos[i] ?? false,
        })
      }
    }

    if (nextFirstErrorPos !== -1) {
      hadErrorByPos[nextFirstErrorPos] = true
      if (prevChars[nextFirstErrorPos] !== nextChars[nextFirstErrorPos]) {
        totalErrorEvents++
        newlyIntroducedError = true
      }
      else if (nextChars.length > prevLen) {
        newlyIntroducedError = true
      }
    }

    // 同步曾经出错、回改或使用提示但后来修正的记录
    for (let i = 0; i < recordLimit; i++) {
      const rec = recordedByPos.get(i)
      if (!rec)
        continue
      if (hadErrorByPos[i])
        rec.hadError = true
      if (hadCorrectionByPos[i])
        rec.hadCorrection = true
      if (usedHintByPos[i])
        rec.usedHint = true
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
    const pos = Math.min(getCurrentTargetPos(), totalTypableCount - 1)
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
            hadCorrection: Boolean(hadCorrectionByPos[pos] || hadErrorByPos[pos]),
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
    const records = [
      ...recordedByPos.values(),
    ].sort((a, b) => a.index - b.index)

    let correctionOnlyCount = 0
    for (const r of records) {
      if (r.hadCorrection && !r.hadError)
        correctionOnlyCount++
    }
    const effectiveErrorEvents = totalErrorEvents + (options.mode === 'shape'
      ? correctionOnlyCount
      : 0)
    const totalChecked = completedCount + effectiveErrorEvents
    const accuracy = totalChecked > 0
      ? Number(((completedCount / totalChecked) * 100).toFixed(1))
      : 100

    const weakChars: WeakCharSummary[] = records
      .filter(r => r.hadError || (options.mode === 'shape' && r.hadCorrection) || r.totalMs > fastThresholdMs)
      .sort((a, b) => Number(b.hadError) - Number(a.hadError) || Number(b.hadCorrection) - Number(a.hadCorrection) || b.totalMs - a.totalMs)
      .slice(0, 12)
      .map(r => ({
        char: r.char,
        expectedCode: r.expectedCode,
        totalMs: Math.round(r.totalMs),
        hadError: r.hadError,
        hadCorrection: r.hadCorrection,
      }))

    const firstErrorPos = findFirstErrorPos(typedChars)
    const hintTargetPos = isFinished
      ? -1
      : Math.min(firstErrorPos !== -1
          ? firstErrorPos
          : typedChars.length, totalTypableCount - 1)
    const targetChar = hintTargetPos >= 0
      ? (typableChars[hintTargetPos] ?? null)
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
    recordCompositionStart,
    recordCompositionUpdate,
    recordCompositionEnd,
    updateTypedText,
    forceFinish,
    markHintRevealed,
    getSnapshot,
  }
}
