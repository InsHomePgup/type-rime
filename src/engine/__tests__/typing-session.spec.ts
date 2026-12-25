import type { DictionaryIndex } from '../dictionary'
import type { PinyinEntryTuple, TigerCoreFile } from '../types'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import { buildDictionaryIndex } from '../dictionary'
import { getTargetCharHint } from '../scheme'
import { splitTigerCodeHint } from '../tiger'
import { createTypingSession } from '../typing-session'

const dataDir = path.resolve(import.meta.dirname, '../../../public/data')

let index: DictionaryIndex

beforeAll(async () => {
  const [pinyinRaw, tigerRaw] = await Promise.all([
    readFile(path.join(dataDir, 'pinyin-core.json'), 'utf8'),
    readFile(path.join(dataDir, 'tiger-core.json'), 'utf8'),
  ])
  index = buildDictionaryIndex(
    JSON.parse(pinyinRaw) as PinyinEntryTuple[],
    JSON.parse(tigerRaw) as TigerCoreFile,
  )
})

describe('native-IME follow-typing engine', () => {
  it('provides accurate hints across all 3 schemes', () => {
    expect(splitTigerCodeHint('eqh', 'eqhx')).toEqual({ code: 'eqh', omittedSuffix: 'x' })
    expect(getTargetCharHint('tiger', '的', index)?.primaryCode).toBe('u')
    expect(getTargetCharHint('tiger', '想', index)?.primaryCode).toBe('eqh')
    expect(getTargetCharHint('ziranma', '中', index)?.primaryCode).toBe('vs')
    expect(getTargetCharHint('ziranma', '爱', index)?.acceptedCodes).toEqual(expect.arrayContaining(['ai', 'al']))
    expect(getTargetCharHint('quanpin', '长', index)?.acceptedCodes).toEqual(expect.arrayContaining(['chang', 'zhang']))
  })

  it('tracks continuous phrase commits, errors, and backspace corrections', () => {
    const session = createTypingSession('我们每天', index, {
      scheme: 'tiger',
      skipPunctuation: true,
    })

    session.recordKeydown('t', 100)
    session.recordKeydown(' ', 150)
    expect(session.updateTypedText('我', 160).event).toBe('progress')

    session.recordKeydown('j', 200)
    session.recordKeydown('a', 250)
    session.recordKeydown(' ', 280)
    expect(session.updateTypedText('我门', 300).event).toBe('error')
    expect(session.getSnapshot(310).errorCount).toBe(1)
    expect(session.getSnapshot(310).cells[1]?.typedChar).toBe('门')

    session.recordKeydown('Backspace', 400)
    expect(session.updateTypedText('我', 410).event).toBe('backspace')
    expect(session.updateTypedText('我们每天', 800).event).toBe('finish')

    const snap = session.getSnapshot(800)
    expect(snap.isFinished).toBe(true)
    expect(snap.completedCount).toBe(4)
    expect(snap.backspaceCount).toBe(1)
    expect(snap.weakChars.some(item => item.char === '们' && item.hadError)).toBe(true)
    expect(snap.cpm).toBeGreaterThan(0)
  })

  it('skips punctuation in target text and strips accidental user punctuation', () => {
    const session = createTypingSession('你好，世界。', index, {
      scheme: 'ziranma',
      skipPunctuation: true,
    })

    expect(session.getSnapshot(0).totalTypableCount).toBe(4)
    const res = session.updateTypedText('你好，世界', 1000)
    expect(res.normalizedText).toBe('你好世界')
    expect(res.event).toBe('finish')

    const snap = session.getSnapshot(1000)
    expect(snap.cells[2]?.status).toBe('skipped')
    expect(snap.cells[5]?.status).toBe('skipped')
  })

  it('enforces exact punctuation when skipPunctuation is false', () => {
    const session = createTypingSession('你，好', index, {
      scheme: 'quanpin',
      skipPunctuation: false,
    })

    expect(session.getSnapshot(0).totalTypableCount).toBe(3)
    expect(session.updateTypedText('你好', 500).event).toBe('error')
    expect(session.updateTypedText('你，好', 900).event).toBe('finish')
  })

  it('ignores modifier keys and computes kps / avgCodeLength / slow chars', () => {
    const session = createTypingSession('的好', index, {
      scheme: 'tiger',
      skipPunctuation: true,
    })

    session.recordKeydown('Shift', 0)
    session.recordKeydown('Control', 0)
    session.recordKeydown('u', 100)
    session.recordKeydown(' ', 150)
    session.updateTypedText('的', 180)
    // Slow char > 1500ms
    session.recordKeydown('b', 2000)
    session.recordKeydown('h', 2100)
    session.recordKeydown(' ', 2150)
    session.updateTypedText('的好', 2200)

    const snap = session.getSnapshot(2200)
    expect(snap.totalKeystrokes).toBe(5)
    expect(snap.avgCodeLength).toBe(2.5)
    expect(snap.kps).toBeGreaterThan(0)
    expect(snap.weakChars.some(item => item.char === '好' && !item.hadError)).toBe(true)
  })
})
