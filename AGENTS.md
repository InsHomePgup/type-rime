# AGENTS.md

TypeStudio — 纯前端静态码表驱动的现代中文打字练字台（目前仅支持：全拼 · 自然码双拼 · 虎码），部署于 Cloudflare Pages。

## 技术栈与约束

- **运行时**：Node >= 24 + `pnpm@12.15.0`（`pnpm-workspace.yaml` 使用 `allowBuilds`）。
- **核心栈**：Vue 3.5 + Vite 8.4 + TypeScript 6 + `vue-router` v5 文件路由 + Pinia v4 + `@vueuse/core` v15 + UnoCSS（`presetWind4`）+ shadcn-vue（`reka-ui` + `@lucide/vue`）+ Dexie（IndexedDB）。
- **TypeScript `erasableSyntaxOnly: true`**：严禁使用 `enum`、`namespace` 或构造函数参数属性（`constructor(public x: string)`）。请使用 `as const` 对象与联合类型。这样也保证 Node 24 可直接运行 `scripts/*.ts`。
- **ESLint**：使用 `@antfu/eslint-config` v10 + `unocss` + `formatters`。`public/data/**` 已加入 `ignores`，避免扫描大型生成 JSON。
- **自动导入**：`vue`、`vue-router`、`pinia`、`@vueuse/core`、`src/composables`、`src/stores` 已通过 `unplugin-auto-import` 自动导入；`src/components` 已通过 `unplugin-vue-components` 自动注册。若 dev server 运行中新增 composable，显式 import 可避免热更新未重建索引导致的 `ReferenceError`。
- **Git 提交**：`simple-git-hooks` + `lint-staged` 会在提交时执行 `eslint --fix`。提交信息使用 Conventional Commits 前缀（`feat:`、`fix:`、`chore:`、`docs:`）。

## 重要边界

- **只读引用 Rime 仓库**：`pnpm sync:rime` 默认读取 `../MyRimeConfig/rime/`，**严禁写入或修改 `MyRimeConfig`**。
- **Rime 虎码文件为 CRLF**：解析 `tiger.dict.yaml`、`tiger.extended.dict.yaml`、`core2022.dict.yaml`、`opencc/hu_cf.txt` 时务必按 `/\r?\n/` 分割并清理 `\r`。
- **虎码最简码原则**：本应用默认以 `tiger.dict.yaml` 中每个字的实际简码作为标准判定（如 `的 -> u`、`好 -> bh`、`想 -> eqh`），同时保留容错多码（如 `燕 -> ['ldac', 'ladc']`）。`hu_cf.txt` 提供字根拆解与完整四码供提示与薄弱字根反推。
- **兼容性**：保留 `type-rime:*` `localStorage` 键名以及 `deploy:cf` 的 `--project-name=type-rime`。
- **自然码规则文案**：严禁堆砌语言学术语（翘舌声母、零声母、介音等），保持简洁的两段拆解表述。
- **全局快捷键唯一来源**：统一定义在 `src/lib/shortcuts.ts` 并经 `src/composables/usePracticeShortcuts.ts` 绑定（`Enter` 下一步、`F4` 重打、`F5` 换一组、`Space` 偷看提示并防误触滚动）。

## 验证命令

```bash
pnpm sync:rime                 # 从本地 Rime 配置生成 public/data/*
corepack pnpm exec vitest run  # 运行 Vitest 单元测试
pnpm typecheck                 # 运行 vue-tsc -b --noEmit
pnpm lint                      # 运行 ESLint
pnpm verify:browser            # 无头 Chrome 逐页校验 6 个路由的 Console 与 DOM（免 sudo）
pnpm test:e2e                  # 运行 Playwright E2E（Linux/WSL 需先装系统共享库）
pnpm build                     # 类型检查并构建 dist/
```

## 改动后自测流程

每次完成代码改动后，按顺序执行：

1. `corepack pnpm lint && corepack pnpm typecheck && corepack pnpm exec vitest run`
2. `corepack pnpm verify:browser`（用真实无头 Chrome 逐页检查全部 6 个路由的 Console 与 DOM，第一时间抓出 Vite HMR 缓存异常与运行时报错）
3. 若已安装 Playwright Linux 系统库，再跑 `corepack pnpm test:e2e`

## 文档

- [docs/architecture.md](docs/architecture.md) — 系统架构、静态库结构、双引擎与 FSRS 设计
- [docs/roadmap.md](docs/roadmap.md) — Phase 0–5 分阶段目标与验收清单
