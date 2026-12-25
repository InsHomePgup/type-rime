# TypeRime

现代中文打字练字台 — 纯前端静态码表驱动，零后端、零延迟、免费部署于 Cloudflare Pages。

同时支持三大输入方案（均同步自个人 Rime 配置）：

- **全拼（Quanpin）**：基于 `8105.dict.yaml` 规范汉字表与真实字频，支持多音字匹配。
- **双拼 · 自然码（Ziranma）**：严格还原 `double_pinyin.schema.yaml` 的 `speller/algebra` 规则（含零声母派生与 `zh/ch/sh` 映射）。
- **虎码单字（Tiger Code · 最简码）**：直接编译自 `tiger.dict.yaml` / `core2022.dict.yaml` / `opencc/hu_cf.txt` / `tiger.extended.dict.yaml`，坚持「出简不出全」最简码判定，并保留容错多码与 `;` 快符标点。

## 技术栈

基于升级后的 [`InsHomePgup/vue3-shadcn-stater`](https://github.com/InsHomePgup/vue3-shadcn-stater)：

- **框架与构建**：Vue 3.5 + Vite 8.4（Rolldown）+ TypeScript 6 + pnpm 12
- **UI 与样式**：shadcn-vue（`reka-ui` + `@lucide/vue`）+ UnoCSS（`presetWind4`）+ **MiSans**（`misans` WOFF2 可变字体），极简浅/深色双主题（`#007AFF` 强调色）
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

- `pinyin-core.json` — 全拼单字库（含多音字与字频）
- `tiger-core.json` — 虎码 `core2022` 常用字最简码 + 拆分 + 快符标点
- `tiger-full.json` — 虎码全量单字库（按需懒加载）
- `articles.json` — 内置精选文章跟打语料
- `meta.json` — 码表版本与统计元数据

> 同步脚本严格**只读**访问 Rime 目录，绝不修改原配置仓库。

## 常用命令

| 命令                 | 说明                                      |
| -------------------- | ----------------------------------------- |
| `pnpm dev`           | 启动 Vite 开发服务器                      |
| `pnpm sync:rime`     | 从 Rime 配置编译静态词库到 `public/data/` |
| `pnpm test -- --run` | 运行 Vitest 单元测试                      |
| `pnpm typecheck`     | 运行 `vue-tsc` 类型检查                   |
| `pnpm lint`          | 运行 ESLint（antfu 规则）                 |
| `pnpm build`         | 类型检查并构建生产包到 `dist/`            |

## Cloudflare Pages 免费部署

仓库已内置 [wrangler.jsonc](wrangler.jsonc)、`public/_redirects`（SPA 路由回落）与 `public/_headers`（静态资源与 JSON 缓存策略）。

### 方式一：Cloudflare Dashboard 关联 GitHub（推荐，免 Token）

在 Cloudflare Pages 中关联 `InsHomePgup/type-rime`：

- **Build command**：`pnpm build`
- **Build output directory**：`dist`
- **Environment variable**：`NODE_VERSION=24`
- **Custom domain**：在项目 `Custom domains` 中添加你的域名（如 `type.inshomepgup.com`），Cloudflare 会自动配置 CNAME 与 SSL。

### 方式二：Wrangler CLI 手动部署

```bash
pnpx wrangler login
pnpm build
pnpx wrangler pages deploy dist --project-name=type-rime
```

后续在 `MyRimeConfig` 更新码表后，本地运行 `pnpm sync:rime` 并提交推送，即可自动触发重新部署。

## 分阶段路线图

详见 [docs/roadmap.md](docs/roadmap.md) 与 [docs/architecture.md](docs/architecture.md)。

| 阶段    | 主题                                                | 状态      |
| ------- | --------------------------------------------------- | --------- |
| Phase 0 | 脚手架升级、建仓、文档与 CF Pages 部署配置          | ✅ 已完成 |
| Phase 1 | Rime 静态词库编译器、自然码代数与数据验证           | ✅ 已完成 |
| Phase 2 | 三方案统一打字核心 + 现代打字台 + 联动虚拟键盘      | ✅ 已完成 |
| Phase 3 | 阶梯单字、专项突破（字根/双拼/重码/快符）与文章跟打 | ✅ 已完成 |
| Phase 4 | IndexedDB 持久化、FSRS 错慢字智能复习与数据复盘     | 🚧 下一步 |
| Phase 5 | `Ctrl+K` 三方案对照查码、TumanPUA 字体与体验打磨    | ⏳ 待开始 |
