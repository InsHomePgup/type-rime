import type { DictionaryIndex } from '../dictionary'
import type { PinyinEntryTuple, TigerCoreFile } from '../types'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import { buildDictionaryIndex } from '../dictionary'
import { getTargetCharHint } from '../scheme'
import { splitTigerCodeHint } from '../tiger'
import { mergeTigerCharRecords } from '../tiger-mastery'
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
  it('provides accurate hints across both pinyin and shape modes', () => {
    expect(splitTigerCodeHint('eqh', 'eqhx')).toEqual({ code: 'eqh', omittedSuffix: 'x' })
    expect(getTargetCharHint('shape', '的', index)?.primaryCode).toBe('u')
    expect(getTargetCharHint('shape', '想', index)?.primaryCode).toBe('eqh')
    expect(getTargetCharHint('pinyin', '中', index)?.primaryCode).toBe('zhong')
    expect(getTargetCharHint('pinyin', '长', index)?.acceptedCodes).toEqual(expect.arrayContaining(['chang', 'zhang']))
  })

  it('tracks continuous phrase commits, errors, and backspace corrections', () => {
    const session = createTypingSession('我们每天', index, {
      mode: 'shape',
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
      mode: 'pinyin',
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
      mode: 'pinyin',
      skipPunctuation: false,
    })

    expect(session.getSnapshot(0).totalTypableCount).toBe(3)
    expect(session.updateTypedText('你好', 500).event).toBe('error')
    expect(session.updateTypedText('你，好', 900).event).toBe('finish')
  })

  it('ignores modifier keys and computes kps / avgCodeLength / slow chars', () => {
    const session = createTypingSession('的好', index, {
      mode: 'shape',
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

  it('records in-composition Backspace without double counting (standard and Process key)', () => {
    for (const bsEvent of [
      {
        key: 'Backspace',
        meta: { code: 'Backspace', isComposing: true },
      },
      {
        key: 'Process',
        meta: { code: 'Backspace', isComposing: true },
      },
    ]) {
      const session = createTypingSession('张好', index, {
        mode: 'shape',
        skipPunctuation: true,
      })

      session.recordCompositionStart(100)
      session.recordKeydown('b', 100, { code: 'KeyB', isComposing: true })
      session.recordCompositionUpdate('b', 105)
      session.recordKeydown('p', 150, { code: 'KeyP', isComposing: true })
      session.recordCompositionUpdate('bp', 155)
      session.recordKeydown('c', 200, { code: 'KeyC', isComposing: true })
      session.recordCompositionUpdate('bpc', 205)

      session.recordKeydown(bsEvent.key, 260, bsEvent.meta)
      session.recordCompositionUpdate('bp', 265)
      session.recordKeydown(' ', 310, { code: 'Space', isComposing: true })
      session.recordCompositionEnd('张', 315)
      expect(session.updateTypedText('张', 320).event).toBe('progress')

      session.recordCompositionStart(400)
      session.recordKeydown('b', 400, { code: 'KeyB', isComposing: true })
      session.recordCompositionUpdate('b', 405)
      session.recordKeydown('h', 450, { code: 'KeyH', isComposing: true })
      session.recordCompositionUpdate('bh', 455)
      session.recordKeydown(' ', 500, { code: 'Space', isComposing: true })
      session.recordCompositionEnd('好', 505)
      expect(session.updateTypedText('张好', 510).event).toBe('finish')

      const snap = session.getSnapshot(510)
      expect(snap.backspaceCount).toBe(1)
      expect(snap.records[0]?.hadError).toBe(false)
      expect(snap.records[0]?.hadCorrection).toBe(true)
      expect(snap.records[1]?.hadCorrection).toBe(false)
      expect(snap.cells[0]?.hadCorrection).toBe(true)
      expect(snap.cells[1]?.hadCorrection).toBe(false)
      expect(snap.weakChars).toEqual(expect.arrayContaining([
        expect.objectContaining({ char: '张', hadError: false, hadCorrection: true }),
      ]))
      expect(snap.accuracy).toBeLessThan(100)
    }
  })

  it('detects mobile-style compositionUpdate shrink without Backspace keydown', () => {
    const session = createTypingSession('张', index, {
      mode: 'shape',
      skipPunctuation: true,
    })

    session.recordCompositionStart(100)
    session.recordCompositionUpdate('bpc', 150)
    session.recordCompositionUpdate('bp', 250)
    session.recordCompositionEnd('张', 300)
    expect(session.updateTypedText('张', 310).event).toBe('finish')

    const snap = session.getSnapshot(310)
    expect(snap.backspaceCount).toBe(1)
    expect(snap.records[0]?.hadCorrection).toBe(true)
    expect(snap.records[0]?.hadError).toBe(false)
    expect(snap.weakChars.some(item => item.char === '张' && item.hadCorrection)).toBe(true)
    expect(snap.accuracy).toBeLessThan(100)
  })

  it('detects aborted composition via Escape or empty compositionEnd', () => {
    const session = createTypingSession('张好', index, {
      mode: 'shape',
      skipPunctuation: true,
    })

    // Abort first char via Escape + empty compositionupdate/compositionend
    session.recordCompositionStart(100)
    session.recordKeydown('b', 100, { code: 'KeyB', isComposing: true })
    session.recordCompositionUpdate('b', 105)
    session.recordKeydown('p', 140, { code: 'KeyP', isComposing: true })
    session.recordCompositionUpdate('bp', 145)
    session.recordKeydown('c', 180, { code: 'KeyC', isComposing: true })
    session.recordCompositionUpdate('bpc', 185)
    session.recordKeydown('Escape', 220, { code: 'Escape', isComposing: true })
    session.recordCompositionUpdate('', 225)
    session.recordCompositionEnd('', 230)

    // Retype clean bp -> 张
    session.recordCompositionStart(300)
    session.recordKeydown('b', 300, { code: 'KeyB', isComposing: true })
    session.recordCompositionUpdate('b', 305)
    session.recordKeydown('p', 340, { code: 'KeyP', isComposing: true })
    session.recordCompositionUpdate('bp', 345)
    session.recordKeydown(' ', 380, { code: 'Space', isComposing: true })
    session.recordCompositionEnd('张', 385)
    expect(session.updateTypedText('张', 390).event).toBe('progress')

    // Abort second char via empty compositionEnd (e.g., Space on empty code)
    session.recordCompositionStart(450)
    session.recordKeydown('x', 450, { code: 'KeyX', isComposing: true })
    session.recordCompositionUpdate('x', 455)
    session.recordCompositionEnd('', 500)

    session.recordCompositionStart(560)
    session.recordKeydown('b', 560, { code: 'KeyB', isComposing: true })
    session.recordCompositionUpdate('b', 565)
    session.recordKeydown('h', 600, { code: 'KeyH', isComposing: true })
    session.recordCompositionUpdate('bh', 605)
    session.recordKeydown(' ', 640, { code: 'Space', isComposing: true })
    session.recordCompositionEnd('好', 645)
    expect(session.updateTypedText('张好', 650).event).toBe('finish')

    const snap = session.getSnapshot(650)
    expect(snap.backspaceCount).toBe(1)
    expect(snap.records[0]?.hadCorrection).toBe(true)
    expect(snap.records[1]?.hadCorrection).toBe(true)
  })

  it('flags full code (bpc for 张) and reverse lookup (`vh for 张) as corrections in shape mode', () => {
    const fullCodeSession = createTypingSession('张', index, {
      mode: 'shape',
      skipPunctuation: true,
    })
    fullCodeSession.recordCompositionStart(100)
    fullCodeSession.recordKeydown('b', 100, { code: 'KeyB', isComposing: true })
    fullCodeSession.recordCompositionUpdate('b', 105)
    fullCodeSession.recordKeydown('p', 140, { code: 'KeyP', isComposing: true })
    fullCodeSession.recordCompositionUpdate('bp', 145)
    fullCodeSession.recordKeydown('c', 180, { code: 'KeyC', isComposing: true })
    fullCodeSession.recordCompositionUpdate('bpc', 185)
    fullCodeSession.recordKeydown(' ', 220, { code: 'Space', isComposing: true })
    fullCodeSession.recordCompositionEnd('张', 225)
    fullCodeSession.updateTypedText('张', 230)

    const fullSnap = fullCodeSession.getSnapshot(230)
    expect(fullSnap.records[0]?.hadCorrection).toBe(true)
    expect(fullSnap.records[0]?.hadError).toBe(false)
    expect(fullSnap.accuracy).toBeLessThan(100)
    expect(fullSnap.weakChars[0]).toMatchObject({ char: '张', hadCorrection: true })

    // Reverse lookup with backquote
    const reverseSession = createTypingSession('张', index, {
      mode: 'shape',
      skipPunctuation: true,
    })
    reverseSession.recordCompositionStart(100)
    reverseSession.recordKeydown('`', 100, { code: 'Backquote', isComposing: true })
    reverseSession.recordCompositionUpdate('`', 105)
    reverseSession.recordKeydown('v', 140, { code: 'KeyV', isComposing: true })
    reverseSession.recordCompositionUpdate('`v', 145)
    reverseSession.recordKeydown('h', 180, { code: 'KeyH', isComposing: true })
    reverseSession.recordCompositionUpdate('`vh', 185)
    reverseSession.recordKeydown(' ', 220, { code: 'Space', isComposing: true })
    reverseSession.recordCompositionEnd('张', 225)
    reverseSession.updateTypedText('张', 230)

    const reverseSnap = reverseSession.getSnapshot(230)
    expect(reverseSnap.records[0]?.hadCorrection).toBe(true)
    expect(reverseSnap.accuracy).toBeLessThan(100)
  })

  it('avoids false positives on clean shortest code, multi-code tolerance, 4-code auto-commit, phrase commits, and adjacent backspace', () => {
    // 1. Clean shortest code (张 -> bp)
    const clean = createTypingSession('张', index, { mode: 'shape', skipPunctuation: true })
    clean.recordCompositionStart(100)
    clean.recordKeydown('b', 100, { code: 'KeyB', isComposing: true })
    clean.recordCompositionUpdate('b', 105)
    clean.recordKeydown('p', 140, { code: 'KeyP', isComposing: true })
    clean.recordCompositionUpdate('bp', 145)
    clean.recordKeydown(' ', 180, { code: 'Space', isComposing: true })
    clean.recordCompositionEnd('张', 185)
    clean.updateTypedText('张', 190)
    expect(clean.getSnapshot(190).records[0]?.hadCorrection).toBe(false)
    expect(clean.getSnapshot(190).accuracy).toBe(100)

    // 2. Multi-code tolerance (燕 -> ladc)
    const multi = createTypingSession('燕', index, { mode: 'shape', skipPunctuation: true })
    multi.recordCompositionStart(100)
    multi.recordKeydown('l', 100, { code: 'KeyL', isComposing: true })
    multi.recordKeydown('a', 140, { code: 'KeyA', isComposing: true })
    multi.recordKeydown('d', 180, { code: 'KeyD', isComposing: true })
    multi.recordKeydown('c', 220, { code: 'KeyC', isComposing: true })
    multi.recordCompositionUpdate('ladc', 225)
    multi.recordKeydown(' ', 260, { code: 'Space', isComposing: true })
    multi.recordCompositionEnd('燕', 265)
    multi.updateTypedText('燕', 270)
    expect(multi.getSnapshot(270).records[0]?.hadCorrection).toBe(false)
    expect(multi.getSnapshot(270).accuracy).toBe(100)

    // 3. 4-code 顶屏 (燕 via ldac + 好's b commits 燕, then h commits 好)
    const push = createTypingSession('燕好', index, { mode: 'shape', skipPunctuation: true })
    push.recordCompositionStart(100)
    push.recordKeydown('l', 100, { code: 'KeyL', isComposing: true })
    push.recordKeydown('d', 140, { code: 'KeyD', isComposing: true })
    push.recordKeydown('a', 180, { code: 'KeyA', isComposing: true })
    push.recordKeydown('c', 220, { code: 'KeyC', isComposing: true })
    push.recordKeydown('b', 260, { code: 'KeyB', isComposing: true })
    push.recordCompositionUpdate('ldacb', 265)
    push.recordCompositionEnd('燕', 270)
    push.updateTypedText('燕', 275)
    push.recordCompositionStart(300)
    push.recordKeydown('h', 300, { code: 'KeyH', isComposing: true })
    push.recordKeydown(' ', 340, { code: 'Space', isComposing: true })
    push.recordCompositionEnd('好', 345)
    push.updateTypedText('燕好', 350)
    const pushSnap = push.getSnapshot(350)
    expect(pushSnap.records[0]?.hadCorrection).toBe(false)
    expect(pushSnap.records[1]?.hadCorrection).toBe(false)
    expect(pushSnap.accuracy).toBe(100)

    // 4. Phrase commit in shape mode (我们 committed together)
    const phrase = createTypingSession('我们', index, { mode: 'shape', skipPunctuation: true })
    phrase.recordCompositionStart(100)
    phrase.recordKeydown('t', 100, { code: 'KeyT', isComposing: true })
    phrase.recordKeydown('u', 140, { code: 'KeyU', isComposing: true })
    phrase.recordKeydown('j', 180, { code: 'KeyJ', isComposing: true })
    phrase.recordKeydown('a', 220, { code: 'KeyA', isComposing: true })
    phrase.recordCompositionUpdate('tuja', 225)
    phrase.recordKeydown(' ', 260, { code: 'Space', isComposing: true })
    phrase.recordCompositionEnd('我们', 265)
    phrase.updateTypedText('我们', 270)
    const phraseSnap = phrase.getSnapshot(270)
    expect(phraseSnap.records[0]?.hadCorrection).toBe(false)
    expect(phraseSnap.records[1]?.hadCorrection).toBe(false)
    expect(phraseSnap.accuracy).toBe(100)

    // 5. Deleting committed wrong char at pos 0 does not mark pos 1
    const adj = createTypingSession('张好', index, { mode: 'shape', skipPunctuation: true })
    adj.updateTypedText('长', 100)
    adj.recordKeydown('Backspace', 150)
    adj.updateTypedText('', 160)
    adj.updateTypedText('张', 250)
    adj.updateTypedText('张好', 350)
    const adjSnap = adj.getSnapshot(350)
    expect(adjSnap.records[0]?.hadError).toBe(true)
    expect(adjSnap.records[0]?.hadCorrection).toBe(true)
    expect(adjSnap.records[1]?.hadError).toBe(false)
    expect(adjSnap.records[1]?.hadCorrection).toBe(false)
  })

  it('keeps pinyin mode lenient for in-composition Backspace', () => {
    const session = createTypingSession('张', index, {
      mode: 'pinyin',
      skipPunctuation: true,
    })

    session.recordCompositionStart(100)
    session.recordKeydown('z', 100, { code: 'KeyZ', isComposing: true })
    session.recordCompositionUpdate('z', 105)
    session.recordKeydown('a', 140, { code: 'KeyA', isComposing: true })
    session.recordCompositionUpdate('za', 145)
    session.recordKeydown('Backspace', 180, { code: 'Backspace', isComposing: true })
    session.recordCompositionUpdate('z', 185)
    session.recordKeydown('h', 220, { code: 'KeyH', isComposing: true })
    session.recordKeydown('a', 260, { code: 'KeyA', isComposing: true })
    session.recordKeydown('n', 300, { code: 'KeyN', isComposing: true })
    session.recordKeydown('g', 340, { code: 'KeyG', isComposing: true })
    session.recordKeydown(' ', 380, { code: 'Space', isComposing: true })
    session.recordCompositionEnd('张', 385)
    session.updateTypedText('张', 390)

    const snap = session.getSnapshot(390)
    expect(snap.backspaceCount).toBe(1)
    expect(snap.accuracy).toBe(100)
    expect(snap.weakChars).toEqual([])
  })

  it('attributes bulk 4-code error commit only to the current target char', () => {
    const session = createTypingSession('张好的一是我', index, {
      mode: 'shape',
      skipPunctuation: true,
    })

    expect(session.updateTypedText('张', 100).event).toBe('progress')
    expect(session.updateTypedText('张qwer', 200).event).toBe('error')
    session.markHintRevealed()
    expect(session.getSnapshot(210).targetChar).toBe('好')

    session.recordKeydown('Process', 250, { code: 'Backspace' })
    expect(session.updateTypedText('张qwe', 260).event).toBe('backspace')
    session.recordKeydown('Process', 280, { code: 'Backspace' })
    expect(session.updateTypedText('张qw', 290).event).toBe('backspace')
    session.recordKeydown('Process', 310, { code: 'Backspace' })
    expect(session.updateTypedText('张q', 320).event).toBe('backspace')
    session.recordKeydown('Process', 340, { code: 'Backspace' })
    expect(session.updateTypedText('张', 350).event).toBe('backspace')

    expect(session.updateTypedText('张好', 450).event).toBe('progress')
    expect(session.updateTypedText('张好的', 550).event).toBe('progress')
    expect(session.updateTypedText('张好的一', 650).event).toBe('progress')
    expect(session.updateTypedText('张好的一是', 750).event).toBe('progress')
    expect(session.updateTypedText('张好的一是我', 850).event).toBe('finish')

    const snap = session.getSnapshot(850)
    expect(snap.records[1]).toMatchObject({
      char: '好',
      hadError: true,
      hadCorrection: true,
      usedHint: true,
    })
    for (const pos of [2, 3, 4, 5]) {
      expect(snap.records[pos]).toMatchObject({ hadError: false, hadCorrection: false, usedHint: false })
    }
    expect(snap.weakChars.map(item => item.char)).toEqual(['好'])

    const merged = mergeTigerCharRecords({}, snap.records, {
      hintMode: 'hesitate',
      now: 1000,
    })
    expect(merged.summary.weakInRun).toEqual(['好'])
  })

  it('attributes one-by-one 4-letter ASCII errors only to the current target char', () => {
    const session = createTypingSession('张好的一是我', index, {
      mode: 'shape',
      skipPunctuation: true,
    })

    expect(session.updateTypedText('张', 100).event).toBe('progress')

    for (const [text, t] of [
      ['张q', 150],
      ['张qw', 200],
      ['张qwe', 250],
      ['张qwer', 300],
    ] as const) {
      expect(session.updateTypedText(text, t).event).toBe('error')
      session.markHintRevealed()
      expect(session.getSnapshot(t).targetChar).toBe('好')
    }

    for (const [text, t] of [
      ['张qwe', 350],
      ['张qw', 400],
      ['张q', 450],
      ['张', 500],
    ] as const) {
      session.recordKeydown('Backspace', t, { code: 'Backspace' })
      expect(session.updateTypedText(text, t + 10).event).toBe('backspace')
    }

    expect(session.updateTypedText('张好', 600).event).toBe('progress')
    expect(session.updateTypedText('张好的', 700).event).toBe('progress')
    expect(session.updateTypedText('张好的一', 800).event).toBe('progress')
    expect(session.updateTypedText('张好的一是', 900).event).toBe('progress')
    expect(session.updateTypedText('张好的一是我', 1000).event).toBe('finish')

    const snap = session.getSnapshot(1000)
    expect(snap.records[1]).toMatchObject({
      char: '好',
      hadError: true,
      hadCorrection: true,
      usedHint: true,
    })
    for (const pos of [2, 3, 4, 5]) {
      expect(snap.records[pos]).toMatchObject({ hadError: false, hadCorrection: false, usedHint: false })
    }
    expect(snap.weakChars.map(item => item.char)).toEqual(['好'])
  })

  it('does not taint later chars when a wrong multi-char phrase partially matches target', () => {
    const session = createTypingSession('张好的一是我', index, {
      mode: 'shape',
      skipPunctuation: true,
    })

    expect(session.updateTypedText('张', 100).event).toBe('progress')
    expect(session.updateTypedText('张长的一是', 200).event).toBe('error')
    session.markHintRevealed()
    expect(session.getSnapshot(210).targetChar).toBe('好')

    for (const [text, t] of [
      ['张长的一', 250],
      ['张长的', 300],
      ['张长', 350],
      ['张', 400],
    ] as const) {
      session.recordKeydown('Backspace', t, { code: 'Backspace' })
      expect(session.updateTypedText(text, t + 10).event).toBe('backspace')
    }

    expect(session.updateTypedText('张好', 500).event).toBe('progress')
    expect(session.updateTypedText('张好的', 600).event).toBe('progress')
    expect(session.updateTypedText('张好的一', 700).event).toBe('progress')
    expect(session.updateTypedText('张好的一是', 800).event).toBe('progress')
    expect(session.updateTypedText('张好的一是我', 900).event).toBe('finish')

    const snap = session.getSnapshot(900)
    expect(snap.records[1]).toMatchObject({
      char: '好',
      hadError: true,
      hadCorrection: true,
      usedHint: true,
    })
    for (const pos of [2, 3, 4, 5]) {
      expect(snap.records[pos]).toMatchObject({ hadError: false, hadCorrection: false, usedHint: false })
    }
    expect(snap.weakChars.map(item => item.char)).toEqual(['好'])
  })
})
