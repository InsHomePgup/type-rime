# CLAUDE.md

TypeRime — 纯前端静态码表驱动的现代中文打字练字台（全拼 · 自然码双拼 · 虎码单字最简码），部署于 Cloudflare Pages。

## 技术栈与约束

- **运行时**：Node >= 24 + `pnpm@12.15.0`（`pnpm-workspace.yaml` 使用 `allowBuilds`）。
- **核心栈**：Vue 3.5 + Vite 8.4 + TypeScript 6 + `vue-router` v5 文件路由 + Pinia v4 + `@vueuse/core` v15 + UnoCSS（`presetWind4`）+ shadcn-vue（`reka-ui` + `@lucide/vue`）+ Dexie（IndexedDB）。
- **TypeScript `erasableSyntaxOnly: true`**：严禁使用 `enum`、`namespace` 或构造函数参数属性（`constructor(public x: string)`）。请使用 `as const` 对象与联合类型。这样也保证 Node 24 可直接运行 `scripts/*.ts`。
- **ESLint**：使用 `@antfu/eslint-config` v10 + `unocss` + `formatters`。`public/data/**` 已加入 `ignores`，避免扫描大型生成 JSON。
- **自动导入**：`vue`、`vue-router`、`pinia`、`@vueuse/core`、`src/composables`、`src/stores` 已通过 `unplugin-auto-import` 自动导入；`src/components` 已通过 `unplugin-vue-components` 自动注册。
- **Git 提交**：`simple-git-hooks` + `lint-staged` 会在提交时执行 `eslint --fix`。提交信息使用 Conventional Commits 前缀（`feat:`、`fix:`、`chore:`、`docs:`）。

## 重要边界

- **只读引用 Rime 仓库**：`pnpm sync:rime` 默认读取 `../MyRimeConfig/rime/`，**严禁写入或修改 `MyRimeConfig`**。
- **Rime 虎码文件为 CRLF**：解析 `tiger.dict.yaml`、`tiger.extended.dict.yaml`、`core2022.dict.yaml`、`opencc/hu_cf.txt` 时务必按 `/\r?\n/` 分割并清理 `\r`。
- **虎码最简码原则**：本应用默认以 `tiger.dict.yaml` 中每个字的实际简码作为标准判定（如 `的 -> u`、`好 -> bh`、`想 -> eqh`），同时保留容错多码（如 `燕 -> ['ldac', 'ladc']`）。`hu_cf.txt` 提供字根拆解与完整四码供提示与薄弱字根反推。
- **自然码代数单一事实源**：`src/engine/ziranma.ts` 是全拼转自然码双拼的唯一实现，与 `MyRimeConfig/rime/double_pinyin.schema.yaml` 的 `speller/algebra` 保持严格一致。

## 验证命令

```bash
pnpm sync:rime      # 从本地 Rime 配置生成 public/data/*
pnpm test -- --run  # 运行 Vitest 单元测试
pnpm typecheck      # 运行 vue-tsc -b --noEmit
pnpm lint           # 运行 ESLint
pnpm build          # 类型检查并构建 dist/
```

## 文档

- [docs/architecture.md](docs/architecture.md) — 系统架构、静态库结构、双引擎与 FSRS 设计
- [docs/roadmap.md](docs/roadmap.md) — Phase 0–5 分阶段目标与验收清单
