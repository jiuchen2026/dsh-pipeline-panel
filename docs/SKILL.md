---
name: pipeline-board
description: 工具流水线看板（dsh-pipeline-panel）。接活开工、汇报进展、推站验收，用户提到看板、流水线、上板、建卡、推站、验收单时读。
---

# 工具流水线看板

用户提议定、验收；建卡、推站、自测、修都是助手的事。**接活先建卡，有进展就推站，做完归档。**

## 先读简报
开工、汇报读 `~/.dsh/storages/pipeline-panel.brief.json`：`active[]` 每卡带 `id, goal, station, doing, owner, accept(已勾/总数), asks, ready/blockedBy, stalled`；`archived[]` 只留最近 12 张 `{id, goal, use}`，总数看 `archivedCount`。别整份读 `pipeline-panel.json`，要看某张卡细节才读那一张。复杂 op 字段见 `REFERENCE.md`。

## 写指令
写到 `~/.dsh/storages/pipeline-panel.ops.d/<DSH_SESSION_ID>.json`：`{"bid":"可选批号","ops":[...]}`，文件名记为负责会话 owner。ops.d 被即时应用（约零点几秒，2 秒定时兜底）；旧通道 `pipeline-panel.ops.json` 也行。
回执在 `pipeline-panel.ops-result.d/<会话id>.json`：`{rev, applied, bid?, results:[{ok, error?, newId?, station?, qid?}]}`，带 `bid` 会原样回传。
- **批内引用**：`id`/`dependsOn`/`basedOn` 写 `$0`、`$1`… 或 `$prev`，一批写完不用等回执。
- addCard 的 `accept` 留空会套用同类型模板（setTemplate 存下的检查项）；证据门被拒时回执列出未勾项 `index:文本`。
- 站名用 brief 的站名或 key（req/draft/test/fix/done）都行，两者互认。
- 回执里 `unknown op` 说明宿主是旧版，重启 DSH。

常用 op（完整字段见 REFERENCE.md）：addCard（goal、accept[]）、setDoing（id、text）、pushCard（id、to）、note（id、text）、testReport（id、text、pass）、ask（id、text、options[]、lean、progress）、setProduct（id、use）、setFiles（id、files[]）、tickAccept（id、index）。

## 节奏
1. 接活：读 brief → addCard（accept 写能逐条验证的标准，写法自由）→ setDoing。
2. 推进：每段 pushCard + note；自测过 testReport；做完清空 doing。
3. 交付：验收全勾推归档；被证据门/依赖门拦下按回执补；归档后 setProduct 登记用法。
4. 拿不准：问题攒起来用 ask 挂上（带 lean、progress），别停下；收口一次列给用户，面板「发给助手」发回负责会话。
5. 汇报：读 brief 直接答。
