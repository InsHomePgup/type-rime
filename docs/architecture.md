# TypeStudio 系统架构设计

本文档描述 TypeStudio 的纯前端静态数据库架构、拼音/形码双模式统一驱动设计以及本地学习闭环。

## 1. 总体架构

```mermaid
flowchart LR
  subgraph Rime["本地 Rime 配置 (只读)"]
    D1["cn_dicts/8105.dict.yaml"]
    D2["tiger.dict.yaml + core2022.dict.yaml"]
    D3["opencc/hu_cf.txt"]
  end

  Sync["scripts/sync-rime.ts (Node 24)"]

  subgraph Static["仓库静态数据库 (public/data/)"]
    J1["pinyin-core.json"]
    J2["tiger-core.json"]
    J3["tiger-full.json (懒加载)"]
    J4["articles.json"]
    J5["meta.json"]
  end

  subgraph App["Vue 3.5 + Vite 8 纯前端应用 (CF Pages)"]
    Engine["统一 PracticeMode 引擎"]
    UI["练习台 / 形码专项 / 文章 / 设置"]
    IDB["IndexedDB (Dexie)"]
  end

  D1 & D2 & D3 --> Sync
  Sync --> J1 & J2 & J3 & J4 & J5
  J1 & J2 & J3 & J4 & J5 --> Engine
  Engine <--> UI
  UI <--> IDB
```

## 2. 双模式统一 `PracticeMode` 架构

核心引擎通过统一接口屏蔽拼音与形码两种训练范式的差异，各自独立记忆练习预设：

| 维度     | 拼音模式 (`pinyin`)                | 形码模式 (`shape` · 虎码最简码)                      |
| -------- | ---------------------------------- | ---------------------------------------------------- |
| 词库来源 | `pinyin-core.json`                 | `tiger-core.json`（常用）/ `tiger-full.json`（全量） |
| 合法编码 | 多音字全部合法拼音（`ü` 记作 `v`） | `tiger.dict.yaml` 最简码 + 容错多码                  |
| 练习载体 | 文章 / 自然段连贯跟打              | 乱序单字阶梯/专项 + 文章实战跟打                     |
| 提示信息 | 拼音音节 / 首字母                  | 字根拆解 + 最简码 + 灰显省略末码                     |
| 特色专项 | 专注文章节奏与速度                 | 一/二/三/四简、前/中/后 500 切片、重码组             |
| 薄弱反推 | 本轮错/慢字提示                    | 卡壳字高频共现薄弱单字与熟字过滤                     |

## 3. 双模式打字引擎

```mermaid
stateDiagram-v2
  [*] --> Ready
  Ready --> Composing: 物理按键 (模拟引擎) / compositionstart (系统真打)
  Composing --> Composing: 继续键入 / Backspace
  Composing --> Committed: 空格首选 / ';' 次选 / '\'' 三选 / 唯一命中 / compositionend
  Composing --> Ready: Tab / Esc 清屏
  Committed --> Ready: 记录首键延迟与正误，游标前进
```

- **内置模拟引擎（主力）**：直接拦截物理按键，按方案规则实时计算候选与重码，毫秒级采集首键思考时间、逐键延迟、回改次数与错误按键。
  - 虎码支持切换「无顶屏还原手感」与「四码自动上屏训练」，支持空格首选、`;` 次选、`'` 三选、`2..9` 选重、`Tab` 清屏。
- **系统 Rime 真打模式（校验）**：通过隐藏/轻量化输入框监听 `compositionend` 事件，直接用本机 Rime 跟打校验实战手感与选重肌肉记忆。

## 4. 静态数据库 Schema（`public/data/`）

为了保持首屏极速加载并减少 JSON 键名体积，词库采用紧凑元组数组：

### `pinyin-core.json`

```ts
type PinyinEntryTuple = [
  char: string, // 单字
  pinyins: string[], // 按字频降序的合法拼音列表（ü 写作 v）
  weight: number, // 最大字频权重
]
```

### `tiger-core.json` / `tiger-full.json`

```ts
type TigerEntryTuple = [
  char: string, // 单字
  codes: string[], // 最简码及容错多码（按权重降序）
  weight: number, // 最大字频权重
  roots: string, // hu_cf.txt 字根拆解（可能含 TumanPUA 码位）
  fullCode: string, // hu_cf.txt 完整四码
]

interface TigerCoreFile {
  entries: TigerEntryTuple[]
}
```

### `meta.json`

记录生成时间、来源标识、各字典条目数量及虎码 `core2022` 重码组统计。

### `articles.json`

内置文章跟打语料，每篇包含 `id`、`title`、`category`、`content`、`source?`。

## 5. IndexedDB 存储规划（Dexie · Phase 4）

| 表名             | 主键            | 用途                                                           |
| ---------------- | --------------- | -------------------------------------------------------------- |
| `sessions`       | `++id`          | 每次练习会话摘要（方案、模式、CPM、KPS、准确率、时长）         |
| `charStats`      | `[scheme+char]` | 按方案独立的单字累计统计（次数、错误、平均/最近首键延迟）      |
| `fsrsCards`      | `[scheme+char]` | FSRS 间隔重复卡片（stability、difficulty、due、state、lapses） |
| `keyStats`       | `[scheme+key]`  | 26 键位热力图统计（敲击次数、错误次数、平均耗时）              |
| `customArticles` | `++id`          | 用户粘贴/导入的自定义文章                                      |
| `settings`       | `key`           | 提示档位、卡顿阈值、按键音效、手感选项                         |

所有个人数据支持一键导出 / 导入 JSON 备份（后续可选接私有 GitHub Gist 同步）。

## 6. 免费部署拓扑

- **托管平台**：Cloudflare Pages（`pnpm build` → `dist/`）
- **SPA 回落**：`public/_redirects`（`/* /index.html 200`）
- **缓存策略**：`public/_headers` 对 `/assets/*`、`/fonts/*` 启用长期不可变缓存，对 `/data/*.json` 设置 1 小时缓存。
