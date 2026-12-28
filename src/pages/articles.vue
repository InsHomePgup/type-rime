<script setup lang="ts">
import type { DictionaryIndex } from '@/engine/dictionary'
import type { ArticleItem } from '@/engine/types'
import type { ZiranmaArticleScore } from '@/engine/ziranma-mastery'
import {
  BookOpen,
  CheckCircle2,
  FileUp,
  FolderUp,
  Loader2,
  Plus,
  Search,
  Star,
  Trash2,
} from '@lucide/vue'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { getNextUnfinishedSegmentIndex, splitArticleIntoSegments } from '@/engine/articles'
import { loadCoreDictionary } from '@/engine/dictionary'
import { scoreArticleForZiranma } from '@/engine/ziranma-mastery'
import { useZiranmaMasteryStore } from '@/stores/ziranma-mastery'

type SortMode = 'default' | 'short' | 'long' | 'unmastered'

const CATEGORY_ORDER = [
  '全部',
  '我的收藏',
  '近现代散文',
  '近现代小说',
  '经典古诗',
  '古文名篇',
  '现代随笔',
  '自定义',
] as const

const settings = useSettingsStore()
const articlesStore = useArticlesStore()
const ziranmaMastery = useZiranmaMasteryStore()
const router = useRouter()

const builtInArticles = ref<ArticleItem[]>([])
const dictIndex = shallowRef<DictionaryIndex | null>(null)
const loading = ref(true)
const selectedCategory = ref('全部')
const searchQuery = ref('')
const sortMode = ref<SortMode>('default')
const batchImportNotice = ref<string | null>(null)

const dialogOpen = ref(false)
const draftTitle = ref('')
const draftCategory = ref('自定义')
const draftAuthor = ref('')
const draftContent = ref('')
const fileInputRef = useTemplateRef<HTMLInputElement>('fileInputRef')
const batchInputRef = useTemplateRef<HTMLInputElement>('batchInputRef')

let noticeTimer: ReturnType<typeof setTimeout> | null = null

const allArticles = computed(() => [
  ...articlesStore.customArticles,
  ...builtInArticles.value,
])

const segmentCountMap = computed(() => {
  const map = new Map<string, number>()
  for (const item of allArticles.value) {
    map.set(item.id, splitArticleIntoSegments(item.content).length)
  }
  return map
})

const ziranmaScoreMap = computed(() => {
  const map = new Map<string, ZiranmaArticleScore>()
  if (settings.state.scheme !== 'ziranma' || !dictIndex.value)
    return map
  for (const item of allArticles.value) {
    map.set(item.id, scoreArticleForZiranma(item.content, dictIndex.value, ziranmaMastery.records, ziranmaMastery.rules))
  }
  return map
})

const categoryItems = computed(() => {
  const counts = new Map<string, number>()
  let favCount = 0
  for (const item of allArticles.value) {
    counts.set(item.category, (counts.get(item.category) ?? 0) + 1)
    if (articlesStore.isFavorite(item.id))
      favCount++
  }

  const ordered: Array<{ name: string, count: number }> = []
  for (const name of CATEGORY_ORDER) {
    if (name === '全部') {
      ordered.push({ name, count: allArticles.value.length })
    }
    else if (name === '我的收藏') {
      ordered.push({ name, count: favCount })
    }
    else if (counts.has(name)) {
      ordered.push({
        name,
        count: counts.get(name)!,
      })
    }
  }

  for (const [name, count] of counts.entries()) {
    if (!CATEGORY_ORDER.includes(name as typeof CATEGORY_ORDER[number])) {
      ordered.push({ name, count })
    }
  }
  return ordered
})

const filteredArticles = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  const cat = selectedCategory.value

  const list = allArticles.value.filter((item) => {
    if (cat === '我的收藏') {
      if (!articlesStore.isFavorite(item.id))
        return false
    }
    else if (cat !== '全部' && item.category !== cat) {
      return false
    }
    if (!q)
      return true
    return item.title.toLowerCase().includes(q)
      || (item.source?.toLowerCase().includes(q) ?? false)
      || item.content.toLowerCase().includes(q)
  })

  if (sortMode.value === 'short') {
    return [...list].sort((a, b) => charLength(a.content) - charLength(b.content))
  }
  if (sortMode.value === 'long') {
    return [...list].sort((a, b) => charLength(b.content) - charLength(a.content))
  }
  if (sortMode.value === 'unmastered' && settings.state.scheme === 'ziranma') {
    return [...list].sort((a, b) => {
      const sa = ziranmaScoreMap.value.get(a.id)
      const sb = ziranmaScoreMap.value.get(b.id)
      return (sb?.unmasteredCount ?? 0) - (sa?.unmasteredCount ?? 0)
        || (sb?.weakCount ?? 0) - (sa?.weakCount ?? 0)
    })
  }
  return list
})

function charLength(text: string): number {
  return [
    ...text.replace(/\n/g, ''),
  ].length
}

function getArticleProgressInfo(article: ArticleItem): {
  totalSegments: number
  completedCount: number
  isAllDone: boolean
  nextSegmentIndex: number
} {
  const totalSegments = segmentCountMap.value.get(article.id) ?? 1
  const rec = articlesStore.getProgress(article.id)
  if (!rec || rec.totalSegments !== totalSegments) {
    return {
      totalSegments,
      completedCount: 0,
      isAllDone: false,
      nextSegmentIndex: 0,
    }
  }
  const completedCount = rec.completedSegments.length
  const isAllDone = completedCount >= totalSegments && totalSegments > 0
  return {
    totalSegments,
    completedCount,
    isAllDone,
    nextSegmentIndex: getNextUnfinishedSegmentIndex(totalSegments, rec.completedSegments),
  }
}

function isCustomArticle(id: string): boolean {
  return id.startsWith('custom-')
}

function startArticle(id: string): void {
  settings.state.presetId = `article:${id}`
  router.push('/')
}

function showNotice(msg: string): void {
  batchImportNotice.value = msg
  if (noticeTimer !== null)
    clearTimeout(noticeTimer)
  noticeTimer = setTimeout(() => {
    batchImportNotice.value = null
  }, 4000)
}

function triggerFilePick(): void {
  fileInputRef.value?.click()
}

function triggerBatchPick(): void {
  batchInputRef.value?.click()
}

function onFileSelected(e: Event): void {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file)
    return
  const reader = new FileReader()
  reader.onload = () => {
    const content = typeof reader.result === 'string'
      ? reader.result
      : ''
    draftContent.value = content
    if (!draftTitle.value.trim())
      draftTitle.value = file.name.replace(/\.(?:txt|md)$/i, '')
  }
  reader.readAsText(file, 'utf-8')
  input.value = ''
}

async function onBatchFilesSelected(e: Event): Promise<void> {
  const input = e.target as HTMLInputElement
  const files = [
    ...(input.files ?? []),
  ]
  input.value = ''
  if (files.length === 0)
    return

  const payloads = await Promise.all(files.map(async file => ({
    title: file.name.replace(/\.(?:txt|md)$/i, ''),
    category: '自定义',
    content: await file.text(),
  })))

  const created = articlesStore.addArticlesBatch(payloads)
  if (created.length > 0) {
    showNotice(`已成功批量导入 ${created.length} 篇文章到本地语料库`)
    selectedCategory.value = '自定义'
  }
}

function saveArticle(startImmediately: boolean): void {
  if (!draftContent.value.trim())
    return
  const created = articlesStore.addArticle({
    title: draftTitle.value,
    category: draftCategory.value,
    source: draftAuthor.value,
    content: draftContent.value,
  })
  draftTitle.value = ''
  draftCategory.value = '自定义'
  draftAuthor.value = ''
  draftContent.value = ''
  dialogOpen.value = false
  if (startImmediately)
    startArticle(created.id)
}

onMounted(async () => {
  try {
    const loaded = await loadCoreDictionary()
    builtInArticles.value = loaded.articles
    dictIndex.value = loaded.index
  }
  finally {
    loading.value = false
  }
})

onUnmounted(() => {
  if (noticeTimer !== null)
    clearTimeout(noticeTimer)
})
</script>

<template>
  <div class="flex flex-col gap-6">
    <div class="flex flex-wrap gap-4 items-end justify-between">
      <div class="flex flex-col gap-1.5">
        <h1 class="text-2xl tracking-tight font-semibold">
          文章跟打语料库
        </h1>
        <p class="text-sm text-muted-foreground">
          内置公版近现代语文名篇、经典古诗与古文名篇，长文章自动按自然段切段并记住续打进度。
        </p>
      </div>

      <div class="flex flex-wrap gap-2 items-center">
        <input
          ref="batchInputRef"
          type="file"
          multiple
          accept=".txt,.md,text/plain,text/markdown"
          class="hidden"
          @change="onBatchFilesSelected"
        >
        <Button variant="outline" @click="triggerBatchPick">
          <FolderUp class="mr-1.5 size-4" />
          批量导入 .txt / .md
        </Button>

        <Dialog v-model:open="dialogOpen">
          <DialogTrigger as-child>
            <Button>
              <Plus class="mr-1.5 size-4" />
              添加文章
            </Button>
          </DialogTrigger>
          <DialogContent class="sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>添加自定义跟打文章</DialogTitle>
              <DialogDescription>直接粘贴中文段落，或从本地选择 UTF-8 编码的 .txt / .md 文件（保留自然段换行）。</DialogDescription>
            </DialogHeader>

            <div class="py-2 flex flex-col gap-4">
              <div class="gap-3 grid sm:grid-cols-3">
                <div class="flex flex-col gap-1.5">
                  <Label for="article-title">标题</Label>
                  <Input id="article-title" v-model="draftTitle" placeholder="例如：故都的秋" />
                </div>
                <div class="flex flex-col gap-1.5">
                  <Label for="article-author">作者（可选）</Label>
                  <Input id="article-author" v-model="draftAuthor" placeholder="郁达夫" />
                </div>
                <div class="flex flex-col gap-1.5">
                  <Label for="article-cat">分类</Label>
                  <Input id="article-cat" v-model="draftCategory" placeholder="自定义" />
                </div>
              </div>

              <div class="flex flex-col gap-1.5">
                <div class="flex items-center justify-between">
                  <Label for="article-content">正文</Label>
                  <button
                    type="button"
                    class="text-xs text-primary flex gap-1 items-center hover:underline"
                    @click="triggerFilePick"
                  >
                    <FileUp class="size-3.5" />
                    选择 .txt / .md
                  </button>
                  <input
                    ref="fileInputRef"
                    type="file"
                    accept=".txt,.md,text/plain,text/markdown"
                    class="hidden"
                    @change="onFileSelected"
                  >
                </div>
                <textarea
                  id="article-content"
                  v-model="draftContent"
                  rows="7"
                  placeholder="在此粘贴任意中文文章内容…"
                  class="text-sm px-3 py-2 outline-none border rounded-md bg-background w-full resize-y focus:border-primary"
                />
                <span class="text-xs text-muted-foreground text-right tabular-nums">
                  当前 {{ draftContent.trim().length }} 字符
                </span>
              </div>
            </div>

            <DialogFooter class="gap-2">
              <Button variant="outline" :disabled="!draftContent.trim()" @click="saveArticle(false)">
                仅保存
              </Button>
              <Button :disabled="!draftContent.trim()" @click="saveArticle(true)">
                保存并开始跟打
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </div>

    <div
      v-if="batchImportNotice"
      class="text-xs text-emerald-700 px-4 py-2.5 border border-emerald-500/40 rounded-lg bg-emerald-500/[0.06] flex gap-2 items-center dark:text-emerald-400"
    >
      <CheckCircle2 class="shrink-0 size-4" />
      <span>{{ batchImportNotice }}</span>
    </div>

    <!-- Category filter + Search & Sort -->
    <div class="flex flex-col gap-3">
      <div class="flex flex-wrap gap-1.5 items-center">
        <button
          v-for="cat in categoryItems"
          :key="cat.name"
          type="button"
          class="text-xs px-3 py-1.5 border rounded-full flex gap-1.5 transition-colors items-center tabular-nums"
          :class="selectedCategory === cat.name
            ? 'bg-primary text-primary-foreground border-primary'
            : 'bg-card text-muted-foreground hover:text-foreground'"
          @click="selectedCategory = cat.name"
        >
          <Star v-if="cat.name === '我的收藏'" class="size-3" :class="selectedCategory === cat.name ? 'fill-current' : 'fill-amber-400 text-amber-500'" />
          <span>{{ cat.name }}</span>
          <span class="opacity-70">{{ cat.count }}</span>
        </button>
      </div>

      <div class="flex flex-wrap gap-2.5 items-center justify-between">
        <div class="w-full relative sm:w-64">
          <Search class="text-muted-foreground size-3.5 pointer-events-none left-2.5 top-1/2 absolute -translate-y-1/2" />
          <Input
            v-model="searchQuery"
            placeholder="搜标题、作者或正文片段…"
            class="text-xs pl-8 h-8"
          />
        </div>

        <div class="p-0.5 border rounded-lg bg-muted/40 flex flex-wrap gap-0.5 items-center">
          <button
            v-for="opt in [
              { id: 'default', label: '默认' },
              { id: 'short', label: '较短优先' },
              { id: 'long', label: '长文优先' },
              ...(settings.state.scheme === 'ziranma' ? [{ id: 'unmastered', label: '未会音节优先' }] : []),
            ] as Array<{ id: SortMode, label: string }>"
            :key="opt.id"
            type="button"
            class="text-xs px-2.5 py-1 rounded-md transition-colors"
            :class="sortMode === opt.id
              ? 'bg-background text-foreground font-medium shadow-sm'
              : 'text-muted-foreground hover:text-foreground'"
            @click="sortMode = opt.id"
          >
            {{ opt.label }}
          </button>
        </div>
      </div>
    </div>

    <div v-if="loading" class="text-sm text-muted-foreground py-16 flex gap-2 items-center justify-center">
      <Loader2 class="text-primary size-5 animate-spin" />
      <span>加载语料库…</span>
    </div>

    <div
      v-else-if="filteredArticles.length === 0"
      class="text-sm text-muted-foreground py-16 text-center border rounded-xl bg-muted/20"
    >
      <template v-if="selectedCategory === '我的收藏'">
        还没有收藏的文章，点击任意文章右上角的星标即可收藏到本地。
      </template>
      <template v-else>
        没有匹配的文章。
      </template>
    </div>

    <div v-else class="gap-4 grid md:grid-cols-2">
      <Card
        v-for="article in filteredArticles"
        :key="article.id"
        class="flex flex-col transition-colors justify-between hover:border-primary/40"
        :class="getArticleProgressInfo(article).isAllDone ? 'border-emerald-500/40 bg-emerald-500/[0.02]' : ''"
      >
        <CardHeader>
          <div class="flex gap-2 items-start justify-between">
            <div class="flex flex-col gap-1.5 min-w-0">
              <CardTitle class="text-base flex gap-2 items-center">
                <BookOpen class="text-primary shrink-0 size-4" />
                <span class="truncate">{{ article.title }}</span>
              </CardTitle>
              <div class="flex flex-wrap gap-2 items-center">
                <Badge variant="secondary" class="text-[11px]">
                  {{ article.category }}
                </Badge>
                <span v-if="article.source" class="text-xs text-muted-foreground">
                  {{ article.source }}
                </span>
                <span class="text-xs text-muted-foreground font-mono tabular-nums">
                  {{ charLength(article.content).toLocaleString() }} 字
                </span>
                <span
                  v-if="getArticleProgressInfo(article).totalSegments > 1"
                  class="text-xs text-muted-foreground font-mono tabular-nums"
                >
                  · {{ getArticleProgressInfo(article).totalSegments }} 段
                </span>
              </div>
            </div>

            <div class="flex shrink-0 gap-0.5 items-center">
              <Button
                variant="ghost"
                size="icon"
                class="size-8"
                :class="articlesStore.isFavorite(article.id) ? 'text-amber-500 hover:text-amber-600' : 'text-muted-foreground hover:text-foreground'"
                :title="articlesStore.isFavorite(article.id) ? '取消收藏' : '收藏到本地'"
                @click="articlesStore.toggleFavorite(article.id)"
              >
                <Star class="size-4" :class="articlesStore.isFavorite(article.id) ? 'fill-current' : ''" />
              </Button>
              <Button
                v-if="isCustomArticle(article.id)"
                variant="ghost"
                size="icon"
                class="text-muted-foreground size-8 hover:text-destructive"
                title="删除自定义文章"
                @click="articlesStore.removeArticle(article.id)"
              >
                <Trash2 class="size-4" />
              </Button>
            </div>
          </div>
          <CardDescription class="text-xs leading-relaxed mt-1 line-clamp-2">
            {{ article.content.replace(/\n+/g, ' ') }}
          </CardDescription>
        </CardHeader>

        <CardContent class="flex flex-wrap gap-2 items-center justify-between">
          <div class="text-xs text-muted-foreground flex flex-wrap gap-2 items-center tabular-nums">
            <span
              v-if="getArticleProgressInfo(article).isAllDone"
              class="text-emerald-600 font-medium flex gap-1 items-center dark:text-emerald-400"
            >
              <CheckCircle2 class="size-3.5" />
              已打完
            </span>
            <span v-else-if="getArticleProgressInfo(article).completedCount > 0">
              已打 {{ getArticleProgressInfo(article).completedCount }}/{{ getArticleProgressInfo(article).totalSegments }} 段
            </span>
            <template v-if="ziranmaScoreMap.get(article.id)">
              <span>含 {{ ziranmaScoreMap.get(article.id)!.unmasteredCount }} 未会音节</span>
              <span
                v-if="ziranmaScoreMap.get(article.id)!.weakCount > 0"
                class="text-rose-600 dark:text-rose-400"
              >
                ({{ ziranmaScoreMap.get(article.id)!.weakCount }} 薄弱)
              </span>
            </template>
          </div>

          <Button size="sm" variant="outline" @click="startArticle(article.id)">
            <template v-if="getArticleProgressInfo(article).completedCount > 0 && !getArticleProgressInfo(article).isAllDone">
              继续第 {{ getArticleProgressInfo(article).nextSegmentIndex + 1 }} 段
            </template>
            <template v-else>
              开始跟打
            </template>
          </Button>
        </CardContent>
      </Card>
    </div>
  </div>
</template>
