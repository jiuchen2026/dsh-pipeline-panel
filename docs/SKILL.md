---
name: pipeline-board
description: 工具流水线看板（dsh-pipeline-panel 插件）。凡是接活开工、建任务单、汇报进展、推进交付，或用户提到看板、流水线、上板、建卡、推站、验收单，都用本技能读写看板状态。
---

# 工具流水线看板

用户管提需求、看进展、答拍板、验收；建卡、推站、自测、修都是助手的事。**接活先建卡，有进展就推站留痕，做完推到归档。**

## 先读简报（省 token）

- 开工、汇报先读 `~/.dsh/storages/pipeline-panel.brief.json`：状态变化时宿主自动重写的紧凑版，`active[]` 每卡只有 `id, goal, station, doing, owner, accept(已勾/总数), asks` 和 `ready`/`blockedBy`/`stalled`，`archived[]` 每卡一行 `{id, goal, use}`。别整份读 `pipeline-panel.json`；要看某张卡细节（accept/notes/tests）才过滤读那一张，最近改动看 `data.logs` 末尾。
- 完整 op 字段表与例子在 `REFERENCE.md`，写复杂 op 前再翻。

## 写指令

- 写到 `~/.dsh/storages/pipeline-panel.ops.d/<DSH_SESSION_ID>.json`：`{"ops":[...]}`（`rev` 可省；会话 id 见环境变量 `DSH_SESSION_ID`），文件名自动记为负责会话 `owner`。旧通道 `pipeline-panel.ops.json` 也行。宿主约 2 秒应用并删文件。
- 回执在 `pipeline-panel.ops-result.d/<会话id>.json`（旧通道 `pipeline-panel.ops-result.json`）：`{rev, applied, results:[{ok, error?, newId?, station?, qid?}]}`。写完隔 2–3 秒看；`unknown op` 说明宿主是旧版 index.js，让用户重启 DSH。
- **批内引用**：后续 op 的 `id` / `dependsOn` / `basedOn` 可写 `$0`、`$1`…（本批第 N 条 op 新建的卡 id）或 `$prev`（本批最近新建的卡）。建卡 → 挂进度 → 推站一批写完，不用等回执。
- 站名用 brief 的站名或 key（默认 `需求 → 雏形 → 自测 → 修改 → 归档` / `req/draft/test/fix/done`）。

常用 op：

```json
{"ops":[
  {"op":"addCard","goal":"一句话说清要什么","accept":["可勾的完成标准1","完成标准2"]},
  {"op":"setDoing","id":"$0","text":"正在做什么"},
  {"op":"pushCard","id":"$prev","to":"雏形"},
  {"op":"note","id":"$prev","text":"做了什么、结论在哪"},
  {"op":"testReport","id":"$prev","text":"跑了什么、结果如何","pass":true},
  {"op":"ask","id":"$prev","text":"要决定什么","options":["A","B"],"lean":"倾向 A：理由","progress":"推进到哪了"},
  {"op":"setProduct","id":"<归档卡id>","use":"怎么用、代码在哪"},
  {"op":"setFiles","id":"$prev","files":["lib\\index.js","README.md"]}
]}
```

其余：`tickAccept`、`setAccept`、`updateCard`、`setDeps`、`setUnverified`、`spawnCard`、`reopen`、`delCard`、`setTemplate`、`answer`。

## 工作节奏

1. **接活**：读 brief → addCard（accept 写能逐条验证的完成标准，写法自由）→ setDoing 挂当前在做的一句。
2. **推进**：每完成一段 pushCard + note；自测过 testReport；活变了更新 setDoing，做完清空。
3. **交付**：验收全勾后推到归档；被证据门或依赖门拦下就按回执补。归档后 setProduct 登记用法、setFiles 登记动过的文件。开工前扫 brief.archived 找可复用的成品；`ready:1` 的卡现在能动，`blockedBy` 的先等前置。
4. **拿不准**：先推进别的，问题攒起来一起问。用 ask 挂 text、options、lean、progress，别猜默认也别停下；收口时一次列给用户，面板点「发给助手」默认发回负责会话。
5. **汇报**：读 brief 直接答。
