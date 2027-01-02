# TypeStudio

现代中文打字练字台 — 纯前端静态码表驱动，零后端、零延迟，已部署于 Cloudflare Pages：

- 🌐 **线上地址**：`https://type.inshomepgup.com`

目前仅支持以下**三种输入方案**（均同步自个人 Rime 配置）：

- **全拼（Quanpin）**：基于词组/整句上下文，专注文章连贯跟打与读音提示。
- **自然码双拼（Ziranma Shuangpin）**：独立 `/shuangpin` 三步学习页——**1. 双拼规则与 26 键码表**（`i/u/v` 三个特殊开头 + `a/o/e` 简单规则）→ **2. 记码表训练**（直接按键，含单键/两键组合）→ **3. 文章练习**（练习台「全显」支持整篇逐字上方标注双拼码）。
- **虎码（Tiger Code · 最简码）**：支持字根练习、乱序单字阶梯/专项（前/中/后 500 切片、一/二/三/四码、常用重码、容错多码）与文章跟打。

## 技术栈

基于升级后的 [`InsHomePgup/vue3-shadcn-stater`](https://github.com/InsHomePgup/vue3-shadcn-stater)：

- **框架与构建**：Vue 3.5 + Vite 8.4（Rolldown）+ TypeScript 6 + pnpm 12
- **UI 与样式**：shadcn-vue（`reka-ui` + `@lucide/vue`）+ UnoCSS（`presetWind4`）+ **霞鹜文楷**（`lxgw-wenkai-screen-webfont` 默认，支持切换 MiSans / 思源宋体 / 系统默认），极简浅/深色双主题（`#007AFF` 强调色）
- **antfu 生态**：`@antfu/eslint-config` v10、`vue-router` v5 文件路由、`unplugin-auto-import`、`unplugin-vue-components`、`@vueuse/core` v15、Pinia v4、Vitest v5
- **本地持久化**：IndexedDB（`dexie`），支持 JSON 导入/导出备份

## 快速开始

```bash
pnpm install
pnpm dev
```

### 从本地 Rime 配置同步静态码表

```bash
# 默认只读读取 ../MyRimeConfig/rime
pnpm sync:rime

# 也可以显式指定路径
node scripts/sync-rime.ts --rime-dir /path/to/rime
# 或通过环境变量
RIME_DIR=/path/to/rime pnpm sync:rime
```

生成产物位于 `public/data/`：

- `pinyin-core.json` — 拼音单字库（含多音字与字频）
- `tiger-core.json` — 虎码 `core2022` 常用字最简码 + 拆分
- `tiger-full.json` — 虎码全量单字库（按需懒加载）
- `articles.json` — 内置精选文章跟打语料
- `meta.json` — 码表版本与统计元数据

> 同步脚本严格**只读**访问 Rime 目录，绝不修改原配置仓库。

## 常用命令

| 命令                 | 说明                                                                     |
| -------------------- | ------------------------------------------------------------------------ |
| `pnpm dev`           | 启动 Vite 开发服务器                                                     |
| `pnpm sync:rime`     | 从 Rime 配置编译静态词库到 `public/data/`                                |
| `pnpm test -- --run` | 运行 Vitest 单元测试                                                     |
| `pnpm typecheck`     | 运行 `vue-tsc` 类型检查                                                  |
| `pnpm lint`          | 运行 ESLint（antfu 规则）                                                |
| `pnpm build`         | 类型检查并构建生产包到 `dist/`                                           |
| `pnpm release`       | 使用 `release-it` 升版、生成 `CHANGELOG.md`、打标签并发布 GitHub Release |

## Cloudflare Pages 手动部署

仓库已内置 `public/_redirects`（SPA 路由回落）与 `public/_headers`（静态资源与 JSON 缓存策略）。

- **线上域名**：`https://type.inshomepgup.com`（代理 CNAME 指向 `type-rime.pages.dev`）

确保环境变量已加载（`CLOUDFLARE_API_TOKEN` 与 `CLOUDFLARE_ACCOUNT_ID`），直接执行：

```bash
pnpm deploy:cf
```

后续在 `MyRimeConfig` 更新码表后，本地运行 `pnpm sync:rime` 即可重新编译词库并手动部署。

## 分阶段路线图

详见 [docs/roadmap.md](docs/roadmap.md) 与 [docs/architecture.md](docs/architecture.md)。

| 阶段    | 主题                                                | 状态      |
| ------- | --------------------------------------------------- | --------- |
| Phase 0 | 脚手架升级、建仓、文档与 CF Pages 部署配置          | ✅ 已完成 |
| Phase 1 | Rime 静态词库编译器与数据验证                       | ✅ 已完成 |
| Phase 2 | 拼音/形码双模式统一核心 + 现代打字台                | ✅ 已完成 |
| Phase 3 | 形码阶梯单字、专项突破（简码/重码）与文章跟打       | ✅ 已完成 |
| Phase 4 | IndexedDB 持久化、FSRS 错慢字智能复习与数据复盘     | 🚧 下一步 |
| Phase 5 | `Ctrl+K` 拼音/形码对照查码、TumanPUA 字体与体验打磨 | ⏳ 待开始 |
