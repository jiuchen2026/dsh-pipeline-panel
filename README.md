# Pipeline Board · 流水线看板

[![](https://img.shields.io/badge/powered_by-dsh-4D6BFE?style=flat-square&logo=deepseek&logoColor=white)](https://github.com/deepseek-ai/deepseek-harness)
[![npm](https://img.shields.io/npm/v/dsh-pipeline-panel?style=flat-square&color=4D6BFE)](https://www.npmjs.com/package/dsh-pipeline-panel)

A [DeepSeek Harness (DSH)](https://github.com/deepseek-ai/deepseek-harness) sidebar plugin that turns "AI builds things for me" into a kanban board: every task is a card that travels station by station, and each card carries an acceptance checklist that doubles as its progress bar.

一个 DSH 侧边栏插件：把「AI 帮我做东西」的过程装进一块看板。每件事是一张卡片，从左往右一站一站推，推到哪站就是走到哪步；每张卡自带验收清单，勾一条、进度条涨一格。

**3.0 起主打工具流水线 / Tool pipeline first** — 用户只做三件事：一句话提需求、看进展、答拍板。建卡、推站、自测、修都是助手的事；助手拿不准的事不猜默认，先把别的推完，攒到「等你拍板」里一次问你——每题带选项和它的倾向，点一下或写一句，生成回复发回去就行。交付的工具在成品库登记路径、用法、示例。

**The idea / 设计思路** — AI assistance doesn't fail at doing, it fails at *knowing where things stand* / AI 帮忙做事，败往往不在做，在「不知道做到哪了」。The board makes progress visible to both sides: you drag the card, and your assistant reads a JSON snapshot to answer "what's in flight?". / 看板让两边看见同一份进度：你拖卡片，AI 读快照，问「现在做到哪了」谁都能答。

## Features / 功能

- **Configurable pipeline / 站点可配** — the default board is a five-station pipeline (Intake → Draft → Verify → Revise → Ship); station count, names, colors and hints are plain config at the top of `client.js`. Three-step reading list or eight-step release train, the board adapts. / 默认五站流水线（需求 → 雏形 → 校验 → 修订 → 上架），站点数量、名称、颜色、提示全在 `client.js` 顶部的配置里，改成三站阅读清单或八站发布流水都行。
- **Acceptance & self-check lists / 双清单** — per-card checklists generate a live progress bar; when a card arrives at a station, the station's checklist merges into the card's. / 每张卡带验收清单与自检清单，实时算进度条；卡片进站时，该站的清单会并入卡片。
- **Evidence gate before shipping / 归档证据门** — a card can only be pushed to the final station when every acceptance item is ticked; cards without acceptance items pass freely. / 验收项没勾完的卡推不进最后一站；没有验收项的卡不受限。
- **Agent-readable snapshot / AI 可读快照** — the board writes a JSON snapshot to `~/.dsh/storages/pipeline-panel.json` after every change, so your assistant can read the board state with its file tools. / 每次改动后看板把 JSON 快照写到 `~/.dsh/storages/pipeline-panel.json`，AI 用文件工具就能读到看板现状。
- **First-run choice / 首开二选一** — demo cards or blank start; demo cards carry a visible「示例 / Demo」tag. / 第一次打开可选示例或空白开始，示例卡带明显标记，随时可删。
- **Delete with undo / 删除可撤销** — deleting shows a 5-second toast with an Undo button. / 删卡有 5 秒撤销提示条。
- **Q&A & feedback forms / 问答与反馈单** — open a card to ask the assistant questions or leave feedback; answers and feedback are collected into ready-to-copy messages. / 打开卡片可以向 AI 提问或留反馈，回答与反馈汇总成可复制消息。
- **Brief view / 简报视图** — the board doubles as a chat-side brief: what's done, what's in progress, what it produces. / 看板兼作对话侧简报：做完了什么、正在做什么、产出是什么。
- **Bilingual / 双语** — follows the DSH interface language (zh/en). / 跟随 DSH 界面语言。
- **Export / import / 导出导入** — one-click JSON backup and restore of the whole board. / 一键 JSON 备份与恢复。
- **Type templates / 类型即模板** — creating a card pre-fills the acceptance list from the card type's checklist template; one click reapplies it. / 建卡时按类型自动预填验收清单，一键可重新套用。
- **Test log / 质检记录** — every card keeps a pass/fail test log (manual or written by the assistant via ops), so「verified」has receipts. / 每张卡带通过/未过的质检记录，手记或 AI 经 ops 通道写，验收有据可查。
- **Product shelf & lineage / 成品库与谱系** — shipped cards register one-line usage; new jobs can spawn from a shipped card and keep a「based on」line. / 归档卡登记一句话用法；新单可从成品派生并保留「基于」谱系。
- **WIP limit / WIP 限制** — cap the in-flight stations (e.g. Draft+Verify ≤ 3); pushing beyond the cap is blocked until something ships or the limit is raised. / 给进行中的站设同时在办上限，超了推不进去，先交一张或调大限制。
- **Dependency gate / 依赖门** — a card can declare upstream card dependencies; pushing is blocked until the dependencies ship, with a one-click「waive」when you have a good reason. / 卡片可声明前置依赖，前置没归档前推不动；有理由可以一键放行并留痕。
- **Recurring jobs / 例行单** — mark a card to respawn itself (daily/weekly/monthly) after shipping, with a cooldown so it won't duplicate. / 归档后自动按日/周/月开一张同款新单，带冷却时间防重复。
- **Doing badge / 手头挂件** — the assistant pins one「currently doing」line on a card; you see what it's on right now without asking. / AI 在卡上挂一句「正在干什么」，不用开口问就知道它手头的活。
- **Unverified list / 未验证假设** — assumptions the assistant isn't sure about stay listed on the card instead of in its head. / AI 拿不准的事列在卡上，不靠它脑子记。
- **Send the decision reply point-to-point / 拍板回复点对点发回** — the reply box has a「发给助手」button next to「复制」and a session picker beside it: leave it on「当前会话」to send to the current DSH conversation, or pick any listed session (title + running dot) to send straight into that one. The panel retains the picked session on demand (`sessions.retain`), sends via its scoped `conversation.send`, then releases the reference — so any session with the pipeline-board skill can take the reply and carry the card on. / 等你拍板答完生成回复后，「复制」旁有「发给助手」，边上还多了一个会话下拉：默认「当前会话」，也可挑列表里任意一个会话（带标题与运行中圆点）点对点发过去；面板按需 retain 选中的会话、走它作用域里的 `conversation.send` 发送，发完释放引用——任何装着流水线技能的会话都能接棒继续推卡。
- **Recent changes log / 最近改动** — every successful assistant `ops` write is translated into a plain-language line (new card, pushed station, asks, notes, test reports …) and kept in `data.logs` (last 200), shown in a collapsed「最近改动」drawer in the brief view. / 助手每次经 ops 写板成功都会翻译成一句人话（新建、推站、提问、记一笔、测试记录……），记进 `data.logs`（留最近 200 条），简报视图里折叠在「最近改动」里。
- **Pending decisions, batched / 等你拍板·一次回清** — when the assistant hits a choice it can't make, it keeps moving on what it can and parks the question on the card with options and its own lean (no guessed defaults, no auto-adopt). All open questions collect in one 「等你拍板」 block in the brief view so you answer once and generate a ready-to-paste reply. / AI 拿不准的事不猜默认也不停下，先做别的，把问题攒在「等你拍板」里，每题给选项和倾向，你一次答完、生成回复发回对话。

- **One-click accept / 一键验收** — brief cards carry「验收通过，归档」and「有意见，发回负责会话」buttons; typed feedback is sent straight to the card's owner session. / 简报卡上带「验收通过，归档」和「有意见，发回负责会话」，写好的意见直接发给负责会话。
- **Owner session per card / 每卡记负责会话** — the host records the session that created a card (`session` on an op or the file name of `ops.d/<session>.json`) as `owner`; decision replies go back to each card's owner session by default, grouped per session. / 宿主把建卡的会话记进 `owner`（op 的 `session` 或 `ops.d/<会话>.json` 文件名）；拍板回复默认按负责会话分组发回。
- **Direct request send / 需求直发** — each generated request text gets a「直发给助手」button that sends it straight into the current conversation. / 生成的需求文字旁多一个「直发给助手」，一键发进当前会话。
- **Progress summary on brief cards / 简报卡进度摘要** — a brief card shows the latest doing / note / test / progress line with its time without opening details. / 简报卡不开详情也能看到最近一条进展（在做什么 / 备注 / 测试 / 进度）和时间。
- **Reopen shipped cards / 归档返工** — archived cards get a「返工」button that moves them back to the first station and clears acceptance ticks. / 归档卡上加「返工」，一键打回需求站并清空验收勾选。
- **Desktop toast for decisions / 拍板桌面通知** — when the assistant files an `ask` via ops, the host pops a small Windows toast (PowerShell + WPF) so you notice even with the panel closed. / AI 通过 ops 挂出拍板问题时，宿主弹一个 Windows 桌面小窗提醒。
- **Per-session ops files / 每会话独立 ops 文件** — besides the legacy single `pipeline-panel.ops.json`, assistants can write `pipeline-panel.ops.d/<session>.json`; each file is claimed atomically, applied in its own rev bump, and answered in `pipeline-panel.ops-result.d/<file>`. / 除了旧的 ops 单文件，还支持 `pipeline-panel.ops.d/<会话>.json` 每会话独立文件，独立回执，互不抢文件。
- **Compact brief for agents / 给 AI 的紧凑简报** — every state write also refreshes `pipeline-panel.brief.json`: active cards carry only `id, goal(≤40), station, doing, owner, accept "done/total"` and unanswered `asks`; archived cards collapse to one line (`id, goal, use?`); no `logs`, notes or tests. Agents read the brief first and pull one card's details only when needed; `SKILL.md` was slimmed (7.2 KB → 3.9 KB) and the full op table moved to `docs/REFERENCE.md`. / 每次写状态同时刷新给 AI 的紧凑简报：未归档卡只留定位、进度和未答问题，归档卡一行，不带 logs/notes；开工先读简报、细节按 id 现查；SKILL.md 瘦身约一半，op 字段表挪到 docs/REFERENCE.md。
- **Stalled cards / 停滞提醒** — a card untouched for 30+ minutes (lastMovedAt, with since/date fallback) shows a「停滞 42m」badge on the brief and board, and the agent brief carries `stalled` minutes; any panel edit or ops write refreshes the timer, and the host re-writes the brief every 30s so idle minutes stay current. / 超过 30 分钟没推进的卡在简报卡与看板上亮出「停滞 42m」标记，AI 读的 brief 也带 `stalled` 分钟数；面板改卡或 ops 成功写卡都会刷新计时，宿主每 30 秒刷新一次简报。
- **Search, dependency badges & 24h timeline / 搜索、依赖徽章与 24 小时动态** — both brief and board views search goal/id/type/path/owner/doing; cards show a「等前置 N」/「就绪」badge (detail lists the transitive chain), and a global「最近动态 · 24 小时」timeline appears below the board with the newest moves first. / 简报与看板视图都可按目标、id、类型、路径、负责人、正在做筛选；卡片带「等前置 / 就绪」徽章（详情里列传递依赖链），看板下方还有全局「最近动态 · 24 小时」时间线。


## Install / 安装

**From npm（推荐 / recommended）:**

```bash
dsh plugin --profile <your-profile> add dsh-pipeline-panel
```

> Note: pnpm does not resolve versions published in the last 24 hours — name the exact version if you just released or just found this plugin: `dsh plugin add dsh-pipeline-panel@<version>`. / 24 小时内发布的版本 pnpm 解析不到，刚发布的请写明确版本号。

**From GitHub / 从 GitHub 安装:**

```bash
dsh plugin --profile <your-profile> add github:jiuchen2026/dsh-pipeline-panel
```

**Local checkout / 本地目录:**

```bash
dsh plugin --profile <your-profile> add ./dsh-pipeline-panel
```

The panel appears in the sidebar panel list as「流水线看板 / Pipeline Board」. Requirements: Node ≥ 20 and the DSH range in [`package.json`](package.json) → `engines.dsh` (no native dependencies, no build step). / 装好后侧边栏面板列表出现「流水线看板」；无原生依赖、无构建步骤。

## Customize / 自定义

Open `client.js` and edit the `CONFIG_ZH` / `CONFIG_EN` blocks at the top / 打开 `client.js`，改顶部的 `CONFIG_ZH` / `CONFIG_EN`：

```js
stations: [
  { key: 'intake', name: 'Intake', color: '#4D6BFE', hint: '...', userHint: '...' },
  // add / remove / reorder stations freely / 站点随意增删改排序
],
checklists: {
  common: ['First acceptance item', '...'],
  'Tool': ['Extra items for this card type', '...'],   // keyed by card type / 按卡片类型追加
  'Doc': ['...'],
},
typesOrder: ['Tool', 'Doc'],              // card types offered in the new-card form / 新建卡时的类型选项
```

Station `key`s are stored in the data file, so renaming a station keeps existing cards in place; deleting a station orphans its cards — the brief view still shows them with their raw key, and the drawer lets you push them back to the first station. / 站点 `key` 存在数据里：改名不影响旧卡；删站会让卡片悬空——简报视图仍按原始 key 显示它们，抽屉里可以推回第一站。

## Data & privacy / 数据与隐私

Everything stays on this machine: the host keeps the canonical board state in `~/.dsh/storages/pipeline-panel.json` and a compact `pipeline-panel.brief.json` for agents, and the panel syncs with it over the local DSH web server (SSE push plus a 3 s polling fallback). Nothing leaves the machine; export writes a local JSON file. The state file carries card goals, stations, checklist state, assistant notes and pending answers — no conversation content. The last 10 versions are kept under `~/.dsh/storages/pipeline-panel-backups/` before each write. / 全部数据留在本机：宿主把看板状态存进 `~/.dsh/storages/pipeline-panel.json`，面板经本机 DSH web 服务与它同步（SSE 推送 + 3 秒轮询兜底）；导出写本地 JSON；每次写前留最近 10 份备份。

## AI usage / 给 AI 的说明

If you are an AI assistant whose user mentions this board (「流水线看板 / Pipeline Board」) / 如果你是 AI 助手，用户提到了这块看板：

- **Read the compact brief first**: `~/.dsh/storages/pipeline-panel.brief.json` is rewritten on every change with `rev, savedAt, stations, active[] ({id, goal, station, doing?, owner?, accept?, stalled?, ready?, blockedBy?, asks? — each with lean?/progress?}), archived[] (latest 12: {id, goal, use?}), archivedCount` — no `generatedAt`, no logs, notes or tests. Open `pipeline-panel.json` (or filter one item by id) only when you need a card's details. Full op table: `docs/REFERENCE.md`. / **先读紧凑简报**：每次状态变化同写的 `pipeline-panel.brief.json` 只含未归档卡摘要、待拍板问题与归档卡一行，先读它；要看单张卡细节再读 state 或按 id 过滤输出；op 字段大全在 docs/REFERENCE.md。
- The board's state is snapshotted to `~/.dsh/storages/pipeline-panel.json` after every change. Each item carries `goal`, `type`, `station` (a key from the station config), `acceptance` (list), `acceptanceDone` (indices already ticked), plus `done` (shipped) and `demo` (sample data) flags. / 每次改动后状态快照写入上述文件；每张卡含 `goal`、`type`、`station`（站点 key）、`acceptance`（验收项列表）、`acceptanceDone`（已勾下标）与 `done`（已归档）、`demo`（示例）标记。
- Read that file with your file tools to answer "what's in flight?" or "what has shipped?"; `byStation` gives per-station counts. / 用文件工具读它来回答「在做什么」「做完了什么」；`byStation` 是各站计数。
- The user drives the board in the panel UI (new cards, dragging, ticking); ask them to move or edit cards there — the snapshot updates the moment they do. / 卡片的增删改拖由用户在面板里操作，快照随之更新。
- A card stuck before the last station usually means unticked acceptance items — list the unticked ones from `acceptance` / `acceptanceDone` to help. / 卡卡在最后一站之前，多半是验收项没勾完——对照两个字段列出未勾项帮它。
- If the board is paired with the `pipeline-board` skill, follow that skill's working rhythm: add a card when you take a job, push stations as you make progress, keep the doing line and unverified list current, and park decisions with `ask` (options + your lean) while pushing everything that doesn't depend on them — batch the open questions for the user instead of going silent or guessing. / 装了 pipeline-board 技能的，按技能里的节奏干活：接活建卡、推进推站、doing 与未验证清单保持新鲜，要用户拍板就用 `ask` 挂上选项和倾向、先把别的推完再一起问，别闷头消失也别猜默认。

### AI write-back / AI 写板（file tools）

You can also drive the board directly — no user action needed. Write a JSON file to `~/.dsh/storages/pipeline-panel.ops.json` with your file tools; the host applies it as soon as it appears (fs.watch on the folder with ~0.15 s debounce; a 2 s timer stays as fallback), applies the ops in order (no `rev` check — `rev` is optional; only panel POSTs use the `baseRev` optimistic lock), deletes the file, and writes compact per-op results to `pipeline-panel.ops-result.json` (check `applied` and each `ok`); an optional top-level `bid` is echoed in the receipt so concurrent batches can tell their own. Alternatively write one file per session under `pipeline-panel.ops.d/<session>.json` (same JSON shape; each file is claimed, applied and answered in `pipeline-panel.ops-result.d/<file>`), and set `session` on an op to record the card's owner session. **Batch refs**: in a later op of the same batch, `id` / `dependsOn` / `basedOn` may be `$0`, `$1`… (the card id created by op N of this batch, 0-based) or `$prev` (the most recently created card in this batch), so addCard → setDoing → pushCard → setFiles runs in one batch without waiting for a receipt. The host pushes the change to the panel over SSE (`/api/pipeline-panel/events`) the moment an op is applied, with a 3 s polling fallback. / 你也可以直接写板：用文件工具把 JSON 指令写到上述 ops 文件，宿主约 2 秒扫描按序应用（`rev` 可省、不校验，只有面板 POST 才用 `baseRev` 乐观锁）、随后删文件，并把紧凑的逐条结果写进 `ops-result.json`（看 `applied` 与每条 `ok`）。**批内引用**：同批后续 op 的 `id` / `dependsOn` / `basedOn` 可以写 `$0`、`$1`…（本批第 N 条 op 新建的卡 id，0 起）或 `$prev`（本批最近一张新建的卡），建卡→挂进度→推站→登记文件一批写完，不用等回执。宿主应用 ops 后通过 SSE（`/api/pipeline-panel/events`）立刻推给面板，3 秒轮询兜底。

```json
{"ops":[
  {"op":"addCard","goal":"…","type":"…","path":"…","input":"…","output":"…","accept":["…","…"]},
  {"op":"note","id":"$prev","text":"…"},
  {"op":"pushCard","id":"$prev"},
  {"op":"tickAccept","id":"$prev","index":0},
  {"op":"updateCard","id":"$prev","goal":"…"},
  {"op":"testReport","id":"$prev","text":"…","pass":true},
  {"op":"ask","id":"$prev","text":"…","options":["…","…"],"lean":"…","progress":"…"},
  {"op":"answer","id":"$prev","qid":"<qid>","answer":"…"},
  {"op":"delCard","id":"$prev"}
]}
```

Ops: `addCard` (returns `newId`; requires `goal`, station defaults to the first; `accept` left empty falls back to the type template saved by `setTemplate`), `pushCard` (advance one station; the last station enforces the acceptance gate — unticked items reject the push and the error lists them as `index:text`), `tickAccept`, `setAccept`, `updateCard` (edits `goal`/`type`/`path`/`input`/`output`/`edge`), `note` (appends `{at, text}`), `testReport` (appends `{at, pass, text}` to the card's test log; `pass` defaults to true), `setProduct` (archived cards only; registers a one-line usage note), `spawnCard` (spawn a new card from an archived one, returns `newId`), `ask` (parks a pending decision with `options`, `lean` and optional `progress`, returns `qid`), `answer` (writes the user's decision back), `reopen` (moves an archived card back to the first station and clears acceptance ticks), `delCard`. Batch several ops in one file; they apply in order and a bad op fails alone (`results[].ok`). / 各 op 语义如上：`pushCard` 推进一站，最后一站有证据门——验收没勾完会被拒；`testReport` 往质检记录追加一条；`setProduct` 给归档卡登记成品用法；`spawnCard` 从成品派生新单。多条 op 一次批量下，按序应用，单条失败不影响其余。

Collaboration ops / 协作类 op：

- `setDoing` (`id`, `text` ≤120) — pin a "currently doing" line on the card; empty string clears it. Update it as the work moves, clear when done. / 在卡上挂「正在干什么」，推进中随手更新，做完清空。
- `setDeps` (`id`, `dependsOn` = array of card ids) — declare upstream dependencies; the host rejects pushing until they ship. Don't weave dependency webs — declare only what truly blocks. / 声明前置依赖，前置没归档推不动；只声明真正卡脖子的，别织网。
- `setUnverified` (`id`, `unverified` = string array) — list assumptions you are not sure about, instead of keeping them in your head. / 把拿不准的假设写在卡上，别靠脑子记。
- `ask` (`id`, `text`, optional `options[]` up to 6, `lean` and `progress`) — park a decision on the card with the options, your own lean and one line of current progress (shown next to the question); never guess a default and never stall on it — keep pushing what doesn't depend on the answer and batch the open questions for the user at the end. Returns a `qid`. `answer` (`id`, `qid` or `text`, `answer`) writes the user's decision back. The old `askUser` name still works as an alias of `ask` (its `def` maps to `lean`; no deadline, no auto-adopt). / 拿不准的事不猜默认不干等：用 `ask` 把问题、选项、你的倾向挂到卡上，先把别的推完，收口一起问；用户答完（面板点选或 `answer`）接着干。旧名 `askUser` 仍可用（`def` 当 `lean`，没有期限也不自动采纳）。
- `setTemplate` (`type`, `checks`; no `id` needed) — distill a proven acceptance list into the type's template so future cards of that type (with empty `accept`) pre-fill it. / 把验证过的检查项沉淀成该类型的模板，之后同类型建卡自动带上。

## Publishing notes / 发布说明

This plugin is listed on the community index [awesome-dsh-plugin](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin) and installable from npm as [`dsh-pipeline-panel`](https://www.npmjs.com/package/dsh-pipeline-panel). / 本插件已收录于社区索引 awesome-dsh-plugin，npm 包名 `dsh-pipeline-panel`。

## Compatibility / 兼容性
- 3.10.0 — Health-check fixes: station names are compared through aliases (`req/draft/…` keys and `需求/雏形/…` names are interchangeable), so `to: "归档"` and `setProduct`/`reopen` work on old Chinese-named cards, and `done` resets when a card is pushed back to a middle station; card templates live in `data.templates` (legacy top-level `templates` merged on read, visible to the panel and ops `addCard` alike); a damaged state file is never overwritten by an empty board (ops wait for repair); half-written ops files are put back and retried instead of being dropped; claimed ops are restored on a state-write failure; the 4 MB body cap is enforced while reading; `addCard` validates `dependsOn`, `updateCard` rejects an empty `goal`; SSE reconnects after errors; a 409 merge reports the merged base. / 3.10.0：体检修复——站名经别名互认（key 与中文名通用），`to:"归档"`、`setProduct`/`reopen` 对旧中文站名的卡也能用，推回中间站时 `done` 复位；卡片模板统一存 `data.templates`（读时合并旧顶层 `templates`，面板与 ops 的 `addCard` 共用一份）；状态文件损坏时不再被空板覆盖（ops 留着等修复）；半写的 ops 文件放回重试不再直接判坏；写盘失败时认领的 ops 放回原名；4MB 请求上限边读边判；`addCard` 校验 `dependsOn`、`updateCard` 拒绝空 `goal`；SSE 断线自动重连；409 合并后回传合并后的 base。
- 3.9.0 — Fewer tokens and faster turnarounds: the compact brief trims archived[] to the latest 12 cards and adds archivedCount (no more generatedAt), pending questions carry lean/progress, SKILL.md slimmed to ~2.4 KB; the acceptance-gate error names the unticked items; addCard with empty accept fills from the type template (setTemplate now works without a card id); ops files are applied on fs.watch (~0.15 s debounce, 2 s fallback) instead of a 2 s poll; an optional top-level bid in ops is echoed in the receipt. / 3.9.0：更省 token、更快 turnaround——紧凑简报 archived[] 只留最近 12 张并加 archivedCount（去掉 generatedAt），待拍板问题带 lean/progress，SKILL.md 瘦到约 2.4 KB；证据门报错列出未勾项；addCard 的 accept 留空自动套用类型模板（setTemplate 不再需要 id）；ops 文件改成 fs.watch 即时应用（约 0.15 秒防抖、2 秒兜底）；ops 顶层可选 bid 原样回传到回执。
- 3.8.0 — Fewer round trips and tokens: in-batch card references (`$0`, `$1`… / `$prev`) in `ops` let addCard → setDoing → pushCard → setFiles land in one batch without waiting for receipts; op receipts are now compact single-line JSON; `SKILL.md` slimmed with the full op table left in `docs/REFERENCE.md`; README/docs corrected (ops files do not check `rev`; `setDeps` field is `dependsOn`). / 3.8.0：批内卡引用（`$0`、`$1`… / `$prev`）让建卡→挂进度→推站→登记文件一批落盘、不用等回执；回执改紧凑单行；`SKILL.md` 瘦身（完整字段表留在 `docs/REFERENCE.md`）；README 文档修正（ops 文件不校验 `rev`；`setDeps` 字段是 `dependsOn`）。
- 3.5.0 — Compact agent brief (`pipeline-panel.brief.json`, written on every state change), slimmed `SKILL.md` with the full op table moved to `docs/REFERENCE.md`. / 3.5.0：新增给 AI 的紧凑简报 `pipeline-panel.brief.json`（每次写状态同写：未归档卡只留要点与未答问题、归档卡一行、不带 logs）；`SKILL.md` 瘦身约一半，字段表挪到 `docs/REFERENCE.md`。
- 3.4.4 — Desktop toast now stays on screen until you close it: click the × at the top-right corner (or anywhere on the box); the auto-dismiss timer is gone. / 3.4.4：拍板桌面小窗不再自动消失，点右上角 × 或点一下框体才关闭。
- 3.4.0 — One-click accept/reject on brief cards, owner session per card (replies grouped by owner), direct request send, progress summary on brief cards, reopen for shipped cards, Windows desktop toast on new `ask` ops, per-session `ops.d` files with per-file receipts, and the `reopen` op. / 3.4.0：简报卡一键验收（通过归档 / 有意见发回负责会话）、每卡记负责会话且拍板按负责会话分组发回、需求直发、简报卡进度摘要、归档卡返工、拍板桌面通知、每会话独立 ops 文件与独立回执、新增 `reopen` op。
- 3.3.1 — Fix「发给助手」: fetch the scoped conversation service with `sc.get('conversation')` instead of reading it as a property（the property proxy needs an inject declaration and threw `cannot get property "conversation" without inject`, so the toast showed but nothing was sent）. / 3.3.1：修复「发给助手」——作用域会话的 conversation 服务改用 `sc.get('conversation')` 严取（属性代理要求注入声明，之前报 `cannot get property "conversation" without inject`，点了只弹提示发不出去）。

- 3.3.0 — Point-to-point sending: a session picker next to「发给助手」in the decision-reply box (defaults to the current conversation; lists non-blank sessions from `sessions.list` with running state). Picking another session retains it on demand (`sessions.retain`), awaits readiness, sends via that session's scoped `conversation.send` and releases the reference, so any session with the pipeline-board skill can continue the card. / 3.3.0：点对点发送——拍板回复框「发给助手」旁新增会话下拉（默认当前会话，列出 `sessions.list` 的非空白会话并标运行中）。挑了别的会话就按需 `sessions.retain` 它，等就绪后经该会话作用域的 `conversation.send` 发过去，发完释放引用；装了流水线技能的任意会话都能接棒推卡。
- 3.2.0 — 「Send to assistant」next to「Copy」in the decision-reply box: the reply goes straight into the current conversation (sessions scope → `conversation.send`); and a plain-language「Recent changes」log: every successful `ops` write is translated into a readable line and kept in `data.logs` (last 200), shown folded in the brief view. / 3.2.0：拍板回复框在「复制」旁新增「发给助手」，直接把回复发进当前会话（sessions 作用域 → `conversation.send`）；新增「最近改动」日志——每次成功的 ops 写板翻译成一句人话记进 `data.logs`（留最近 200 条），简报视图折叠展示。
- 3.1.1 — Fix: two state writes in the same millisecond collided on the backup filename and overwrote each other's backup; backup names now get a numeric suffix when needed (caught by CI on the first run). / 3.1.1：修同一毫秒内连续写状态时备份文件名撞车互相覆盖（备份名冲突时追加序号；首轮 CI 抓到的）。
- 3.1.0 — Faster, safer panel sync, progress on decisions, and the first host regression suite. The host now pushes changes over SSE (`/api/pipeline-panel/events`) with a 3 s polling fallback and flushes pending edits when the input loses focus; a failed save shows in the header with one-click retry instead of failing silently; 409 conflicts merge per-card instead of replacing the whole board; every write first backs up the previous state, keeping the last 10 under `~/.dsh/storages/pipeline-panel-backups/`; `ask` ops accept `progress`, displayed with each pending question; questions stay in「等你拍板」after being answered (marked 已答, unanswered first) so picking an option or typing both count as a completed answer without the input vanishing mid-typing; the answer placeholder shows an example; generated requirement texts are kept and accumulate instead of replacing earlier ones; the brief view's acceptance pill counts ticked items correctly; shipped-card shelf gets a「复制用法」button; `test/state-routes.test.mjs` (25 checks) runs in GitHub Actions CI on Node 20 and 22. / 3.1.0：宿主改用 SSE 推送看板变化（3 秒轮询兜底，输入框失焦即补发）；保存失败在标题栏可见并可一键重试；冲突按单卡三方合并不再整板覆盖；每次写前备份最近 10 份；`ask` 支持 `progress` 并显示在待拍板问题旁；已答问题留在「等你拍板」并标已答（没答的在前），点选项或手写都算答完，输入时不会消失；回答框提示带示例；生成的需求文字保留历次结果不覆盖；简报验收计数修正；成品库加「复制用法」；宿主回归测试接进 GitHub Actions。
- 3.0.1 — Fix: answers clicked in the panel were silently lost. The host registered its GET and POST handlers on the same exact route path; the webserver deduplicates routes by (kind, path), threw `duplicate exact route` and the plugin swallowed it, so POST landed in the read handler and returned `ok: true` without saving. The two are now one route that dispatches on `req.method` (GET/HEAD read; POST/PUT write with baseRev conflict → 409; 405 otherwise). / 3.0.1：修面板里点选项/写回静默丢失。宿主端把 GET 和 POST 挂在同一个 exact 路由路径上注册了两次，webserver 按 (kind, path) 去重、抛 duplicate exact route，被插件吞掉；POST 落到读路由上返回 ok:true 却没保存。现在合并为一条路由按 req.method 分派。
- 3.0.0 — Tool-pipeline first: the brief view collects every pending decision into one「等你拍板」block (options + assistant's lean, answer in place, generate a decision reply). New `ask` / `answer` host ops; `askUser` is now an alias without defaults, deadlines or auto-adopt. / 3.0.0：主打工具流水线，简报页新增「等你拍板」集中问答与拍板回复生成；新增 `ask`/`answer` op，`askUser` 变为兼容别名（无默认值、期限与自动采纳）；看板不再自动按默认作答。
- 2.0.9 — `engines.dsh` 放宽为 `>=0.3.0-rc.1 <0.5.0-0`，支持 DSH 0.4.0-rc.1（用到的宿主 API 在 0.4 中未变）。/ 2.0.9 widens `engines.dsh` to `>=0.3.0-rc.1 <0.5.0-0` so the panel loads on DSH 0.4.0-rc.1.

## License

[MIT](LICENSE)


## 反馈 / Feedback

如果这个看板帮你管住了工作台，欢迎顺手点个 ⭐。遇到问题或想提功能，开 [Issue](https://github.com/jiuchen2026/dsh-pipeline-panel/issues) 或 [Discussion](https://github.com/jiuchen2026/dsh-pipeline-panel/discussions) 都行。
