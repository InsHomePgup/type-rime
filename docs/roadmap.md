# TypeRime 分阶段开发路线图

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

**目标**：建立「项目自己当数据库」的数据管线，只读解析本地 `MyRimeConfig/rime/`，产出可验证的三大方案静态词库。

- [x] 定义核心静态库与方案类型（`src/engine/types.ts`，严格遵守 `erasableSyntaxOnly`）
- [x] 实现自然码双拼拼写代数（`src/engine/ziranma.ts`），包含标准码、零声母派生码与 26 键位图常量
- [x] 编写 `scripts/sync-rime.ts`（`pnpm sync:rime`），只读解析：
  - `cn_dicts/8105.dict.yaml` → `public/data/pinyin-core.json`（8,181 字，61.2 KB gzip）
  - `core2022.dict.yaml` + `tiger.dict.yaml` + `opencc/hu_cf.txt` + `tiger.extended.dict.yaml` → `public/data/tiger-core.json`（9,767 字 + 28 快符，157.7 KB gzip）& `public/data/tiger-full.json`（99,144 字，1.37 MB gzip）
  - 内置精选文章语料 → `public/data/articles.json`（8 篇，1.5 KB gzip）
  - 版本与统计汇总 → `public/data/meta.json`
- [x] 首页展示真实同步的三大方案词库统计（读取 `/data/meta.json`）
- [x] 编写 Vitest 单元测试验证自然码转换规则与生成词库关键样本（最简码、多音字、容错码）

**验收标准**：`pnpm sync:rime` 生成完整 `public/data/*`；所有单测、`typecheck`、`lint`、`build` 通过。

---

## Phase 2：三方案统一打字引擎与现代打字台

**目标**：实现可每天高频使用的主力打字台，还原真实 Rime 手感。

- [x] 静态词库懒加载与内存索引层（`src/engine/dictionary.ts`）
- [x] 实现三方案统一 `InputScheme` 驱动与模拟输入状态机（空格首选、`;` 次选、`'` 三选、`2..9` 选重、`Tab` 清屏、可选四码自动上屏）
- [x] 实现「系统 Rime 真打跟打模式」切换（`compositionend` 校验）
- [x] 打造极简打字台 UI（平滑光标、实时 CPM/KPS/准确率/码长、禅模式、四档渐进提示：全显 / 仅拆解或拼音 / 卡顿自动浮现 / 纯盲打）
- [x] 底部可折叠联动虚拟键盘（自动随全拼 / 自然码 / 虎码切换键位标签与下一键高亮）
- [x] Web Audio 合成轻快机械按键音效（可选开关）

---

## Phase 3：阶梯关卡、方案专项与文章跟打

**目标**：提供科学的从入门到盲打高速的完整训练路径。

- [ ] 通用阶梯单字关卡（高频 100 / 500 / 1500 / 3000 / 全量常用字）
- [ ] 全拼专项（平翘舌 `z/zh·c/ch·s/sh`、前后鼻音 `in/ing·en/eng`、`n/l` 易混音）
- [ ] 自然码双拼专项（26 键韵母图谱、双拼韵母闪卡、零声母专项）
- [ ] 虎码专项（26 键字根图谱与闪卡、一简 26 字、二简、三简、常用重码组、容错多码、`;` 快符标点）
- [ ] 文章跟打页（内置分类语料 + 自定义粘贴文章/导入 TXT）

---

## Phase 4：本地持久化、FSRS 复习与数据复盘

**目标**：用科学间隔重复与薄弱诊断替代盲目刷题。

- [ ] 接入 Dexie（IndexedDB）：会话记录、逐字统计、26 键位统计、自定义文章、设置
- [ ] 实现错字与慢字自动捕获（首键思考超阈值自动入队）+ FSRS 间隔重复调度算法
- [ ] 每日复习队列页面（按方案独立复习，支持 5 分钟速刷）
- [ ] 数据复盘页：CPM/KPS/准确率趋势图 + 26 键位热力图
- [ ] 方案专属薄弱诊断与一键生成强化练习（虎码薄弱字根反推 / 自然码薄弱声韵母 / 全拼易错音节）
- [ ] 个人数据一键导出 / 导入 JSON 备份（预留私有 GitHub Gist 同步接口）

---

## Phase 5：`Ctrl+K` 三方案查码、字体与打磨

**目标**：完善日常高频辅助能力与长期使用体验。

- [ ] 全局 `Ctrl+K` / `Cmd+K` 三方案对照查码浮窗（查字同屏对比全拼/自然码/虎码最简码/拆解/重码；查码反查候选，支持按需懒加载 `tiger-full.json`）
- [ ] 优化字根显示字体（支持 `TumanPUA` WebFont 子集加载，消除 `hu_cf.txt` 353 个 PUA 字根豆腐块，并提供无字体降级映射）
- [ ] 接入 `MapleMonoMiSans` 或优质等宽中英字体方案
- [ ] PWA 离线支持与移动端查看适配
- [ ] 端到端检查 Cloudflare Pages 部署与加载性能
