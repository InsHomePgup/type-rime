import { describe, expect, it } from 'vitest'
import { buildDictionaryIndex } from '../dictionary'
import { getTargetCharHint } from '../scheme'
import {
  buildLessonItems,
  buildZiranmaPracticePool,
  getNextZiranmaLesson,
  isZeroInitialPinyin,
  pinyinToZiranma,
  splitPinyinParts,
  ZIRANMA_KEY_LESSONS,
  ZIRANMA_KEYMAP,
  ZIRANMA_ZERO_INITIAL_RULES,
} from '../ziranma'
import { createZiranmaComboSession } from '../ziranma-drill'

describe('ziranma engine', () => {
  it('converts common examples and i/u/v initials accurately', () => {
    expect(pinyinToZiranma('shang').primary).toBe('uh')
    expect(pinyinToZiranma('shi').primary).toBe('ui')
    expect(pinyinToZiranma('shuang').primary).toBe('ud')
    expect(pinyinToZiranma('chi').primary).toBe('ii')
    expect(pinyinToZiranma('cheng').primary).toBe('ig')
    expect(pinyinToZiranma('zhi').primary).toBe('vi')
    expect(pinyinToZiranma('zhong').primary).toBe('vs')
  })

  it('converts all 27 compound finals accurately', () => {
    expect(pinyinToZiranma('qiu').primary).toBe('qq')
    expect(pinyinToZiranma('jia').primary).toBe('jw')
    expect(pinyinToZiranma('hua').primary).toBe('hw')
    expect(pinyinToZiranma('ruan').primary).toBe('rr')
    expect(pinyinToZiranma('yue').primary).toBe('yt')
    expect(pinyinToZiranma('xue').primary).toBe('xt')
    expect(pinyinToZiranma('ying').primary).toBe('yy')
    expect(pinyinToZiranma('kuai').primary).toBe('ky')
    expect(pinyinToZiranma('guo').primary).toBe('go')
    expect(pinyinToZiranma('yun').primary).toBe('yp')
    expect(pinyinToZiranma('song').primary).toBe('ss')
    expect(pinyinToZiranma('xiong').primary).toBe('xs')
    expect(pinyinToZiranma('xiang').primary).toBe('xd')
    expect(pinyinToZiranma('guang').primary).toBe('gd')
    expect(pinyinToZiranma('fen').primary).toBe('ff')
    expect(pinyinToZiranma('geng').primary).toBe('gg')
    expect(pinyinToZiranma('hang').primary).toBe('hh')
    expect(pinyinToZiranma('kan').primary).toBe('kj')
    expect(pinyinToZiranma('hao').primary).toBe('hk')
    expect(pinyinToZiranma('lai').primary).toBe('ll')
    expect(pinyinToZiranma('fei').primary).toBe('fz')
    expect(pinyinToZiranma('xie').primary).toBe('xx')
    expect(pinyinToZiranma('xiao').primary).toBe('xc')
    expect(pinyinToZiranma('zhui').primary).toBe('vv')
    expect(pinyinToZiranma('kou').primary).toBe('kb')
    expect(pinyinToZiranma('xin').primary).toBe('xn')
    expect(pinyinToZiranma('mian').primary).toBe('mm')
  })

  it('matches jqxy+u/v and all 12 a/o/e syllables', () => {
    expect(pinyinToZiranma('ju').accepted).toEqual([
      'ju',
      'jv',
    ])
    expect(pinyinToZiranma('qu').accepted).toEqual([
      'qu',
      'qv',
    ])
    expect(pinyinToZiranma('xu').accepted).toEqual([
      'xu',
      'xv',
    ])
    expect(pinyinToZiranma('yu').accepted).toEqual([
      'yu',
      'yv',
    ])

    expect(ZIRANMA_ZERO_INITIAL_RULES).toHaveLength(12)
    for (const rule of ZIRANMA_ZERO_INITIAL_RULES) {
      const res = pinyinToZiranma(rule.syllable)
      expect(res.primary).toBe(rule.code)
      expect(res.accepted).toEqual([...rule.acceptedCodes])
      expect(isZeroInitialPinyin(rule.syllable)).toBe(true)
    }
  })

  it('splits pinyin cleanly and defines all 26 keys & sequential lessons', () => {
    expect(splitPinyinParts('zhong')).toEqual({
      initial: 'zh',
      final: 'ong',
      isZeroInitial: false,
    })
    expect(splitPinyinParts('ang')).toEqual({
      initial: '',
      final: 'ang',
      isZeroInitial: true,
    })
    expect(ZIRANMA_KEYMAP).toHaveLength(26)
    expect(new Set(ZIRANMA_KEYMAP.map(k => k.key)).size).toBe(26)
    expect(ZIRANMA_KEY_LESSONS.length).toBe(6)
    expect(getNextZiranmaLesson('lesson-iuv')?.id).toBe('lesson-top-row')
    expect(buildLessonItems('lesson-iuv').length).toBe(12)
    expect(buildLessonItems('lesson-aoe').length).toBe(12)

    for (const lesson of ZIRANMA_KEY_LESSONS) {
      for (const item of lesson.items) {
        expect(item.char.length).toBeGreaterThan(0)
        expect(item.primaryCode).toHaveLength(2)
        expect(item.acceptedCodes.every(c => c.length === 2)).toBe(true)
        expect(item.primaryCode).toBe(pinyinToZiranma(item.syllable).primary)
      }
    }
  })

  it('builds practice pools and runs direct lesson & combo sessions', () => {
    const index = buildDictionaryIndex(
      [
        [
          '上',
          ['shang'],
          5000,
        ],
        [
          '想',
          ['xiang'],
          4500,
        ],
        [
          '中',
          ['zhong'],
          4200,
        ],
        [
          '你',
          ['ni'],
          4800,
        ],
        [
          '安',
          ['an'],
          3800,
        ],
      ],
      { entries: [] },
    )

    const transformed = buildZiranmaPracticePool(index, { shuffle: false })
    expect(transformed.some(item => item.syllable === 'shang' && item.primaryCode === 'uh')).toBe(true)
    expect(transformed.some(item => item.syllable === 'ni')).toBe(false)

    const keyU = buildZiranmaPracticePool(index, { filterKey: 'u', shuffle: false })
    expect(keyU.map(item => item.syllable)).toContain('shang')

    const comboDeck = buildZiranmaPracticePool(index, { filterKey: 'h', shuffle: false })
    const shang = comboDeck.find(item => item.syllable === 'shang')!
    const comboSession = createZiranmaComboSession([shang])
    expect(comboSession.handleKey('x', 100)).toEqual({ event: 'wrong', wrongKey: 'x' })
    expect(comboSession.handleKey('u', 200)).toEqual({ event: 'compose' })
    expect(comboSession.handleKey('h', 300)).toEqual({ event: 'finish' })
    expect(comboSession.getSnapshot().isFinished).toBe(true)

    const lessonDeck = buildLessonItems('lesson-iuv').slice(0, 1)
    const lessonSession = createZiranmaComboSession(lessonDeck)
    const item = lessonDeck[0]!
    expect(lessonSession.handleKey(item.primaryCode[0]!, 100).event).toBe('compose')
    expect(lessonSession.handleKey(item.primaryCode[1]!, 200).event).toBe('finish')

    const hint = getTargetCharHint('ziranma', '上', index)
    expect(hint?.primaryCode).toBe('uh')
    expect(hint?.ziranmaInitialKey).toBe('u')
    expect(hint?.ziranmaFinalKey).toBe('h')
  })
})
