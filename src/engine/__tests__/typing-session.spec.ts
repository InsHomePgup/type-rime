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

describe('typing engine & dual-mode session', () => {
  it('splits Tiger shortest code from full code correctly', () => {
    expect(splitTigerCodeHint('eqh', 'eqhx')).toEqual({ code: 'eqh', omittedSuffix: 'x' })
    expect(splitTigerCodeHint('u', 'unid')).toEqual({ code: 'u', omittedSuffix: 'nid' })
    expect(splitTigerCodeHint('abcd', 'abcd')).toEqual({ code: 'abcd', omittedSuffix: '' })
  })

  it('handles Quanpin composition, polyphones, backspace, and wrong keys', () => {
    const session = createTypingSession('中长', index, {
      scheme: 'quanpin',
      inputMode: 'simulator',
      tigerAutoCommit4: false,
      skipPunctuation: true,
    })

    // 中 -> zhong + space
    for (const k of ['z', 'h', 'o', 'n', 'g'])
      expect(session.handleKey(k, 100).event).toBe('compose')
    expect(session.getSnapshot(150).candidates[0]).toBe('中')
    expect(session.handleKey(' ', 200).event).toBe('commit-correct')

    // 长 accepts both chang and zhang; test wrong key + backspace + zhang
    session.handleKey('x', 300)
    expect(session.getSnapshot(310).nextExpectedKey).toBe('Backspace')
    expect(session.handleKey('Backspace', 350).event).toBe('backspace')

    for (const k of ['z', 'h', 'a', 'n', 'g'])
      session.handleKey(k, 400)
    expect(session.getSnapshot(450).buffer).toBe('zhang')
    expect(session.getSnapshot(450).nextExpectedKey).toBe(' ')
    const end = session.handleKey(' ', 500)
    expect(end.event).toBe('finish')

    const snap = session.getSnapshot(500)
    expect(snap.isFinished).toBe(true)
    expect(snap.completedCount).toBe(2)
    expect(snap.backspaceCount).toBe(1)
    expect(snap.weakChars.length).toBeGreaterThanOrEqual(1)
  })

  it('handles Ziranma double pinyin including zero-initial derivation', () => {
    const session = createTypingSession('中爱', index, {
      scheme: 'ziranma',
      inputMode: 'simulator',
      tigerAutoCommit4: false,
      skipPunctuation: true,
    })

    expect(session.getSnapshot(0).nextExpectedKey).toBe('v')
    session.handleKey('v', 100)
    expect(session.getSnapshot(100).nextExpectedKey).toBe('s')
    session.handleKey('s', 200)
    expect(session.getSnapshot(200).nextExpectedKey).toBe(' ')
    expect(session.handleKey(' ', 250).event).toBe('commit-correct')

    // 爱 supports both 'ai' and derived 'al'
    const aiHint = getTargetCharHint('ziranma', '爱', index)
    expect(aiHint?.acceptedCodes).toEqual(expect.arrayContaining(['ai', 'al']))
    session.handleKey('a', 300)
    session.handleKey('l', 350)
    expect(session.getSnapshot(360).candidates).toContain('爱')
  })

  it('handles Tiger shortest codes, fault-tolerant multi-codes, and Tab clear', () => {
    const session = createTypingSession('的好想燕', index, {
      scheme: 'tiger',
      inputMode: 'simulator',
      tigerAutoCommit4: false,
      skipPunctuation: true,
    })

    // 的 -> u
    session.handleKey('u', 100)
    expect(session.handleKey(' ', 150).event).toBe('commit-correct')

    // Test Tab clear on 好
    session.handleKey('z', 200)
    expect(session.handleKey('Tab', 220).event).toBe('clear')
    expect(session.getSnapshot(220).buffer).toBe('')

    // 好 -> bh
    session.handleKey('b', 250)
    session.handleKey('h', 300)
    expect(session.handleKey(' ', 350).event).toBe('commit-correct')

    // 想 -> eqh (with omitted suffix x)
    const xiangHint = session.getSnapshot(350).targetHint
    expect(xiangHint?.primaryCode).toBe('eqh')
    expect(xiangHint?.tigerOmittedSuffix).toBe('x')
    for (const k of ['e', 'q', 'h'])
      session.handleKey(k, 400)
    expect(session.handleKey(' ', 450).event).toBe('commit-correct')

    // 燕 accepts fault-tolerant ladc without auto-commit when disabled
    for (const k of ['l', 'a', 'd', 'c'])
      session.handleKey(k, 500)
    expect(session.getSnapshot(550).isFinished).toBe(false)
    expect(session.handleKey(' ', 600).event).toBe('finish')
  })

  it('supports Tiger 4-code auto-commit and ; / \' selection keys', () => {
    const collidingCode = 'ku'
    const cands = index.charsByTigerCode.get(collidingCode) ?? []
    expect(cands.length).toBeGreaterThanOrEqual(2)
    const secondChar = cands[1]!

    const selSession = createTypingSession(secondChar, index, {
      scheme: 'tiger',
      inputMode: 'simulator',
      tigerAutoCommit4: false,
      skipPunctuation: true,
    })
    selSession.handleKey('k', 100)
    selSession.handleKey('u', 150)
    expect(selSession.handleKey(';', 200).event).toBe('finish')

    // Auto-commit 4-code char '燕'
    const autoSession = createTypingSession('燕', index, {
      scheme: 'tiger',
      inputMode: 'simulator',
      tigerAutoCommit4: true,
      skipPunctuation: true,
    })
    autoSession.handleKey('l', 100)
    autoSession.handleKey('d', 150)
    autoSession.handleKey('a', 200)
    expect(autoSession.handleKey('c', 250).event).toBe('finish')
  })

  it('skips Chinese punctuation and supports system IME mode', () => {
    const session = createTypingSession('我们，你好。', index, {
      scheme: 'tiger',
      inputMode: 'ime',
      tigerAutoCommit4: false,
      skipPunctuation: true,
    })

    expect(session.getSnapshot(0).totalTypableCount).toBe(4)
    expect(session.commitImeText('错', 100).event).toBe('commit-wrong')
    expect(session.commitImeText('我', 200).event).toBe('commit-correct')
    expect(session.commitImeText('们', 300).event).toBe('commit-correct')
    // Automatically skipped comma '，'
    expect(session.getSnapshot(300).targetChar).toBe('你')
    expect(session.commitImeText('你好', 600).event).toBe('finish')
    expect(session.getSnapshot(600).cpm).toBeGreaterThan(0)
  })
})
