import type { ArticleMeta } from '../types'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  DEFAULT_ARTICLE_ID,
  getNextUnfinishedSegmentIndex,
  normalizeArticleForTyping,
  splitArticleIntoSegments,
} from '../articles'

const dataDir = path.resolve(import.meta.dirname, '../../../public/data')

describe('article natural segmentation', () => {
  it('keeps short articles as a single segment without newlines', () => {
    const content = '第一段话很短。\n第二段话也不长。'
    const segments = splitArticleIntoSegments(content)
    expect(segments).toHaveLength(1)
    expect(segments[0]?.text).toBe('第一段话很短。第二段话也不长。')
    expect(segments[0]?.text).not.toContain('\n')
    expect(normalizeArticleForTyping(content)).toBe('第一段话很短。第二段话也不长。')
  })

  it('merges short paragraphs up to target size and never splits mid-sentence on long paragraphs', () => {
    const shortPara = '春天的风吹过田野，带来了淡淡的花香。'.repeat(4) // ~68 chars
    const mergedContent = [
      shortPara,
      shortPara,
      shortPara,
      shortPara,
      shortPara,
      shortPara,
    ].join('\n')
    const mergedSegments = splitArticleIntoSegments(mergedContent, 220, 300)
    expect(mergedSegments.length).toBeGreaterThanOrEqual(2)
    for (const seg of mergedSegments) {
      expect(seg.text).not.toContain('\n')
      expect(seg.total).toBe(mergedSegments.length)
      expect(seg.text.endsWith('。')).toBe(true)
    }

    const longSentence = '这是一句长度适中的中文测试句子，用来验证超长自然段会被完整句子切开而不会截断。'
    const longPara = longSentence.repeat(18) // ~666 chars
    const longSegments = splitArticleIntoSegments(longPara, 220, 300)
    expect(longSegments.length).toBeGreaterThanOrEqual(3)
    for (const seg of longSegments) {
      expect(seg.text.endsWith('。')).toBe(true)
      expect(seg.charCount).toBeLessThanOrEqual(300)
    }
  })

  it('computes the next unfinished segment index cleanly', () => {
    expect(getNextUnfinishedSegmentIndex(5, [])).toBe(0)
    expect(getNextUnfinishedSegmentIndex(5, [0, 1])).toBe(2)
    expect(getNextUnfinishedSegmentIndex(5, [0, 2, 3])).toBe(1)
    expect(getNextUnfinishedSegmentIndex(3, [0, 1, 2])).toBe(0)
  })
})

describe('built-in classics corpus quality', () => {
  it('contains >= 85 clean articles across core categories in lazy chunks and keeps all 8 legacy IDs', async () => {
    const rawIndex = await readFile(path.join(dataDir, 'articles-index.json'), 'utf8')
    const articles = JSON.parse(rawIndex) as ArticleMeta[]

    expect(articles.length).toBeGreaterThanOrEqual(85)

    const ids = new Set(articles.map(item => item.id))
    expect(ids.has(DEFAULT_ARTICLE_ID)).toBe(true)
    expect(articles.find(item => item.id === DEFAULT_ARTICLE_ID)?.title).toBe('陋室铭')
    for (const legacyId of [
      'freq-01',
      'freq-02',
      'prose-01',
      'prose-02',
      'tech-01',
      'tech-02',
      'classic-01',
      'classic-02',
    ]) {
      expect(ids.has(legacyId)).toBe(true)
    }

    const categories = new Set(articles.map(item => item.category))
    for (const cat of [
      '近现代散文',
      '近现代小说',
      '经典古诗',
      '古文名篇',
      '现代随笔',
    ]) {
      expect(categories.has(cat)).toBe(true)
    }

    const chunkNames = [
      ...new Set(articles.map(item => item.chunk)),
    ]
    const chunkMaps = new Map<string, Record<string, string>>()
    for (const chunk of chunkNames) {
      const rawChunk = await readFile(path.join(dataDir, 'articles', `${chunk}.json`), 'utf8')
      chunkMaps.set(chunk, JSON.parse(rawChunk) as Record<string, string>)
    }

    for (const meta of articles) {
      const content = chunkMaps.get(meta.chunk)?.[meta.id] ?? ''
      expect(content.length).toBeGreaterThan(20)
      expect(content).not.toMatch(/<[^>]+>/)
      expect(content).not.toMatch(/[\u200B-\u200D\uFEFF]/)
      expect(content).not.toContain('「')
      expect(content).not.toContain('」')
    }
  })
})
