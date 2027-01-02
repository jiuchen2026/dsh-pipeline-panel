# 流水线看板 · 操作参考（ops 字段大全）

先读简报 `~/.dsh/storages/pipeline-panel.brief.json`（每次状态变化宿主自动重写，紧凑版）。只有需要看单张卡全文（spec、accept 清单、notes、tests、已答问题、logs）时才读 `pipeline-panel.json` 里那张卡——别整份读。

## 文件一览（都在 `~/.dsh/storages/`）

| 文件 | 用途 |
|---|---|
| `pipeline-panel.brief.json` | **给 agent 读的紧凑简报**：`rev, savedAt, stations, active[], archived[], archivedCount`（无 `generatedAt`）。`active` 里每张卡：`id, goal(≤40), station, doing?, owner?, stalled?, ready?, blockedBy?, accept?("已勾/总数"), asks?`（只列未答的 `{qid, text(≤80), options?, lean?(≤80), progress?(≤80)}`）；`stalled` = 超过 30 分钟没推进的已停分钟数（`lastMovedAt` 算起，旧卡回退 `since`/`date`；面板改卡或 ops 成功落卡都会刷新）；`archived` 每张卡只一行：`{id, goal, use?}`（`use` = product.use 截 80 字），只留最近 12 张，总数看 `archivedCount`。不含 logs、notes、tests、spec 长文。 |
| `pipeline-panel.json` | 看板权威状态：`{ rev, savedAt, stations, templates, data: { items[], logs[], templates? } }`；卡片模板存 `data.templates`（旧顶层 `templates` 读时并入兜底，面板与 ops 共用一份）。卡片字段：`id, goal, type, path, input, output, edge, station, accept[], acceptDone{}, asks[], notes[], tests[], questions[], checks{}, stamps{}, since, date, doing, dependsOn[], recurrence, unverified[], basedOn, waives?, product{use,at}, owner, done, ai`。`data.logs` 最近改动（最多 200 条 `{at, op, text}`，问「最近改了什么」时取末尾几条答）。 |
| `pipeline-panel.ops.d/<会话id>.json` | **优先**：每会话独立指令文件，`{ "bid": "可选批号", "ops": [...] }`（`rev` 可省，宿主不校验）；文件名自动记为卡的负责会话 `owner`，也可在 op 里写 `session: "<会话id>"` 覆盖。宿主有目录监视（fs.watch，约 0.15 秒防抖），文件一出现就应用，应用后删文件；另有 2 秒定时兜底。**批内引用**：后续 op 的 `id` / `dependsOn` / `basedOn` 可写 `$0`、`$1`…（本批第 N 条 op 新建的卡 id，按 ops 序号 0 起）或 `$prev`（本批最近一张新建的卡）——建卡、挂进度、推站、登记文件能一批写完，不用等回执。 |
| `pipeline-panel.ops.json` | 旧版单文件通道（同样 `{ "ops": [...] }`），没有会话 id 时用。 |
| `pipeline-panel.ops-result.d/<同名文件>` | ops.d 的回执（紧凑 JSON 单行）：`{ at, rev, applied, bid?, results: [{ ok, error?, id?, newId?, qid?, station? ... }] }`；旧通道回执在 `pipeline-panel.ops-result.json`。应用是即时的，回执基本写完就能读到（读不到隔一两秒再读，2 秒兜底扫描）；`unknown op` 表示宿主还是旧版 index.js，让用户重启一次 DSH。 |

站点名 key（`req/draft/test/fix/done`）与中文名（`需求/雏形/自测/修改/归档`）互认，`to` 写哪种都行，回执/状态里按宿主配置的写法落。

## op 一览

| op | 字段 | 说明 |
|---|---|---|
| addCard | `goal`(必填), `type`, `path`, `input`, `output`, `edge`, `accept[]`, `basedOn`, `doing`, `dependsOn[]`, `recurrence`(daily/weekly/monthly), `unverified[]` | 建卡落到第一站；`accept` 验收清单（字符串数组，2–4 条可勾；写法自由，能逐条验证即可，宿主不校验句式）；**留空或省略时套用同类型模板**（`setTemplate` 存下的检查项）；`basedOn` 填某张成品卡的 id；`dependsOn` 引用不存在的卡会被拒（`unknown card`）；回执 `newId` |
| pushCard | `id`, `to`(省略=下一站) | 推站；推到最后一站有证据门（验收没全勾会被拒，回执 `evidence gate: unticked acceptance items (0:项文本 | 2:项文本)`，列出未勾项的序号和文字）；依赖门（`dependsOn` 里未归档的卡）拦住时报 `blocked by: ...`；推到中间站会把 `done` 复位为 false |
| tickAccept | `id`, `index`, `done`(省略=true) | 勾/取消第 index 条验收（0 起） |
| setAccept | `id`, `accept[]` | 重写验收清单（旧勾选作废） |
| updateCard | `id` + `goal/type/path/input/output/edge` 任选 | 改卡内容（`goal` 不能清空） |
| setDoing | `id`, `text`(≤120) | 卡上挂一句「正在干什么」；传空串清除 |
| setDeps | `id`, `dependsOn[]`(卡 id 数组) | 前置依赖：前置卡归档前 pushCard 会被拦 |
| setUnverified | `id`, `unverified[]`(字符串数组) | 未验证假设清单（拿不准的事写在卡上） |
| ask | `id`, `text`, `options[]`(≤6 个选项，可省), `lean`(倾向，可省), `progress`(当前推进进度一句话，可省), `qid`(可省) | 待拍板问题：**不猜默认、不停下**——选项、倾向、进度挂到卡上让用户一次答；回执带 `qid`。宿主会弹桌面小窗提醒（Windows） |
| answer | `id`, `qid` 或 `text`, `answer` | 把用户的拍板写回某条问题（宿主侧回填用） |
| askUser | `id`, `text`, `def` | 旧名兼容，等价于无选项的 `ask` |
| setTemplate | `type`(必填), `checks[]`（或 `items[]`） | 把验证过的检查项沉淀成该类型模板，写进 `data.templates`（面板与 ops 共用；不需要 id；之后 addCard 的 `accept` 留空自动套用） |
| note | `id`, `text`(≤500) | 便签：进展、决定 |
| setProduct | `id`, `use`(≤300 字) | 归档卡登记成品用法（怎么用、代码在哪、注意什么） |
| testReport | `id`, `text`(≤300 字), `pass`(省略=true) | 往质检记录追加一条：跑了什么、结果如何；挂了写 `pass:false` |
| setFiles | `id`, `files[]`（`{path≤200, note≤120}` 或纯字符串路径，≤20 条） | 登记这单动过的文件清单（归档前后都可写，重复路径自动去重，空项裁掉）；归档卡的交付档案面板会展示 |
| spawnCard | `id`, `goal`(可省), `accept[]`(可省) | 从归档卡派生新单：复制 input/output/path/edge，落回第一站 |
| reopen | `id` | 返工：归档卡打回第一站，验收勾选清空 |
| delCard | `id` | 删卡（只删自己建的，用户手建的不动） |

## 例子

```json
{
  "ops": [
    { "op": "addCard", "goal": "每天把周报模板填好", "type": "工具", "accept": ["能读模板", "缺字段会提醒", "输出文件名带日期"] },
    { "op": "setDoing", "id": "$0", "text": "在写读取模板的部分" },
    { "op": "pushCard", "id": "$prev", "to": "雏形" },
    { "op": "note", "id": "$prev", "text": "解析完模板，放在 scripts/weekly.py" },
    { "op": "testReport", "id": "$prev", "text": "用十月模板跑通，输出带日期", "pass": true },
    { "op": "ask", "id": "$prev", "text": "输出放桌面还是工作区？", "options": ["桌面", "工作区"], "lean": "倾向工作区：好归档", "progress": "需求已理清，正在写雏形" }
  ]
}
```

上面的 `$0` 指第 0 条 op（addCard）新建的卡 id，`$prev` 指本批最近一张新建的卡；引用只在同批内有效，跨批请用真实卡 id（从回执的 `newId` 或 brief 里拿）。

## 读单张卡特写

```bash
node -e "const j=JSON.parse(require('fs').readFileSync(require('os').homedir()+'/.dsh/storages/pipeline-panel.json','utf8'));const c=j.data.items.find(x=>x.id==='<id>');console.log(JSON.stringify({goal:c.goal,station:c.station,accept:c.accept,acceptDone:c.acceptDone,notes:c.notes,tests:c.tests,asks:c.asks,path:c.path,product:c.product}))"
```

## 简报的 ready/blockedBy 标注

brief 的 active 每张卡带依赖标注：`dependsOn` 里还有没归档的前置 → `blockedBy: "卡id(目标)…"`；全部前置已归档或没填依赖 → `ready: 1`。**开工先挑 ready 的卡**，别在 blockedBy 的卡上空转。

## 写 ops 的几条规矩

- 一批做完一件事，别把不相干的塞一批；同一件事尽量一批写完，批内引用省掉等回执的往返。`rev` 可省，宿主按 ops 顺序应用，不做冲突校验（面板 POST 才有 `baseRev` 乐观锁）。
- 回执 `applied` 数对不上时逐条看 `results[i].ok/error`；被证据门或依赖门拦下就按提示补，别绕。
- 多会话并发用 `ops.d/<你的会话id>.json`（DSH 的会话 id 在环境变量 `DSH_SESSION_ID`）。
- 回执是紧凑单行，逐条看 `results[i].ok/error` 即可；要认准是哪批的回执，ops 里带 `bid`，回执会原样回传。
