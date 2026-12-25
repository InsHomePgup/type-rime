<script setup lang="ts">
import type { ArticleItem } from '@/engine/types'
import { BookOpen, FileUp, Loader2, Plus, Trash2 } from '@lucide/vue'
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
import { loadCoreDictionary } from '@/engine/dictionary'

const settings = useSettingsStore()
const articlesStore = useArticlesStore()
const router = useRouter()

const builtInArticles = ref<ArticleItem[]>([])
const loading = ref(true)
const selectedCategory = ref('全部')

const dialogOpen = ref(false)
const draftTitle = ref('')
const draftCategory = ref('自定义')
const draftContent = ref('')
const fileInputRef = useTemplateRef<HTMLInputElement>('fileInputRef')

const allArticles = computed(() => [
  ...articlesStore.customArticles,
  ...builtInArticles.value,
])

const categories = computed(() => {
  const set = new Set<string>(['全部'])
  for (const item of allArticles.value)
    set.add(item.category)
  return [...set]
})

const filteredArticles = computed(() => {
  if (selectedCategory.value === '全部')
    return allArticles.value
  return allArticles.value.filter(item => item.category === selectedCategory.value)
})

function isCustomArticle(id: string): boolean {
  return id.startsWith('custom-')
}

function startArticle(id: string): void {
  settings.state.presetId = `article:${id}`
  router.push('/')
}

function triggerFilePick(): void {
  fileInputRef.value?.click()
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
      draftTitle.value = file.name.replace(/\.txt$/i, '')
  }
  reader.readAsText(file, 'utf-8')
  input.value = ''
}

function saveArticle(startImmediately: boolean): void {
  if (!draftContent.value.trim())
    return
  const created = articlesStore.addArticle({
    title: draftTitle.value,
    category: draftCategory.value,
    content: draftContent.value,
  })
  draftTitle.value = ''
  draftCategory.value = '自定义'
  draftContent.value = ''
  dialogOpen.value = false
  if (startImmediately)
    startArticle(created.id)
}

onMounted(async () => {
  try {
    const loaded = await loadCoreDictionary()
    builtInArticles.value = loaded.articles
  }
  finally {
    loading.value = false
  }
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
          支持内置精选文章与粘贴 / 导入本地 .txt（自定义文章保存在浏览器本地）。
        </p>
      </div>

      <Dialog v-model:open="dialogOpen">
        <DialogTrigger as-child>
          <Button>
            <Plus class="mr-1.5 size-4" />
            粘贴 / 导入文章
          </Button>
        </DialogTrigger>
        <DialogContent class="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>添加自定义跟打文章</DialogTitle>
            <DialogDescription>直接粘贴中文段落，或从本地选择 UTF-8 编码的 .txt 文件。</DialogDescription>
          </DialogHeader>

          <div class="py-2 flex flex-col gap-4">
            <div class="gap-3 grid sm:grid-cols-3">
              <div class="flex flex-col gap-1.5 sm:col-span-2">
                <Label for="article-title">标题</Label>
                <Input id="article-title" v-model="draftTitle" placeholder="例如：每日跟打素材" />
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
                  导入 .txt
                </button>
                <input
                  ref="fileInputRef"
                  type="file"
                  accept=".txt,text/plain"
                  class="hidden"
                  @change="onFileSelected"
                >
              </div>
              <textarea
                id="article-content"
                v-model="draftContent"
                rows="6"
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

    <!-- Category filter -->
    <div class="flex flex-wrap gap-1.5 items-center">
      <button
        v-for="cat in categories"
        :key="cat"
        type="button"
        class="text-xs px-3 py-1.5 border rounded-full transition-colors"
        :class="selectedCategory === cat
          ? 'bg-primary text-primary-foreground border-primary'
          : 'bg-card text-muted-foreground hover:text-foreground'"
        @click="selectedCategory = cat"
      >
        {{ cat }}
      </button>
    </div>

    <div v-if="loading" class="text-sm text-muted-foreground py-16 flex gap-2 items-center justify-center">
      <Loader2 class="text-primary size-5 animate-spin" />
      <span>加载语料库…</span>
    </div>

    <div v-else class="gap-4 grid md:grid-cols-2">
      <Card
        v-for="article in filteredArticles"
        :key="article.id"
        class="flex flex-col transition-colors justify-between hover:border-primary/40"
      >
        <CardHeader>
          <div class="flex gap-2 items-start justify-between">
            <div class="flex flex-col gap-1">
              <CardTitle class="text-base flex gap-2 items-center">
                <BookOpen class="text-primary shrink-0 size-4" />
                {{ article.title }}
              </CardTitle>
              <div class="flex flex-wrap gap-2 items-center">
                <Badge variant="secondary" class="text-[11px]">
                  {{ article.category }}
                </Badge>
                <span v-if="article.source" class="text-xs text-muted-foreground">
                  {{ article.source }}
                </span>
                <span class="text-xs text-muted-foreground font-mono">
                  {{ [...article.content].length }} 字
                </span>
              </div>
            </div>

            <Button
              v-if="isCustomArticle(article.id)"
              variant="ghost"
              size="icon"
              class="text-muted-foreground shrink-0 size-8 hover:text-destructive"
              title="删除自定义文章"
              @click="articlesStore.removeArticle(article.id)"
            >
              <Trash2 class="size-4" />
            </Button>
          </div>
          <CardDescription class="text-xs leading-relaxed mt-1 line-clamp-2">
            {{ article.content }}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button size="sm" variant="outline" @click="startArticle(article.id)">
            开始跟打
          </Button>
        </CardContent>
      </Card>
    </div>
  </div>
</template>
