import type { ArticleItem } from '@/engine/types'

export const useArticlesStore = defineStore('articles', () => {
  const customArticles = useStorage<ArticleItem[]>('type-rime:custom-articles:v1', [])

  function addArticle(input: {
    title: string
    category?: string
    content: string
  }): ArticleItem {
    const cleanedContent = input.content
      .split(/\r?\n/)
      .map(line => line.trim())
      .filter(Boolean)
      .join(' ')
    const item: ArticleItem = {
      id: `custom-${Date.now()}`,
      title: input.title.trim() || '未命名文章',
      category: input.category?.trim() || '自定义',
      content: cleanedContent,
    }
    customArticles.value = [item, ...customArticles.value]
    return item
  }

  function removeArticle(id: string): void {
    customArticles.value = customArticles.value.filter(item => item.id !== id)
  }

  return {
    customArticles,
    addArticle,
    removeArticle,
  }
})
