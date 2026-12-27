# Pipeline Board · 流水线看板

[![](https://img.shields.io/badge/powered_by-dsh-4D6BFE?style=flat-square&logo=deepseek&logoColor=white)](https://github.com/deepseek-ai/deepseek-harness)
[![npm](https://img.shields.io/npm/v/dsh-pipeline-panel?style=flat-square&color=4D6BFE)](https://www.npmjs.com/package/dsh-pipeline-panel)

A [DeepSeek Harness (DSH)](https://github.com/deepseek-ai/deepseek-harness) sidebar plugin that turns "AI builds things for me" into a kanban board: every task is a card that travels station by station, and each card carries an acceptance checklist that doubles as its progress bar.

一个 DSH 侧边栏插件：把「AI 帮我做东西」的过程装进一块看板。每件事是一张卡片，从左往右一站一站推，推到哪站就是走到哪步；每张卡自带验收清单，勾一条、进度条涨一格。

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

Everything lives in your browser's `localStorage` under `pipeline-panel-data`; nothing leaves the machine. Export writes a local JSON file. A read-only summary of the board is additionally written to `~/.dsh/storages/pipeline-panel.json` on the same machine so the assistant can read it; it contains card goals, stations, and checklist state — no conversation content. / 全部数据存在浏览器 `localStorage`（键 `pipeline-panel-data`），不离开本机；导出写本地 JSON；快照文件是本机只读摘要（卡片目标、站点、清单状态），不含对话内容。

## AI usage / 给 AI 的说明

If you are an AI assistant whose user mentions this board (「流水线看板 / Pipeline Board」) / 如果你是 AI 助手，用户提到了这块看板：

- The board's state is snapshotted to `~/.dsh/storages/pipeline-panel.json` after every change. Each item carries `goal`, `type`, `station` (a key from the station config), `acceptance` (list), `acceptanceDone` (indices already ticked), plus `done` (shipped) and `demo` (sample data) flags. / 每次改动后状态快照写入上述文件；每张卡含 `goal`、`type`、`station`（站点 key）、`acceptance`（验收项列表）、`acceptanceDone`（已勾下标）与 `done`（已归档）、`demo`（示例）标记。
- Read that file with your file tools to answer "what's in flight?" or "what has shipped?"; `byStation` gives per-station counts. / 用文件工具读它来回答「在做什么」「做完了什么」；`byStation` 是各站计数。
- The user drives the board in the panel UI (new cards, dragging, ticking); ask them to move or edit cards there — the snapshot updates the moment they do. / 卡片的增删改拖由用户在面板里操作，快照随之更新。
- A card stuck before the last station usually means unticked acceptance items — list the unticked ones from `acceptance` / `acceptanceDone` to help. / 卡卡在最后一站之前，多半是验收项没勾完——对照两个字段列出未勾项帮它。

### AI write-back / AI 写板（file tools）

You can also drive the board directly — no user action needed. Write a JSON file to `~/.dsh/storages/pipeline-panel.ops.json` with your file tools; the host scans it every ~2s, applies the ops (optimistic-lock on `rev`), deletes the file, and writes per-op results to `pipeline-panel.ops-result.json` (check `applied` and each `ok`). The panel picks up the new state within ~5s. / 你也可以直接写板：用文件工具把 JSON 指令写到上述 ops 文件，宿主约 2 秒扫描应用（按 `rev` 乐观锁防并发）、随后删文件，并把逐条结果写进 `ops-result.json`（看 `applied` 与每条 `ok`）；面板约 5 秒内自动同步。

```json
{"ops":[
  {"op":"addCard","goal":"…","type":"…","path":"…","input":"…","output":"…","accept":["…","…"]},
  {"op":"note","id":"<card id>","text":"…"},
  {"op":"pushCard","id":"<card id>"},
  {"op":"tickAccept","id":"<card id>","index":0},
  {"op":"updateCard","id":"<card id>","goal":"…"},
  {"op":"delCard","id":"<card id>"}
]}
```

Ops: `addCard` (returns `newId`; requires `goal`, station defaults to the first), `pushCard` (advance one station; the last station enforces the acceptance gate — unticked items reject the push), `tickAccept`, `setAccept`, `updateCard` (edits `goal`/`type`/`path`/`input`/`output`/`edge`), `note` (appends `{at, text}`), `delCard`. Batch several ops in one file; they apply in order and a bad op fails alone (`results[].ok`). / 各 op 语义如上：`pushCard` 推进一站，最后一站有证据门——验收没勾完会被拒；多条 op 一次批量下，按序应用，单条失败不影响其余。

## Publishing notes / 发布说明

This plugin is listed on the community index [awesome-dsh-plugin](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin) and installable from npm as [`dsh-pipeline-panel`](https://www.npmjs.com/package/dsh-pipeline-panel). / 本插件已收录于社区索引 awesome-dsh-plugin，npm 包名 `dsh-pipeline-panel`。

## License

[MIT](LICENSE)
