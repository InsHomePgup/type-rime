import type { ArticleItem } from '@/engine/types'

export interface ArticleProgressRecord {
  completedSegments: number[]
  totalSegments: number
  lastSegmentIndex: number
  lastPracticedAt: number
}

function cleanArticleContent(content: string): string {
  return content
    .split(/\r?\n/)
    .map(line => line.trim())
    .filter(Boolean)
    .join('\n')
}

export const useArticlesStore = defineStore('articles', () => {
  const customArticles = useStorage<ArticleItem[]>('type-rime:custom-articles:v1', [])
  const favoriteIds = useStorage<string[]>('type-rime:favorite-articles:v1', [])
  const progressById = useStorage<Record<string, ArticleProgressRecord>>('type-rime:article-progress:v1', {})

  function addArticle(input: {
    title: string
    category?: string
    source?: string
    content: string
  }): ArticleItem {
    const cleanedContent = cleanArticleContent(input.content)
    const item: ArticleItem = {
      id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: input.title.trim() || '未命名文章',
      category: input.category?.trim() || '自定义',
      ...(input.source?.trim()
        ? {
            source: input.source.trim(),
          }
        : {}),
      content: cleanedContent,
    }
    customArticles.value = [item, ...customArticles.value]
    return item
  }

  function addArticlesBatch(inputs: ReadonlyArray<{
    title: string
    category?: string
    source?: string
    content: string
  }>): ArticleItem[] {
    const created: ArticleItem[] = []
    const now = Date.now()
    for (let i = 0; i < inputs.length; i++) {
      const input = inputs[i]!
      const cleanedContent = cleanArticleContent(input.content)
      if (!cleanedContent)
        continue
      created.push({
        id: `custom-${now}-${i}-${Math.random().toString(36).slice(2, 6)}`,
        title: input.title.trim() || `导入文章 ${i + 1}`,
        category: input.category?.trim() || '自定义',
        ...(input.source?.trim()
          ? {
              source: input.source.trim(),
            }
          : {}),
        content: cleanedContent,
      })
    }
    if (created.length > 0) {
      customArticles.value = [
        ...created,
        ...customArticles.value,
      ]
    }
    return created
  }

  function removeArticle(id: string): void {
    customArticles.value = customArticles.value.filter(item => item.id !== id)
    favoriteIds.value = favoriteIds.value.filter(favId => favId !== id)
    if (id in progressById.value) {
      const next = { ...progressById.value }
      delete next[id]
      progressById.value = next
    }
  }

  function isFavorite(id: string): boolean {
    return favoriteIds.value.includes(id)
  }

  function toggleFavorite(id: string): boolean {
    if (favoriteIds.value.includes(id)) {
      favoriteIds.value = favoriteIds.value.filter(favId => favId !== id)
      return false
    }
    favoriteIds.value = [id, ...favoriteIds.value]
    return true
  }

  function getProgress(id: string): ArticleProgressRecord | undefined {
    return progressById.value[id]
  }

  function markSegmentCompleted(id: string, segmentIndex: number, totalSegments: number): void {
    const prev = progressById.value[id]
    const set = new Set(prev?.totalSegments === totalSegments
      ? prev.completedSegments
      : [])
    set.add(segmentIndex)
    const completedSegments = [...set].sort((a, b) => a - b)
    progressById.value = {
      ...progressById.value,
      [id]: {
        completedSegments,
        totalSegments,
        lastSegmentIndex: Math.min(segmentIndex + 1, Math.max(0, totalSegments - 1)),
        lastPracticedAt: Date.now(),
      },
    }
  }

  function markAllSegmentsCompleted(id: string, totalSegments: number): void {
    const completedSegments = Array.from({ length: totalSegments }, (_, i) => i)
    progressById.value = {
      ...progressById.value,
      [id]: {
        completedSegments,
        totalSegments,
        lastSegmentIndex: 0,
        lastPracticedAt: Date.now(),
      },
    }
  }

  function setLastSegment(id: string, segmentIndex: number, totalSegments: number): void {
    const prev = progressById.value[id]
    const completedSegments = prev?.totalSegments === totalSegments
      ? prev.completedSegments
      : []
    progressById.value = {
      ...progressById.value,
      [id]: {
        completedSegments,
        totalSegments,
        lastSegmentIndex: Math.max(0, Math.min(segmentIndex, Math.max(0, totalSegments - 1))),
        lastPracticedAt: Date.now(),
      },
    }
  }

  function resetProgress(id: string): void {
    if (!(id in progressById.value))
      return
    const next = { ...progressById.value }
    delete next[id]
    progressById.value = next
  }

  return {
    customArticles,
    favoriteIds,
    progressById,
    addArticle,
    addArticlesBatch,
    removeArticle,
    isFavorite,
    toggleFavorite,
    getProgress,
    markSegmentCompleted,
    markAllSegmentsCompleted,
    setLastSegment,
    resetProgress,
  }
})
