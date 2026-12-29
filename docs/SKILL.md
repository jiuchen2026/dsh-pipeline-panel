---
name: pipeline-board
description: 工具流水线看板（dsh-pipeline-panel 插件）。凡是接活开工、建任务单、汇报进展、推进交付，或用户提到看板、流水线、上板、建卡、推站、验收单，都用本技能读写看板状态。
---

# 工具流水线看板：AI 上岗即上板

看板主打**工具流水线**：用户只管提需求 → 看进展 → 答拍板 → 最后验收；建卡、推站、自测、修都是助手的事。**接到活先建卡，有进展就推站留痕，做完推到归档。**

## 先读简报（省 token）

- `~/.dsh/storages/pipeline-panel.brief.json` — 每次状态变化宿主自动重写的紧凑版：`rev, savedAt, stations, active[], archived[]`。`active` 每张卡只有 `id, goal(≤40字), station, doing, owner, accept("已勾/总数"), asks`（只列未答的 `{qid,text,options}`）；`archived` 每张卡一行 `{id, goal, use}`。**开工、汇报先读它**，不要整份读 `pipeline-panel.json`。
- 需要某张卡的细节（验收清单、notes、tests、spec）才读 `pipeline-panel.json` 里那一张（node 过滤输出，见 REFERENCE.md）；用户问「最近改了什么」读 `data.logs` 末尾几条。
- 完整的 op 字段表和例子在技能目录的 `REFERENCE.md`（插件 `docs/REFERENCE.md` 同内容），写复杂 op 前再翻。

## 写指令

- 优先写每会话独立文件 `~/.dsh/storages/pipeline-panel.ops.d/<DSH_SESSION_ID>.json`，格式 `{ "rev": <刚读到的 brief.rev>, "ops": [...] }`；文件名自动记成卡的负责会话 `owner`。旧通道 `pipeline-panel.ops.json` 也行。宿主约 2 秒应用并删文件。
- 回执在 `pipeline-panel.ops-result.d/<你的会话id>.json`（旧通道是 `pipeline-panel.ops-result.json`），写完等 ≥5 秒再看；等的时候可以先干别的。回执报 `unknown op` 说明宿主还是旧版 index.js，让用户重启一次 DSH。
- 站点名用 brief 里的站名或 key（默认 `需求 → 雏形 → 自测 → 修改 → 归档` / `req/draft/test/fix/done`）。

常用 op：

```json
{"ops":[
  {"op":"addCard","goal":"一句话说清要什么","accept":["可勾的完成标准1","完成标准2"]},
  {"op":"setDoing","id":"<id>","text":"正在做什么"},
  {"op":"pushCard","id":"<id>","to":"雏形"},
  {"op":"note","id":"<id>","text":"做了什么、结论在哪"},
  {"op":"testReport","id":"<id>","text":"跑了什么、结果如何","pass":true},
  {"op":"ask","id":"<id>","text":"要决定什么","options":["A","B"],"lean":"倾向 A：理由","progress":"推进到哪了"},
  {"op":"answer","id":"<id>","qid":"<qid>","answer":"…"},
  {"op":"setProduct","id":"<归档卡id>","use":"怎么用、代码在哪"},
  {"op":"setFiles","id":"<id>","files":["lib\\index.js","README.md"]}
]}
```

其余：`tickAccept`、`setAccept`、`updateCard`、`setDeps`、`setUnverified`、`spawnCard`、`reopen`、`delCard`、`setTemplate`、`askUser`(旧名)。

## 工作节奏

1. **接活**：读 brief → addCard（goal 一句话，accept 写能逐条验证的完成标准——写法自由，示例不是格式要求：工具类可写「输入 X 应得到 Y」，文档/改动/体验类就写改完能查到什么）→ 读回执拿新卡 id → setDoing 挂上当前在做的一句。
2. **推进**：每完成一段就 pushCard 到对应站 + note 记一句；自测过就 testReport；活变了更新 setDoing，做完清空。
3. **交付**：验收全勾后 pushCard 推到归档；被证据门拦下就补勾，被依赖门拦下先等前置卡，别硬绕。归档后 setProduct 登记用法、setFiles 登记这单动过的文件（交付档案里能查）。开工前扫一眼 brief.archived 有没有可复用的成品；brief 里 `ready:1` 的卡现在就能动，带 `blockedBy` 的先等前置归档。
4. **拿不准：先推进别的，问题攒起来一起问。** 不猜默认、不停下——不依赖这个决定的活先干；用 ask 把 text、options(2–4 个)、lean（倾向+一句理由）、progress（推进到哪了）挂到卡上；收口时在对话里一次性列给用户。用户答了（面板点选会写进 `asks[i].answer`，点「发给助手」默认发回负责会话），接着干。ops 挂出的 ask 会弹桌面小窗提醒。
5. **汇报**：用户问进展时读 brief 直接答，别猜。
