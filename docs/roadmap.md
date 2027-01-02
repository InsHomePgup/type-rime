# TypeStudio 分阶段开发路线图

本项目采用分阶段迭代方式推进，每个阶段结束均需通过 `pnpm test -- --run`、`pnpm typecheck`、`pnpm lint`、`pnpm build` 验证。

---

## Phase 0：脚手架升级、建仓与基础设施

**目标**：建立最新 Vue 3.5 + Vite 8.4 + shadcn-vue + antfu 工程底座，明确架构与 Cloudflare Pages 免费部署方案。

- [x] 升级基础模板 [`InsHomePgup/vue3-shadcn-stater`](https://github.com/InsHomePgup/vue3-shadcn-stater) 至最新依赖（Vue 3.5.48、Vite 8.4.5、vue-router 5.7、reka-ui 2.12、`@antfu/eslint-config` 10、Vitest 5、UnoCSS 66）
- [x] 创建公开仓库 `InsHomePgup/type-rime`
- [x] 精简纯前端无关模板代码（移除 `orval`/`axios`/`vue-i18n`/移动跳转脚手架）
- [x] 接入 `dexie` 依赖、配置 `public/_redirects` 与 `public/_headers`（CF Pages）
- [x] 编写 `README.md`、`CLAUDE.md`、`docs/architecture.md`、`docs/roadmap.md`

**验收标准**：`pnpm typecheck && pnpm lint && pnpm build` 全通过并推送到 `origin main`。

---

## Phase 1：Rime 静态词库编译器与核心算法层

**目标**：建立「项目自己当数据库」的数据管线，只读解析本地 `MyRimeConfig/rime/`，产出可验证的拼音与虎码静态词库。

- [x] 定义核心静态库与模式类型（`src/engine/types.ts`，严格遵守 `erasableSyntaxOnly`）
- [x] 编写 `scripts/sync-rime.ts`（`pnpm sync:rime`），只读解析：
  - `cn_dicts/8105.dict.yaml` → `public/data/pinyin-core.json`（8,181 字，61.2 KB gzip）
  - `core2022.dict.yaml` + `tiger.dict.yaml` + `opencc/hu_cf.txt` → `public/data/tiger-core.json`（9,767 字）& `public/data/tiger-full.json`（99,144 字）
  - 内置精选文章语料 → `public/data/articles.json`
  - 版本与统计汇总 → `public/data/meta.json`
- [x] 编写 Vitest 单元测试验证生成词库关键样本（最简码、多音字、容错码）

**验收标准**：`pnpm sync:rime` 生成完整 `public/data/*`；所有单测、`typecheck`、`lint`、`build` 通过。

---

## Phase 2：拼音/形码双模式统一核心与现代打字台

**目标**：实现可每天高频使用的主力练习台，直接使用系统输入法跟打。

- [x] 静态词库懒加载与内存索引层（`src/engine/dictionary.ts`）
- [x] 实现拼音 / 形码双模式统一驱动（独立记忆各自练习预设）
- [x] 实现系统输入法跟打状态机（`compositionend` 校验、标点跳过、实时字/分/击键/准确率/码长）
- [x] 打造极简练习台 UI（四档渐进提示、专注禅模式、Web Audio 按键音效）

---

## Phase 3：形码阶梯关卡、专项与文章跟打

**目标**：提供清晰的拼音文章跟打与形码单字阶梯训练路径。

- [x] 形码前 1500 周期训练（前 / 中 / 后 500 · 5×100 乱序切片）与熟字过滤
- [x] 形码专项（一简 26 字、二简、三简、四码全码、常用重码组、容错多码）
- [x] 文章跟打页（内置公版分类语料 + 自定义粘贴/批量导入 TXT/MD + 自然分段续打）

---

## Phase 4：本地持久化、FSRS 复习与数据复盘

**目标**：用科学间隔重复与薄弱诊断替代盲目刷题。

- [ ] 接入 Dexie（IndexedDB）：会话记录、逐字统计、26 键位统计、自定义文章、设置
- [ ] 实现错字与慢字自动捕获（首键思考超阈值自动入队）+ FSRS 间隔重复调度算法
- [ ] 每日复习队列页面（按模式独立复习，支持 5 分钟速刷）
- [ ] 数据复盘页：CPM/KPS/准确率趋势图 + 26 键位热力图
- [ ] 学习进步曲线（按日/按周追踪字/分、一遍精准率、回改率、平均耗时以及虎码字根/单字累计掌握数变化趋势）
- [ ] 薄弱诊断与一键生成强化练习（形码薄弱字根反推 / 易错慢字回炉）
- [ ] 个人数据一键导出 / 导入 JSON 备份（预留私有 GitHub Gist 同步接口）

---

## Phase 5：`Ctrl+K` 查码、字体与打磨

**目标**：完善日常高频辅助能力与长期使用体验。

- [ ] 全局 `Ctrl+K` / `Cmd+K` 拼音/形码对照查码浮窗（查字同屏对比拼音/虎码最简码/拆解/重码；查码反查候选，支持按需懒加载 `tiger-full.json`）
- [ ] 老手练文加强（定时/赛文挑战模式、个人最佳配速参考线、文章内卡顿与回改热点回看、中英混打与实用语料扩展）
- [x] 优化字根显示字体（接入 `TumanPUA` WebFont 与遍黑体 `Plangothic` 子集回落，消除 `hu_cf.txt` 全部 353 个 PUA 字根与 Ext-B–G 偏旁豆腐块）
- [ ] 接入 `MapleMonoMiSans` 或优质等宽中英字体方案
- [ ] PWA 离线支持与移动端查看适配
- [ ] 端到端检查 Cloudflare Pages 部署与加载性能
