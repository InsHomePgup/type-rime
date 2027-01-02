export interface ArticleSegment {
  index: number
  total: number
  text: string
  charCount: number
}

export const DEFAULT_ARTICLE_ID = 'prose-classic-loushi'
export const DEFAULT_ARTICLE_PRESET_ID = `article:${DEFAULT_ARTICLE_ID}`
export const DEFAULT_ARTICLE_SEGMENT_TARGET = 220
export const MAX_ARTICLE_SEGMENT_LENGTH = 300

export function normalizeArticleForTyping(text: string): string {
  return text.replace(/[\r\n]+/g, '').trim()
}

function splitLongParagraphIntoSentences(paragraph: string): string[] {
  const sentences: string[] = []
  const re = /[^。！？；]+[。！？；]+[”’」』）)]*/g
  let lastIndex = 0
  for (const match of paragraph.matchAll(re)) {
    const start = match.index ?? 0
    if (start > lastIndex) {
      const gap = paragraph.slice(lastIndex, start).trim()
      if (gap)
        sentences.push(gap)
    }
    const piece = match[0].trim()
    if (piece)
      sentences.push(piece)
    lastIndex = start + match[0].length
  }
  if (lastIndex < paragraph.length) {
    const tail = paragraph.slice(lastIndex).trim()
    if (tail)
      sentences.push(tail)
  }
  return sentences.length > 0
    ? sentences
    : [paragraph]
}

export function splitArticleIntoSegments(
  content: string,
  targetChars = DEFAULT_ARTICLE_SEGMENT_TARGET,
  maxChars = MAX_ARTICLE_SEGMENT_LENGTH,
): ArticleSegment[] {
  const paragraphs = content
    .split(/\r?\n+/)
    .map(p => p.trim())
    .filter(Boolean)

  if (paragraphs.length === 0)
    return []

  const flattened = paragraphs.join('')
  const fullLen = [...flattened].length
  if (fullLen <= maxChars) {
    return [
      {
        index: 0,
        total: 1,
        text: flattened,
        charCount: fullLen,
      },
    ]
  }

  // 先把超长自然段按句末标点拆为完整句子块，保证绝不在句中截断
  const atomicUnits: string[] = []
  for (const para of paragraphs) {
    const paraLen = [...para].length
    if (paraLen > maxChars) {
      atomicUnits.push(...splitLongParagraphIntoSentences(para))
    }
    else {
      atomicUnits.push(para)
    }
  }

  const rawSegments: string[] = []
  let current = ''
  let currentLen = 0
  const minSoftTarget = Math.round(targetChars * 0.55)

  for (const unit of atomicUnits) {
    const unitLen = [...unit].length
    if (currentLen === 0) {
      current = unit
      currentLen = unitLen
      continue
    }

    const nextLen = currentLen + unitLen
    if (nextLen <= targetChars) {
      current += unit
      currentLen = nextLen
      continue
    }

    if (currentLen < minSoftTarget && nextLen <= maxChars) {
      current += unit
      currentLen = nextLen
      continue
    }

    rawSegments.push(current)
    current = unit
    currentLen = unitLen
  }

  if (currentLen > 0) {
    rawSegments.push(current)
  }

  const total = rawSegments.length
  return rawSegments.map((text, index) => ({
    index,
    total,
    text,
    charCount: [...text].length,
  }))
}

export function getNextUnfinishedSegmentIndex(
  totalSegments: number,
  completedSegments: readonly number[],
): number {
  if (totalSegments <= 0)
    return 0
  const completed = new Set(completedSegments)
  for (let i = 0; i < totalSegments; i++) {
    if (!completed.has(i))
      return i
  }
  return 0
}
