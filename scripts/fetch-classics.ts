import type { ArticleItem } from '../src/engine/types.ts'
import { writeFile } from 'node:fs/promises'
import path from 'node:path'
import process from 'node:process'
import { Converter } from 'opencc-js'

interface ClassicSpec {
  id: string
  wikiTitle: string
  title: string
  author: string
  category: '近现代散文' | '近现代小说' | '经典古诗' | '古文名篇'
}

const CLASSIC_SPECS: ClassicSpec[] = [
  // 近现代散文
  {
    id: 'modern-prose-beiying',
    wikiTitle: '背影',
    title: '背影',
    author: '朱自清',
    category: '近现代散文',
  },
  {
    id: 'modern-prose-chun',
    wikiTitle: '春 (朱自清)',
    title: '春',
    author: '朱自清',
    category: '近现代散文',
  },
  {
    id: 'modern-prose-hetang',
    wikiTitle: '荷塘月色',
    title: '荷塘月色',
    author: '朱自清',
    category: '近现代散文',
  },
  {
    id: 'modern-prose-congcong',
    wikiTitle: '匆匆',
    title: '匆匆',
    author: '朱自清',
    category: '近现代散文',
  },
  {
    id: 'modern-prose-baicaoyuan',
    wikiTitle: '從百草園到三味書屋',
    title: '从百草园到三味书屋',
    author: '鲁迅',
    category: '近现代散文',
  },
  {
    id: 'modern-prose-tengye',
    wikiTitle: '藤野先生',
    title: '藤野先生',
    author: '鲁迅',
    category: '近现代散文',
  },
  {
    id: 'modern-prose-achang',
    wikiTitle: '阿長與《山海經》',
    title: '阿长与《山海经》',
    author: '鲁迅',
    category: '近现代散文',
  },
  {
    id: 'modern-prose-qiuye',
    wikiTitle: '秋夜 (魯迅)',
    title: '秋夜',
    author: '鲁迅',
    category: '近现代散文',
  },
  {
    id: 'modern-prose-xue',
    wikiTitle: '雪 (鲁迅)',
    title: '雪',
    author: '鲁迅',
    category: '近现代散文',
  },
  {
    id: 'modern-prose-chunjie',
    wikiTitle: '北京的春節',
    title: '北京的春节',
    author: '老舍',
    category: '近现代散文',
  },
  {
    id: 'modern-prose-mao',
    wikiTitle: '貓 (老舍)',
    title: '猫',
    author: '老舍',
    category: '近现代散文',
  },
  {
    id: 'modern-prose-muji',
    wikiTitle: '母雞',
    title: '母鸡',
    author: '老舍',
    category: '近现代散文',
  },
  {
    id: 'modern-prose-baotuquan',
    wikiTitle: '趵突泉的欣賞',
    title: '趵突泉的欣赏',
    author: '老舍',
    category: '近现代散文',
  },
  {
    id: 'modern-prose-luohuasheng',
    wikiTitle: '落花生 (許地山)',
    title: '落花生',
    author: '许地山',
    category: '近现代散文',
  },
  {
    id: 'modern-prose-shaonian',
    wikiTitle: '少年中國說',
    title: '少年中国说',
    author: '梁启超',
    category: '近现代散文',
  },
  {
    id: 'modern-prose-jingye',
    wikiTitle: '敬業與樂業',
    title: '敬业与乐业',
    author: '梁启超',
    category: '近现代散文',
  },
  {
    id: 'modern-prose-muqin',
    wikiTitle: '我的母親 (胡適)',
    title: '我的母亲',
    author: '胡适',
    category: '近现代散文',
  },
  {
    id: 'modern-prose-yuqishu',
    wikiTitle: '與妻書',
    title: '与妻书',
    author: '林觉民',
    category: '近现代散文',
  },
  {
    id: 'modern-prose-kangqiao',
    wikiTitle: '再別康橋',
    title: '再别康桥',
    author: '徐志摩',
    category: '近现代散文',
  },

  // 近现代小说
  {
    id: 'modern-fiction-kongyiji',
    wikiTitle: '孔乙己',
    title: '孔乙己',
    author: '鲁迅',
    category: '近现代小说',
  },
  {
    id: 'modern-fiction-guxiang',
    wikiTitle: '故鄉',
    title: '故乡',
    author: '鲁迅',
    category: '近现代小说',
  },
  {
    id: 'modern-fiction-shexi',
    wikiTitle: '社戲',
    title: '社戏',
    author: '鲁迅',
    category: '近现代小说',
  },

  // 经典古诗
  {
    id: 'poem-jiangjinjiu',
    wikiTitle: '將進酒 (李白)',
    title: '将进酒',
    author: '李白',
    category: '经典古诗',
  },
  {
    id: 'poem-shudaonan',
    wikiTitle: '蜀道難 (李白)',
    title: '蜀道难',
    author: '李白',
    category: '经典古诗',
  },
  {
    id: 'poem-maowu',
    wikiTitle: '茅屋為秋風所破歌',
    title: '茅屋为秋风所破歌',
    author: '杜甫',
    category: '经典古诗',
  },
  {
    id: 'poem-chunjiang',
    wikiTitle: '春江花月夜 (張若虛)',
    title: '春江花月夜',
    author: '张若虚',
    category: '经典古诗',
  },
  {
    id: 'poem-pipaxing',
    wikiTitle: '琵琶行',
    title: '琵琶行',
    author: '白居易',
    category: '经典古诗',
  },
  {
    id: 'poem-shuidiaogetou',
    wikiTitle: '水調歌頭 (明月幾時有)',
    title: '水调歌头·明月几时有',
    author: '苏轼',
    category: '经典古诗',
  },
  {
    id: 'poem-niannujiao',
    wikiTitle: '念奴嬌 (蘇軾)',
    title: '念奴娇·赤壁怀古',
    author: '苏轼',
    category: '经典古诗',
  },
  {
    id: 'poem-manjianghong',
    wikiTitle: '滿江紅 (怒髮衝冠)',
    title: '满江红·怒发冲冠',
    author: '岳飞',
    category: '经典古诗',
  },
  {
    id: 'poem-shengshengman',
    wikiTitle: '聲聲慢 (李清照)',
    title: '声声慢·寻寻觅觅',
    author: '李清照',
    category: '经典古诗',
  },
  {
    id: 'poem-yumeiren',
    wikiTitle: '虞美人 (春花秋月何時了)',
    title: '虞美人·春花秋月何时了',
    author: '李煜',
    category: '经典古诗',
  },

  // 古文名篇
  {
    id: 'prose-classic-yueyang',
    wikiTitle: '岳陽樓記',
    title: '岳阳楼记',
    author: '范仲淹',
    category: '古文名篇',
  },
  {
    id: 'prose-classic-zuiweng',
    wikiTitle: '醉翁亭記',
    title: '醉翁亭记',
    author: '欧阳修',
    category: '古文名篇',
  },
  {
    id: 'prose-classic-taohua',
    wikiTitle: '桃花源記',
    title: '桃花源记',
    author: '陶渊明',
    category: '古文名篇',
  },
  {
    id: 'prose-classic-loushi',
    wikiTitle: '陋室銘',
    title: '陋室铭',
    author: '刘禹锡',
    category: '古文名篇',
  },
  {
    id: 'prose-classic-ailian',
    wikiTitle: '愛蓮說',
    title: '爱莲说',
    author: '周敦颐',
    category: '古文名篇',
  },
  {
    id: 'prose-classic-chibi',
    wikiTitle: '前赤壁賦',
    title: '赤壁赋',
    author: '苏轼',
    category: '古文名篇',
  },
  {
    id: 'prose-classic-lanting',
    wikiTitle: '蘭亭集序',
    title: '兰亭集序',
    author: '王羲之',
    category: '古文名篇',
  },
  {
    id: 'prose-classic-chushi',
    wikiTitle: '出師表',
    title: '出师表',
    author: '诸葛亮',
    category: '古文名篇',
  },
]

const toSimplified = Converter({ from: 't', to: 'cn' })

const NOISE_PREFIXES = [
  '作者：',
  '作者:',
  '姊妹计划',
  '姊妹計劃',
  '本作品',
  '此作品',
  '说明：',
  '說明：',
  '备注：',
  '備註：',
  '注释：',
  '註釋：',
  '参见：',
  '參見：',
  '收录于',
  '收錄於',
  '原载于',
  '原載於',
  'Wikisource',
  'Public domain',
  '分类：',
]

function decodeHtmlEntities(text: string): string {
  return text
    .replaceAll('&nbsp;', ' ')
    .replaceAll('&amp;', '&')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&#39;', '\'')
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number.parseInt(code, 10)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(Number.parseInt(hex, 16)))
}

function normalizeCornerQuotes(text: string): string {
  let result = ''
  for (const ch of text) {
    if (ch === '「')
      result += '“'
    else if (ch === '」')
      result += '”'
    else if (ch === '『')
      result += '‘'
    else if (ch === '』')
      result += '’'
    else
      result += ch
  }
  return result
}

function normalizeText(raw: string): string {
  let text = decodeHtmlEntities(raw)
  text = text.replace(/<[^>]+>/g, '')
  text = text.replace(/\[\d+\]/g, '')
  text = text.replace(/[\u200B-\u200D\uFEFF]/g, '')
  text = toSimplified(text)
  text = normalizeCornerQuotes(text)
  text = text
    .replaceAll('囘', '回')
    .replaceAll('爲', '为')
    .replaceAll('裏', '里')
    .replaceAll('甚么', '什么')
    .replaceAll('祇', '只')
    .replaceAll('牠', '它')
    .replaceAll('妳', '你')
    .replaceAll('靑', '青')
    .replaceAll('吿', '告')
    .replaceAll('隂', '阴')
    .replaceAll('衞', '卫')
    .replaceAll('輭', '软')
    .replaceAll('淸', '清')
    .replaceAll('楡', '榆')
    .replaceAll('豫备', '预备')
    .replaceAll('烂熳', '烂漫')
    .replaceAll('著了', '着了')
    .replaceAll('带领著', '带领着')
    .replaceAll('跟著', '跟着')
    .replaceAll('看著', '看着')
    .replaceAll('听著', '听着')
    .replaceAll('走著', '走着')
    .replaceAll('坐著', '坐着')
    .replaceAll('睡著', '睡着')
    .replaceAll('笑著', '笑着')
    .replaceAll('哭著', '哭着')
    .replaceAll('说著', '说着')
    .replaceAll('想著', '想着')
    .replaceAll('拿著', '拿着')
    .replaceAll('抱著', '抱着')
    .replaceAll('站著', '站着')
    .replaceAll('躺著', '躺着')
    .replaceAll('藏著', '藏着')
    .replaceAll('挂著', '挂着')
    .replaceAll('写著', '写着')
    .replaceAll('读著', '读着')
    .replaceAll('望著', '望着')
    .replaceAll('向著', '向着')
    .replaceAll('对著', '对着')
    .replaceAll('沿著', '沿着')
    .replaceAll('顺著', '顺着')
    .replaceAll('──', '——')
  text = text.replace(/[ \t\u3000]+/g, ' ').trim()
  return text
}

function stripNonContentHtml(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<link\b[^>]*>/gi, '')
    .replace(/<meta\b[^>]*>/gi, '')
    .replace(/<table[\s\S]*?<\/table>/gi, '')
    .replace(/<sup[\s\S]*?<\/sup>/gi, '')
    .replace(/<small[\s\S]*?<\/small>/gi, '')
    .replace(/<span[^>]*class="[^"]*(?:variant-tooltip|mw-editsection|reference|ws-noexport)[^"]*"[^>]*>[\s\S]*?<\/span>/gi, '')
    .replace(/<div[^>]*class="[^"]*(?:ws-header|ws-noexport|license|mw-editsection|reference|reflist|navbox|noprint|printfooter|catlinks|header-box|notes)[^"]*"[\s\S]*?<\/div>/gi, '')
    .replace(/<ol[^>]*class="[^"]*references[^"]*"[\s\S]*?<\/ol>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '')
}

function isNoiseParagraph(line: string, spec: ClassicSpec): boolean {
  if (!line || line.length < 2)
    return true
  if (NOISE_PREFIXES.some(prefix => line.startsWith(prefix)))
    return true
  if (line === spec.title || line === spec.author)
    return true
  if (/^[（(]?[一二三四五六七八九十\d年月日清汉唐宋元明民国]+[）)]?$/.test(line))
    return true
  if (/^\d{4}年\d{1,2}月(?:\d{1,2}日)?[。\s]*$/.test(line))
    return true
  if (/(?:作于|写于|撰于|附记|编者按|本篇收录|选自|原载)\S{0,30}$/.test(line) && line.length < 40)
    return true
  // 去掉末尾常见的单独括号出处或日期落款
  if (/^[（(][^）)]{1,25}[）)]$/.test(line))
    return true
  // 无标点且过短的纯标题行
  if (line.length <= 12 && !/[，。！？；：、“”‘’]/.test(line) && spec.category !== '经典古诗')
    return true
  // 含有明显的维基提示词
  if (/维基文库|公共领域|著作权|版权保护/.test(line))
    return true
  return false
}

function extractParagraphsFromHtml(rawHtml: string, spec: ClassicSpec): string[] {
  const cleaned = stripNonContentHtml(rawHtml)
  const blocks: Array<{ pos: number, text: string }> = []

  // 提取 poem 块（保留诗行，合并成自然段）
  const poemRanges: Array<[number, number]> = []
  const poemRe = /<div[^>]*class="[^"]*\bpoem\b[^"]*"[^>]*>([\s\S]*?)<\/div>/gi
  for (const match of cleaned.matchAll(poemRe)) {
    const start = match.index ?? 0
    const end = start + match[0].length
    poemRanges.push([start, end])
    const inner = match[1] ?? ''
    const poemParas = inner
      .split(/<br\s*\/?>\s*<br\s*\/?>|<\/p>\s*<p[^>]*>/i)
      .map(chunk => chunk.replace(/<br\s*\/?>/gi, ''))
      .map(chunk => normalizeText(chunk))
      .filter(line => !isNoiseParagraph(line, spec))
    for (const para of poemParas) {
      blocks.push({ pos: start, text: para })
    }
  }

  // 提取 poem 范围外的 <p> 段落
  const pRe = /<p[^>]*>([\s\S]*?)<\/p>/gi
  for (const match of cleaned.matchAll(pRe)) {
    const pos = match.index ?? 0
    if (poemRanges.some(([start, end]) => pos >= start && pos <= end))
      continue
    const text = normalizeText(match[1] ?? '')
    if (!isNoiseParagraph(text, spec)) {
      blocks.push({ pos, text })
    }
  }

  blocks.sort((a, b) => a.pos - b.pos)
  let paragraphs = blocks.map(b => b.text)

  // 对纯诗歌且 <p> 很少的页面（如琵琶行），回退按 <br> 切块提取正文
  if (spec.category === '经典古诗' && paragraphs.join('').length < 320 && cleaned.includes('<br')) {
    const rawFallback = cleaned
      .replace(/<\/?(?:div|p|section|article|blockquote|dd|dt|dl)[^>]*>/gi, '\n')
      .replace(/<br\s*\/?>/gi, '\n')
      .split(/\n+/)
      .map(line => normalizeText(line))
      .filter(line => !isNoiseParagraph(line, spec))
    if (rawFallback.join('').length > paragraphs.join('').length) {
      paragraphs = rawFallback
    }
  }

  // 若末尾是短落款日期/签名则裁掉
  while (paragraphs.length > 1) {
    const last = paragraphs[paragraphs.length - 1]!
    if (last.length <= 24 && (/\d{4}年/.test(last) || /^民国|^一九|^二〇|月\s*[一二三四五六七八九十\d]+日|^[—－]+/.test(last))) {
      paragraphs.pop()
    }
    else {
      break
    }
  }

  return paragraphs
}

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms))
}

async function fetchPageHtml(wikiTitle: string, attempt = 1): Promise<string> {
  const url = new URL('https://zh.wikisource.org/w/api.php')
  url.searchParams.set('action', 'parse')
  url.searchParams.set('page', wikiTitle)
  url.searchParams.set('prop', 'text')
  url.searchParams.set('redirects', '1')
  url.searchParams.set('format', 'json')

  const res = await fetch(url, {
    headers: {
      'User-Agent': 'TypeRimeCorpusBuilder/1.0 (educational typing trainer)',
    },
  })

  if (res.status === 429 && attempt <= 4) {
    const waitMs = 2000 * attempt
    console.warn(`  ! 429 for "${wikiTitle}", backing off ${waitMs}ms (attempt ${attempt})`)
    await sleep(waitMs)
    return fetchPageHtml(wikiTitle, attempt + 1)
  }

  if (!res.ok) {
    throw new Error(`HTTP ${res.status} for "${wikiTitle}"`)
  }

  const data = await res.json() as {
    parse?: { text?: { '*'?: string } }
    error?: { info?: string }
  }
  if (data.error || !data.parse?.text?.['*']) {
    throw new Error(data.error?.info ?? `Missing parse text for "${wikiTitle}"`)
  }
  return data.parse.text['*']
}

async function main(): Promise<void> {
  const outPath = path.resolve(import.meta.dirname, './classics-corpus.json')
  const { readFile } = await import('node:fs/promises')
  const onlyArg = process.argv.find(arg => arg.startsWith('--only='))
  const onlySet = onlyArg
    ? new Set(onlyArg.slice('--only='.length).split(',').map(s => s.trim()).filter(Boolean))
    : null

  const existingById = new Map<string, ArticleItem>()
  if (onlySet) {
    try {
      const existing = JSON.parse(await readFile(outPath, 'utf8')) as ArticleItem[]
      for (const item of existing)
        existingById.set(item.id, item)
    }
    catch {
      // ignore missing file
    }
  }

  const articles: ArticleItem[] = []
  const failed: Array<{ title: string, reason: string }> = []

  console.log(`Fetching ${onlySet ? onlySet.size : CLASSIC_SPECS.length} public-domain classics from zh.wikisource.org...`)

  for (let i = 0; i < CLASSIC_SPECS.length; i++) {
    const spec = CLASSIC_SPECS[i]!
    if (onlySet && !onlySet.has(spec.id)) {
      const cached = existingById.get(spec.id)
      if (cached) {
        articles.push({
          ...cached,
          content: cached.content
            .split('\n')
            .map(line => normalizeText(line))
            .filter(Boolean)
            .join('\n'),
        })
      }
      continue
    }

    try {
      const html = await fetchPageHtml(spec.wikiTitle)
      const paragraphs = extractParagraphsFromHtml(html, spec)
      const content = paragraphs.join('\n')
      const charCount = [
        ...content.replace(/\n/g, ''),
      ].length

      if (charCount < 60) {
        console.warn(`  ! [${i + 1}/${CLASSIC_SPECS.length}] SKIP "${spec.title}" (too short: ${charCount} chars)`)
        failed.push({ title: spec.title, reason: `too short (${charCount} chars)` })
      }
      else {
        articles.push({
          id: spec.id,
          title: spec.title,
          category: spec.category,
          source: spec.author,
          content,
        })
        console.log(`  ✓ [${i + 1}/${CLASSIC_SPECS.length}] ${spec.category} · ${spec.title} (${spec.author}) — ${charCount} chars, ${paragraphs.length} paras`)
      }
    }
    catch (err) {
      const reason = err instanceof Error
        ? err.message
        : String(err)
      console.error(`  ✗ [${i + 1}/${CLASSIC_SPECS.length}] FAIL "${spec.title}": ${reason}`)
      failed.push({ title: spec.title, reason })
      const cached = existingById.get(spec.id)
      if (cached)
        articles.push(cached)
    }

    if (i < CLASSIC_SPECS.length - 1) {
      await sleep(1500)
    }
  }

  await writeFile(outPath, `${JSON.stringify(articles, null, 2)}\n`, 'utf8')
  console.log(`\n✓ Saved ${articles.length} classics to ${outPath}`)
  if (failed.length > 0) {
    console.warn(`! ${failed.length} skipped/failed:`, failed)
    process.exitCode = articles.length < 30
      ? 1
      : 0
  }
}

main().catch((err) => {
  console.error('Failed to fetch classics:', err)
  process.exit(1)
})
