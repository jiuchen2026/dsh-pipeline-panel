# Pipeline Board · plugin details

A five-station build pipeline, from a one-line request to a shipped deliverable, all inside the DSH sidebar.

## What it solves

Build work scatters across chats and local files — which step is done, which gate is stuck, nobody knows without scrolling history. This panel pins every task to a station on the board; anyone who opens it can read the state at a glance.

## How to use

- Open the panel list in the DSH sidebar, click the pipeline icon.
- For the user: the brief view by default — file a request in one sentence, open a card to watch progress, copy feedback back in one click.
- For the assistant: switch to the workbench — new cards, drag cards station by station, tick checklists, collect questions for the user.

## Technical notes

- Host + client plugin: the host half owns the canonical board state; the panel renders and edits through it.
- Canonical state: `~/.dsh/storages/pipeline-panel.json` — `{ rev, savedAt, stations, data }`. The panel pushes full state (debounced 800 ms, with a `baseRev` optimistic lock); on a 409 conflict it three-way merges per card instead of replacing the board, and a failed save is shown in the header with retry. Every host write first backs up the previous state (last 10 kept in `pipeline-panel-backups/`).
- The host pushes every new rev over SSE (`/api/pipeline-panel/events`) and the panel also polls every 3 s as a fallback; edits made while an input is focused are flushed on focusout.
- Evidence gate: a card cannot enter the final station until every acceptance item is ticked — enforced on the drawer's push button, board drag-and-drop, and AI `pushCard` ops alike.
- Stations, checklists and card types are plain config at the top of `client.js` — no code changes needed to reshape the pipeline.
- `localStorage` keeps the last synced copy as a local cache; JSON export/import remains the manual backup path.

## For the AI assistant: operate the board with file tools

You do not need HTTP or auth. Write an ops file and the host applies it within ~2 s:

**Write `~/.dsh/storages/pipeline-panel.ops.json`** (UTF-8):

```json
{ "ops": [
  { "op": "addCard", "goal": "一键备份指定目录", "type": "工具", "path": "脚本与工具/bak.py",
    "input": "目录路径", "output": "备份文件", "accept": ["备份可恢复", "重复跑不重复建"] },
  { "op": "note", "id": "a1735…", "text": "验收清单我补了 2 条，见卡" },
  { "op": "tickAccept", "id": "a1735…", "index": 0 },
  { "op": "pushCard", "id": "a1735…" }
] }
```

**Read `~/.dsh/storages/pipeline-panel.ops-result.json`** to confirm: `{ at, rev, applied, results }` — one entry per op with `ok` / `error`. The ops file is deleted after it is applied.

Ops reference:

| op | fields | notes |
|---|---|---|
| `addCard` | `goal` (required), `type`, `path`, `input`, `output`, `edge`, `accept` | lands at the first station, tagged `AI` |
| `pushCard` | `id`, `to?` | default: next station; final station requires all acceptance ticked |
| `tickAccept` | `id`, `index`, `done?` | `done: false` unticks |
| `setAccept` | `id`, `accept` | replaces the list and resets ticks |
| `updateCard` | `id` + any of `goal/type/path/input/output/edge` | |
| `note` | `id`, `text` | ≤500 chars; shows in the card's drawer |
| `ask` | `id`, `text`, `options` (≤6), `lean`, `progress` | parks a pending decision; `progress` is a one-line "where it stands" shown beside the question |
| `delCard` | `id` | |

Board state (`~/.dsh/storages/pipeline-panel.json`) is readable at any time: `data.items` carries goals, stations, acceptance and tick state — no conversation content. Read it to answer "what's in flight?", write ops to keep it moving.

