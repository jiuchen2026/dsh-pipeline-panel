/**
 * Host half of the pipeline board bundle.
 *
 * Canonical board state lives here: ~/.dsh/storages/pipeline-panel.json
 *   { rev, savedAt, stations, data }
 * The browser panel reads it (GET /api/pipeline-panel/state), writes it
 * (POST /api/pipeline-panel/state with a baseRev for optimistic conflict
 * detection), and AI agents apply changes by dropping an ops file:
 *   ~/.dsh/storages/pipeline-panel.ops.json  { ops: [...] }
 * which this half applies to the state (rev++), reports in
 * pipeline-panel.ops-result.json, then deletes. Agents need nothing but
 * file tools — no auth, no HTTP.
 */
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, watch, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const NOTIFY_PS = fileURLToPath(new URL('./notify.ps1', import.meta.url));

export const inject = ['webServer'];

const OPS_MAX = 64 * 1024;
const DEFAULT_STATIONS = ['需求', '雏形', '自测', '修改', '归档'];
const NOTE_MAX = 500;
const EDITABLE = ['goal', 'type', 'path', 'input', 'output', 'edge'];
// 停滞阈值：在途卡超过这么久没有任何动作（推进/回改/记进展/拍板）就在面板和简报里标出来
const STALL_MIN = 30;
// 简报里归档卡最多列最近这么多张，其余只报 archivedCount（成品库越大简报也不膨胀）
const ARCHIVED_MAX = 12;
// 站名别名：面板把 stations 写成 key（req/draft/…），老卡与 ops 常用中文名；比较前都折算成 key
const ST_ALIAS = { '需求': 'req', '需求站': 'req', '雏形': 'draft', '雏形站': 'draft', '自测': 'test', '自测站': 'test', '修改': 'fix', '修改站': 'fix', '归档': 'done', '归档站': 'done' };
function canonStation(s) {
  const v = String(s == null ? '' : s).trim();
  return ST_ALIAS[v] || v;
}
function stationList(state) {
  return Array.isArray(state.stations) && state.stations.length ? state.stations : DEFAULT_STATIONS;
}
function stationEq(a, b) { return canonStation(a) === canonStation(b); }
function findStation(state, name) {
  const c = canonStation(name);
  return stationList(state).find(x => canonStation(x) === c) || null;
}
// 模板两处存法（旧顶层 state.templates 与面板的 data.templates）合成一份，data 里的优先
function templatesOf(state) {
  const out = {};
  if (state && state.templates && typeof state.templates === 'object') Object.assign(out, state.templates);
  if (state && state.data && state.data.templates && typeof state.data.templates === 'object') Object.assign(out, state.data.templates);
  return out;
}

function storageDir() {
  return join(homedir(), '.dsh', 'storages');
}
function statePath() {
  return join(storageDir(), 'pipeline-panel.json');
}
function opsPath() {
  return join(storageDir(), 'pipeline-panel.ops.json');
}
function opsResultPath() {
  return join(storageDir(), 'pipeline-panel.ops-result.json');
}
function opsDir() {
  return join(storageDir(), 'pipeline-panel.ops.d');
}
function opsResultDir() {
  return join(storageDir(), 'pipeline-panel.ops-result.d');
}
function jobResultPath(name) {
  return join(opsResultDir(), name);
}
function briefPath() {
  return join(storageDir(), 'pipeline-panel.brief.json');
}

const BACKUP_KEEP = 10;
function backupDir() {
  return join(storageDir(), 'pipeline-panel-backups');
}
/** 写前把上一版快照复制进备份目录，只留最近 BACKUP_KEEP 份（滚动备份）。 */
function backupState() {
  try {
    const src = statePath();
    if (!existsSync(src)) return;
    const dir = backupDir();
    mkdirSync(dir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    // 同一毫秒内连写多次时文件名会撞车，加序号避免互相覆盖（CI 在 Linux 上抓到的）
    let dest = join(dir, 'pipeline-panel-' + stamp + '.json');
    for (let n = 2; existsSync(dest); n++) dest = join(dir, 'pipeline-panel-' + stamp + '-' + n + '.json');
    copyFileSync(src, dest);
    const files = readdirSync(dir).filter(f => f.indexOf('pipeline-panel-') === 0 && f.slice(-5) === '.json').sort();
    while (files.length > BACKUP_KEEP) {
      const f = files.shift();
      try { rmSync(join(dir, f)); } catch (e) {}
    }
  } catch (e) {}
}
// SSE 订阅者：状态写入后推 rev，面板立刻拉新数据（轮询作兜底）
const sseClients = new Set();
function notifyState(rev) {
  for (const res of sseClients) {
    try { res.write('data: ' + JSON.stringify({ rev }) + '\n\n'); } catch (e) {}
  }
}

function readState() {
  try {
    const raw = JSON.parse(readFileSync(statePath(), 'utf8'));
    // 兼容旧快照（纯 data）：视为 rev 0
    if (typeof raw.rev !== 'number') return { rev: 0, savedAt: raw.savedAt || null, stations: null, templates: null, data: raw };
    return { rev: raw.rev, savedAt: raw.savedAt || null, stations: Array.isArray(raw.stations) ? raw.stations : null, templates: raw.templates && typeof raw.templates === 'object' ? raw.templates : null, data: raw.data };
  } catch (e) {
    return null; // 没有文件或读不了：空状态，等第一次写入
  }
}

function writeState(state) {
  const dir = storageDir();
  mkdirSync(dir, { recursive: true });
  backupState();
  const tmp = join(dir, 'pipeline-panel.json.tmp');
  writeFileSync(tmp, JSON.stringify(state, null, 2), 'utf8');
  renameSync(tmp, statePath());
  writeBrief(state);
  if (state && typeof state.rev === 'number') notifyState(state.rev);
  return statePath();
}

/** 给 agent 读的紧凑简报：未归档卡只留定位与进度，归档卡压成一行，不带 logs 与长文（省 token）。 */
function buildBrief(state) {
  const stations = Array.isArray(state.stations) && state.stations.length ? state.stations : DEFAULT_STATIONS;
  const last = stations[stations.length - 1];
  const items = Array.isArray(state.data && state.data.items) ? state.data.items : [];
  const active = [];
  const archived = [];
  for (const it of items) {
    if (!it || typeof it !== 'object') continue;
    const isArch = it.done === true || stationEq(it.station, last);
    if (isArch) {
      const p = { id: it.id || '', goal: clipText(it.goal, 40) };
      if (it.product && it.product.use) p.use = clipText(it.product.use, 80);
      archived.push(p);
      continue;
    }
    const c = { id: it.id || '', goal: clipText(it.goal, 40), station: it.station || '' };
    if (it.doing) c.doing = clipText(it.doing, 60);
    if (it.owner) c.owner = it.owner;
    // 停滞标注：lastMovedAt（旧卡回退 since/date）超过阈值就带上已停分钟数
    const movedRaw = it.lastMovedAt || it.since || it.date || '';
    const movedMs = movedRaw ? Date.parse(String(movedRaw).length === 10 ? String(movedRaw) + 'T00:00:00' : movedRaw) : 0;
    if (movedMs > 0) {
      const idleMin = Math.floor((Date.now() - movedMs) / 60000);
      if (idleMin >= STALL_MIN) c.stalled = idleMin;
    }
    // 依赖标注：前置没归档的卡标 blockedBy，无阻塞的标 ready——AI 读简报一眼知道哪些卡现在能动
    const waitingNow = (Array.isArray(it.dependsOn) ? it.dependsOn : [])
      .map(did => items.find(x => x.id === did))
      .filter(d => d && !d.done);
    if (waitingNow.length) c.blockedBy = clipText(waitingNow.map(d => d.id + '(' + d.goal + ')').join(', '), 100);
    else c.ready = 1;
    const acc = Array.isArray(it.accept) ? it.accept : [];
    if (acc.length) c.accept = acc.reduce((n, _, i) => n + (it.acceptDone && it.acceptDone[i] ? 1 : 0), 0) + '/' + acc.length;
    const asks = (Array.isArray(it.asks) ? it.asks : []).filter(a => a && !a.answer).map(a => {
      const q = { qid: a.qid || '', text: clipText(a.text, 80) };
      if (Array.isArray(a.options) && a.options.length) q.options = a.options.map(o => clipText(o, 30));
      if (a.lean) q.lean = clipText(a.lean, 80);
      if (a.progress) q.progress = clipText(a.progress, 80);
      return q;
    });
    if (asks.length) c.asks = asks;
    active.push(c);
  }
  const archivedCount = archived.length;
  return { rev: state.rev, savedAt: state.savedAt || null, stations, active, archived: archived.slice(-ARCHIVED_MAX), archivedCount };
}
function writeBrief(state) {
  try {
    const dir = storageDir();
    mkdirSync(dir, { recursive: true });
    const tmp = join(dir, 'pipeline-panel.brief.json.tmp');
    writeFileSync(tmp, JSON.stringify(buildBrief(state)), 'utf8');
    renameSync(tmp, briefPath());
  } catch (e) {}
}

function nextStation(stations, cur) {
  const list = Array.isArray(stations) && stations.length ? stations : DEFAULT_STATIONS;
  const c = canonStation(cur);
  const i = list.findIndex(x => canonStation(x) === c);
  return i >= 0 && i < list.length - 1 ? list[i + 1] : null;
}

/** 单条 op 应用；返回 { ok } 或 { ok: false, error }。 */
function applyOp(state, op) {
  if (!op || typeof op !== 'object') return { ok: false, error: 'op must be an object' };
  const kind = op.op;
  const data = state.data || (state.data = { items: [], logs: [] });
  if (!Array.isArray(data.items)) data.items = [];
  const items = data.items;
  const find = () => items.find(x => x.id === op.id);

  if (kind === 'addCard') {
    if (!op.goal || !String(op.goal).trim()) return { ok: false, error: 'addCard needs goal' };
    const stations = stationList(state);
    const nid = 'a' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const cardType = op.type ? String(op.type).slice(0, 40) : '工具';
    // accept 留空时套用同类型模板（setTemplate 沉淀的检查项），同类型任务少写一遍
    const allTpl = templatesOf(state);
    const tpl = Array.isArray(allTpl[cardType]) ? allTpl[cardType].slice(0, 20) : [];
    const acceptList = Array.isArray(op.accept) && op.accept.length ? op.accept.map(a => String(a).slice(0, 200)) : tpl.slice();
    const depList = Array.isArray(op.dependsOn) ? op.dependsOn.map(x => String(x).trim().slice(0, 40)).filter(x => x && x !== nid) : [];
    for (const did of depList) if (!items.find(x => x.id === did)) return { ok: false, error: 'unknown card: ' + did };
    const it = {
      id: nid,
      goal: String(op.goal).trim().slice(0, 200),
      type: cardType,
      path: op.path ? String(op.path).slice(0, 200) : '',
      station: stations[0],
      date: new Date().toISOString().slice(0, 10),
      since: new Date().toISOString(),
      lastMovedAt: new Date().toISOString(),
      input: op.input ? String(op.input).slice(0, 500) : '',
      output: op.output ? String(op.output).slice(0, 500) : '',
      edge: op.edge ? String(op.edge).slice(0, 500) : '',
      accept: acceptList,
      basedOn: op.basedOn ? String(op.basedOn).slice(0, 40) : '',
      doing: op.doing ? String(op.doing).trim().slice(0, 120) : '',
      dependsOn: [...new Set(depList)].slice(0, 10),
      recurrence: ['daily', 'weekly', 'monthly'].includes(op.recurrence) ? op.recurrence : '',
      unverified: Array.isArray(op.unverified) ? op.unverified.map(x => String(x).slice(0, 200)).slice(0, 10) : [],
      stamps: {},
      asks: [],
      questions: [], checks: {}, done: false, ai: true, owner: '',
    };
    it.stamps[it.station] = new Date().toISOString();
    items.push(it);
    return { ok: true, id: it.id, station: it.station };
  }

  // 模板沉淀：把提炼出的检查项写进某类型的自检清单（与内置 CONFIG 合并生效）
  if (kind === 'setTemplate') {
    const tp = String(op.type || '').trim().slice(0, 40);
    const arr = Array.isArray(op.checks) ? op.checks : op.items;
    if (!tp || !Array.isArray(arr)) return { ok: false, error: 'setTemplate needs type and checks/items' };
    if (!data.templates || typeof data.templates !== 'object') data.templates = {};
    data.templates[tp] = arr.map(x => String(x).trim().slice(0, 200)).filter(Boolean).slice(0, 20);
    if (state.templates && typeof state.templates === 'object') delete state.templates[tp];
    return { ok: true };
  }
  const it = find();
  if (!it) return { ok: false, error: 'card not found: ' + op.id };

  if (kind === 'pushCard') {
    const stations = stationList(state);
    let to = null;
    if (op.to) {
      to = findStation(state, op.to);
      if (!to) return { ok: false, error: 'unknown station: ' + op.to };
    } else {
      to = nextStation(stations, it.station);
      if (!to) return { ok: false, error: 'already at last station' };
    }
    // 依赖门：前置卡没归档就不放行，回执里说清在等谁
    const deps = Array.isArray(it.dependsOn) ? it.dependsOn : [];
    const waiting = deps
      .map(did => items.find(x => x.id === did))
      .filter(d => d && !d.done);
    if (waiting.length) return { ok: false, error: 'blocked by: ' + waiting.map(d => d.id + '(' + d.goal + ')').join(', ') };
    const isFinal = stations.indexOf(to) === stations.length - 1;
    let waived = false;
    if (isFinal) {
      const acc = it.accept || [];
      const allTicked = acc.length === 0 || acc.every((_, i) => it.acceptDone && it.acceptDone[i]);
      if (!allTicked) {
        // 例外放行：人填过理由的卡放行一次，放行即清（再拦再放）
        if (it.waive && it.waive.reason) { waived = true; delete it.waive; }
        else {
          const missing = acc.map((t, i) => (it.acceptDone && it.acceptDone[i]) ? null : i + ':' + clipText(t, 26)).filter(Boolean);
          return { ok: false, error: 'evidence gate: unticked acceptance items (' + missing.join(' | ') + ')' };
        }
      }
    }
    it.station = to;
    it.done = !!isFinal;
    it.stamps = it.stamps || {};
    it.stamps[to] = new Date().toISOString();
    it.since = new Date().toISOString();
    const res = { ok: true, station: it.station };
    if (waived) res.waived = true;
    // 例行单：归档即克隆下一张回第一站（清单与周期保留，其余从头来）
    if (isFinal && it.recurrence) {
      const nid2 = 'a' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      items.push({
        id: nid2,
        goal: it.goal, type: it.type, path: it.path,
        station: stations[0],
        date: new Date().toISOString().slice(0, 10),
        since: new Date().toISOString(),
        lastMovedAt: new Date().toISOString(),
        input: it.input || '', output: it.output || '', edge: it.edge || '',
        accept: (it.accept || []).slice(),
        recurrence: it.recurrence,
        stamps: {},
        asks: [],
        questions: [], checks: {}, done: false, ai: false,
        notes: [{ at: new Date().toISOString(), text: '例行单（' + it.recurrence + '），由「' + it.goal + '」归档自动开出' }],
      });
      it.recurrence = ''; // 旧卡不再继续生成
      res.spawned = nid2;
    }
    return res;
  }

  if (kind === 'tickAccept') {
    const idx = Number(op.index);
    if (!Array.isArray(it.accept) || !(idx >= 0 && idx < it.accept.length)) return { ok: false, error: 'acceptance index out of range' };
    if (!it.acceptDone) it.acceptDone = {};
    it.acceptDone[idx] = op.done === false ? false : true;
    return { ok: true };
  }

  if (kind === 'setAccept') {
    if (!Array.isArray(op.accept)) return { ok: false, error: 'setAccept needs accept array' };
    it.accept = op.accept.map(a => String(a).slice(0, 200));
    it.acceptDone = {}; // 清单内容变了，勾选作废重来
    return { ok: true };
  }

  if (kind === 'updateCard') {
    let touched = 0;
    for (const k of EDITABLE) {
      if (op[k] === undefined) continue;
      if (k === 'goal' && !String(op[k]).trim()) return { ok: false, error: 'goal cannot be empty' };
      it[k] = String(op[k]).slice(0, 500); touched++;
    }
    return touched ? { ok: true } : { ok: false, error: 'no editable fields in op' };
  }

  if (kind === 'note') {
    const text = String(op.text || '').trim().slice(0, NOTE_MAX);
    if (!text) return { ok: false, error: 'note needs text' };
    if (!Array.isArray(it.notes)) it.notes = [];
    it.notes.push({ at: new Date().toISOString(), text });
    return { ok: true };
  }

  if (kind === 'delCard') {
    state.data.items = items.filter(x => x.id !== it.id);
    return { ok: true };
  }

  // 登记成品：归档卡补一句用法说明，成品库视图靠它讲故事
  if (kind === 'setProduct') {
    const sts = stationList(state);
    if (!stationEq(it.station, sts[sts.length - 1]))
      return { ok: false, error: 'setProduct only on archived cards' };
    it.product = { use: String(op.use || '').trim().slice(0, 300), at: new Date().toISOString() };
    return { ok: true };
  }

  // 改动文件清单：这一单动了哪些文件，随卡留档（归档前后都可登记）
  if (kind === 'setFiles') {
    const arr = Array.isArray(op.files) ? op.files : [];
    const rows = arr.map(x => ({
      path: String((x && typeof x === 'object') ? x.path : x || '').trim().slice(0, 200),
      note: String((x && x.note) || '').trim().slice(0, 120),
    })).filter(r => r.path).slice(0, 20);
    if (!rows.length) return { ok: false, error: 'setFiles needs files array with path' };
    it.files = rows;
    return { ok: true, count: rows.length };
  }

  // 派生新单：复制归档卡的输入/产物/边界长一张新卡回需求站
  if (kind === 'spawnCard') {
    const stations = stationList(state);
    const it2 = {
      id: 'a' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      goal: op.goal ? String(op.goal).trim().slice(0, 200) : it.goal,
      type: it.type || '工具',
      path: it.path || '',
      station: stations[0],
      date: new Date().toISOString().slice(0, 10),
      since: new Date().toISOString(),
      lastMovedAt: new Date().toISOString(),
      input: it.input || '',
      output: it.output || '',
      edge: it.edge || '',
      accept: Array.isArray(op.accept) ? op.accept.map(a => String(a).slice(0, 200)) : [],
      basedOn: it.id,
      owner: it.owner || '',
      recurrence: it.recurrence || '',
      stamps: {},
      asks: [],
      questions: [], checks: {}, done: false, ai: true,
      notes: [{ at: new Date().toISOString(), text: '派生自「' + it.goal + '」' }],
    };
    items.push(it2);
    return { ok: true, id: it2.id, station: it2.station };
  }

  // 质检记录：往卡的测试日志里追加一条（自测跑过什么、结果如何）
  if (kind === 'testReport') {
    const text = String(op.text || '').trim();
    if (!text) return { ok: false, error: 'testReport needs text' };
    it.tests = it.tests || [];
    it.tests.push({ at: new Date().toISOString(), pass: op.pass !== false, text: text.slice(0, 300) });
    return { ok: true };
  }

  // 当前动作：AI 每步顺手更新的一句话，卡面常显「正在做什么」
  if (kind === 'setDoing') {
    const text = String(op.text || '').trim().slice(0, 120);
    if (text) it.doing = text; else delete it.doing;
    return { ok: true };
  }

  // 依赖：dependsOn 里的卡归档前，这张卡推不了站
  if (kind === 'setDeps') {
    if (!Array.isArray(op.dependsOn)) return { ok: false, error: 'setDeps needs dependsOn array' };
    const ids = op.dependsOn.map(x => String(x).trim().slice(0, 40)).filter(x => x && x !== it.id);
    for (const did of ids) if (!items.find(x => x.id === did)) return { ok: false, error: 'unknown card: ' + did };
    it.dependsOn = [...new Set(ids)].slice(0, 10);
    return { ok: true };
  }

  // 未验证清单：AI 交单时自陈哪些没验过，人的注意力往这里花
  if (kind === 'setUnverified') {
    const arr = Array.isArray(op.unverified) ? op.unverified : op.items;
    if (!Array.isArray(arr)) return { ok: false, error: 'setUnverified needs unverified/items array' };
    it.unverified = arr.map(x => String(x).trim().slice(0, 200)).filter(Boolean).slice(0, 10);
    return { ok: true };
  }

  // 问人（旧名兼容）：不再带默认值和期限，等价于 ask
  if (kind === 'askUser') {
    const text = String(op.text || '').trim().slice(0, 300);
    if (!text) return { ok: false, error: 'askUser needs text' };
    const qid = op.qid ? String(op.qid).slice(0, 40) : 'q' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    it.asks = it.asks || [];
    it.asks.push({ qid, at: new Date().toISOString(), text, options: [], lean: String(op.def || op.lean || '').trim().slice(0, 200), progress: String(op.progress || '').trim().slice(0, 300), answer: '' });
    return { ok: true, qid };
  }

  // 待拍板：不猜默认值——把选项和我的倾向挂出来，等人回答后继续
  if (kind === 'ask') {
    const text = String(op.text || '').trim().slice(0, 300);
    if (!text) return { ok: false, error: 'ask needs text' };
    const options = Array.isArray(op.options) ? op.options.map(x => String(x).trim().slice(0, 80)).filter(Boolean).slice(0, 6) : [];
    const qid = op.qid ? String(op.qid).slice(0, 40) : 'q' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    it.asks = it.asks || [];
    it.asks.push({ qid, at: new Date().toISOString(), text, options, lean: String(op.lean || '').trim().slice(0, 200), progress: String(op.progress || '').trim().slice(0, 300), answer: '' });
    return { ok: true, qid };
  }

  // 回答：把人的拍板写回问题（面板点选或 ops 文件均可）
  if (kind === 'answer') {
    const qid = op.qid ? String(op.qid) : '';
    if (!Array.isArray(it.asks)) it.asks = [];
    const a = qid ? it.asks.find(x => x.qid === qid) : it.asks.find(x => !x.answer && x.text === String(op.text || '').trim());
    if (!a) return { ok: false, error: 'ask not found: ' + (qid || op.text || '') };
    a.answer = String(op.answer == null ? '' : op.answer).trim().slice(0, 500);
    a.answeredAt = a.answer ? new Date().toISOString() : '';
    return { ok: true, qid: a.qid || '' };
  }

  // 返工：归档卡打回第一站重走，验收勾选清空
  if (kind === 'reopen') {
    const stations = stationList(state);
    const first = stations[0];
    const last = stations[stations.length - 1];
    if (!stationEq(it.station, last)) return { ok: false, error: 'reopen only on archived cards' };
    const now = new Date().toISOString();
    it.station = first;
    it.done = false;
    it.since = now;
    it.lastMovedAt = now;
    it.stamps = it.stamps || {};
    it.stamps[first] = now;
    it.acceptDone = {};
    delete it.waive;
    delete it.doing;
    it.notes = Array.isArray(it.notes) ? it.notes : [];
    it.notes.push({ at: now, text: '用户返工，打回' + first });
    return { ok: true, station: first };
  }


  return { ok: false, error: 'unknown op: ' + kind };
}

function clipText(v, n) {
  const s = String(v == null ? '' : v).replace(/\s+/g, ' ').trim();
  return s.length > n ? s.slice(0, n) + '…' : s;
}
/** 把一条成功应用的操作翻译成给人看的一句话（最近改动日志用）。 */
function describeOp(op, r, preGoal) {
  const g = preGoal ? '「' + clipText(preGoal, 24) + '」' : '';
  const kind = op && op.op;
  if (kind === 'addCard') return '新建 ' + (op.goal ? '「' + clipText(op.goal, 24) + '」' : '');
  if (kind === 'pushCard') return '推进' + g + ' → ' + (r.station || '?') + (r.waived ? '（例外放行）' : '') + (r.spawned ? '（已开下一期）' : '');
  if (kind === 'tickAccept') return '勾选验收' + g;
  if (kind === 'setAccept') return '更新验收清单' + g;
  if (kind === 'updateCard') return '更新规格' + g;
  if (kind === 'note') return '记一笔' + g + '：' + clipText(op.text, 30);
  if (kind === 'delCard') return '删除' + g;
  if (kind === 'setProduct') return '登记成品用法' + g;
  if (kind === 'spawnCard') return '派生 ' + (op.goal ? '「' + clipText(op.goal, 24) + '」' : g);
  if (kind === 'testReport') return (op.pass === false ? '测试没过' : '测试通过') + g + '：' + clipText(op.text, 30);
  if (kind === 'setDoing') return '进度' + g + '：' + clipText(op.text, 30);
  if (kind === 'setDeps') return '更新依赖' + g;
  if (kind === 'setUnverified') return '更新未验证清单' + g;
  if (kind === 'ask' || kind === 'askUser') return '发来拍板' + g + '：' + clipText(op.text, 30);
  if (kind === 'answer') return '收到拍板' + g + '：' + clipText(op.answer, 30);
  if (kind === 'reopen') return '返工' + g + ' → ' + (r.station || '?');
  if (kind === 'setTemplate') return '沉淀检查模板「' + clipText(op.type, 20) + '」';
  return '';
}

/** 收集待处理指令源：旧版单文件 + 每会话独立文件目录（先改名认领，避免两个写者撞同一个文件）。 */
function claimOpsJobs() {
  const jobs = [];
  try {
    if (existsSync(opsPath())) {
      const proc = opsPath() + '.proc';
      try { renameSync(opsPath(), proc); jobs.push({ file: proc, name: 'pipeline-panel.ops.json' }); } catch (e) {}
    }
  } catch (e) {}
  try {
    if (existsSync(opsDir())) {
      for (const f of readdirSync(opsDir())) {
        if (f.slice(-5) !== '.json') continue;
        const src = join(opsDir(), f);
        const proc = join(opsDir(), '~' + f + '.proc');
        try { renameSync(src, proc); jobs.push({ file: proc, name: f }); } catch (e) {}
      }
    }
  } catch (e) {}
  return jobs;
}

/** 桌面通知：AI 发来拍板问题（ops ask）时弹一个小窗；PowerShell + WPF，win32 only */
function notifyDesktop(title, body) {
  try {
    if (process.platform !== 'win32') return;
    if (!existsSync(NOTIFY_PS)) return;
    const payload = Buffer.from(JSON.stringify({ t: title, b: body }), 'utf8').toString('base64');
    const child = spawn('powershell.exe', ['-NoProfile', '-STA', '-NonInteractive', '-WindowStyle', 'Hidden', '-ExecutionPolicy', 'Bypass', '-File', NOTIFY_PS], {
      detached: true, stdio: 'ignore', windowsHide: true,
      env: Object.assign({}, process.env, { PP_NOTIFY: payload }),
    });
    child.on('error', () => {});
    if (typeof child.unref === 'function') child.unref();
  } catch (e) {}
}

/** 批内引用：$prev = 本批最近一张新建的卡 id；$N = 本批第 N 条 op 新建/返回的卡 id（按 ops 序号 0 起）。 */
function resolveRefValue(v, created, lastNew) {
  if (typeof v !== 'string') return v;
  if (v === '$prev') return lastNew || v;
  const m = /^\$(\d+)$/.exec(v);
  if (m) { const id = created[Number(m[1])]; return id || v; }
  return v;
}
/** 只替换 id / dependsOn / basedOn 三处，其余字段原样。 */
function resolveOpRefs(op, created, lastNew) {
  if (!op || typeof op !== 'object') return op;
  const out = Object.assign({}, op);
  out.id = resolveRefValue(out.id, created, lastNew);
  out.basedOn = resolveRefValue(out.basedOn, created, lastNew);
  if (Array.isArray(out.dependsOn)) out.dependsOn = out.dependsOn.map(x => resolveRefValue(x, created, lastNew));
  return out;
}

let damagedNoticed = false;
/** 状态文件在，但读不出来（截断/损坏）——不能拿空板接着写把整块看板冲掉。 */
function stateDamaged() {
  try {
    if (!existsSync(statePath())) return false;
    JSON.parse(readFileSync(statePath(), 'utf8'));
    return false;
  } catch (e) { return true; }
}
function jobOriginalPath(job) {
  return job.name === 'pipeline-panel.ops.json' ? opsPath() : join(opsDir(), job.name);
}
/** 扫描并应用 AI 指令：兼容旧的单文件 ops.json，也支持 ops.d/<会话>.json 每会话独立文件。 */
function applyOpsFile(log) {
  if (stateDamaged()) {
    if (!damagedNoticed) { damagedNoticed = true; log('state file unreadable — ops skipped to avoid wiping the board'); }
    return;
  }
  damagedNoticed = false;
  const jobs = claimOpsJobs();
  if (!jobs.length) return;
  let state = readState() || { rev: 0, savedAt: null, stations: null, data: { items: [], logs: [] } };
  for (const job of jobs) {
    let ops;
    let bid = '';
    try {
      ops = JSON.parse(readFileSync(job.file, 'utf8'));
      if (Array.isArray(ops)) ops = { ops };
      bid = ops && typeof ops.bid === 'string' ? ops.bid.slice(0, 64) : '';
    } catch (err) {
      // 文件可能还在写：刚改过名的就放回等下一轮，别急着判它坏
      let age = Infinity;
      try { age = Date.now() - statSync(job.file).mtimeMs; } catch (e) {}
      if (age < 1500) { try { renameSync(job.file, jobOriginalPath(job)); } catch (e) {} continue; }
      mkdirSync(opsResultDir(), { recursive: true });
      const bad = JSON.stringify({ at: new Date().toISOString(), applied: 0, errors: ['ops file unreadable: ' + err.message] }, null, 2);
      writeFileSync(opsResultPath(), bad);
      try { writeFileSync(jobResultPath(job.name), bad); } catch (e) {}
      try { rmSync(job.file); } catch (e) {}
      log('ops file unreadable (' + job.name + '): ' + err.message);
      continue;
    }
    const results = [];
    const changes = [];
    const asks = [];
    let applied = 0;
    const fileSession = job.name === 'pipeline-panel.ops.json' ? '' : job.name.replace(/\.json$/i, '');
    const created = [];
    let lastNew = '';
    const opList = (ops.ops || []).slice(0, 100);
    for (let opIdx = 0; opIdx < opList.length; opIdx++) {
      const op = resolveOpRefs(opList[opIdx], created, lastNew);
      const pre = op && op.id && state.data && Array.isArray(state.data.items) ? state.data.items.find(x => x.id === op.id) : null;
      const preGoal = pre ? pre.goal : '';
      const r = applyOp(state, op);
      if (r && r.ok && r.id) { created[opIdx] = r.id; lastNew = r.id; }
      if (r.ok) {
        applied++;
        // 记账负责会话：优先 op.session/op.owner，其次 ops.d 文件名（约定用会话 id 命名）
        // 同时刷新 lastMovedAt：任何成功落卡的 op 都算动过，停滞计时清零
        const session = String((op && (op.session || op.owner)) || fileSession || '').trim().slice(0, 80);
        const tid = r.id || (op && op.id);
        const card = tid && state.data && Array.isArray(state.data.items) ? state.data.items.find(x => x.id === tid) : null;
        if (card) {
          card.lastMovedAt = new Date().toISOString();
          if (session) card.owner = session;
        }
        const d = describeOp(op, r, preGoal);
        if (d) changes.push({ at: new Date().toISOString(), op: op.op, text: d });
        if (op && (op.op === 'ask' || op.op === 'askUser')) {
          const askCard = (op.id && state.data && Array.isArray(state.data.items)) ? state.data.items.find(x => x.id === op.id) : null;
          asks.push({ goal: askCard ? askCard.goal : '', text: String(op.text || '').slice(0, 120) });
        }
      }
      results.push({ op: op && op.op, id: op && op.id || undefined, ok: r.ok, error: r.error, newId: r.id, station: r.station, qid: r.qid });
    }
    state.rev += 1;
    state.savedAt = new Date().toISOString();
    if (changes.length) {
      const data = state.data || (state.data = { items: [], logs: [] });
      if (!Array.isArray(data.logs)) data.logs = [];
      data.logs.push(...changes);
      if (data.logs.length > 200) data.logs = data.logs.slice(-200);
    }
    try { writeState(state); } catch (err) {
      // 写盘失败：把认领的 job 放回原名，下一轮再试，别让这批指令卡死在 .proc 里
      try { renameSync(job.file, jobOriginalPath(job)); } catch (e) {}
      log('state write failed (' + job.name + '): ' + (err && err.message ? err.message : err));
      continue;
    }
    const result = { at: state.savedAt, rev: state.rev, applied, results };
    if (bid) result.bid = bid;
    writeFileSync(opsResultPath(), JSON.stringify(result));
    try { mkdirSync(opsResultDir(), { recursive: true }); writeFileSync(jobResultPath(job.name), JSON.stringify(result)); } catch (e) {}
    try { rmSync(job.file); } catch (e) {}
    log('applied ' + applied + ' op(s) from ' + job.name + ', rev=' + state.rev);
    if (asks.length) {
      const body = asks.slice(0, 3).map(a => (a.goal ? '「' + clipText(a.goal, 24) + '」' : '') + clipText(a.text, 80)).join('\n');
      notifyDesktop('流水线看板 · 等你拍板', body);
    }
  }
}

export function apply(ctx) {
  const webServer = ctx.webServer;
  if (!webServer || typeof webServer.register !== 'function') {
    if (ctx.logger) ctx.logger.warn('[pipeline-panel] webServer unavailable; board routes not registered');
    return;
  }
  const log = m => { if (ctx.logger) ctx.logger.info('[pipeline-panel] ' + m); };
  const json = (res, code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(obj)); };
  try { const s0 = readState(); if (s0) writeBrief(s0); } catch (e) {}

  async function readBody(req, res, limit) {
    const chunks = [];
    let total = 0;
    for await (const chunk of req) {
      total += chunk.length;
      if (total > limit) throw new Error('body too large');
      chunks.push(chunk);
    }
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  }

  // 面板状态路由：GET 读，POST/PUT 写——同一个 (exact, path) 只能注册一次，
  // webserver 按 path 去重、按 req.method 分派（route handler 自己看 method）。
  // 以前 getState / putState 同路径注册两次，第二个被 duplicate 挡掉，POST 落到读 handler 上
  // 返回 ok:true 却不保存——点选项静默丢失就是这个原因。
  const stateRoute = { kind: 'exact', path: '/api/pipeline-panel/state', handler: async (req, res) => {
    if (req.method === 'GET' || req.method === 'HEAD') {
      try {
        const s = readState();
        if (!s) return json(res, 200, { ok: true, empty: true });
        const tplAll = templatesOf(s);
        const outData = Object.assign({}, s.data || {});
        if (Object.keys(tplAll).length) outData.templates = tplAll;
        json(res, 200, { ok: true, rev: s.rev, savedAt: s.savedAt, stations: s.stations, data: outData });
      } catch (err) { json(res, 500, { ok: false, error: err.message }); }
      return;
    }
    if (req.method !== 'POST' && req.method !== 'PUT') return json(res, 405, { ok: false, error: 'method not allowed' });
    try {
      const body = await readBody(req, res, 4 * 1024 * 1024);
      const cur = readState();
      const curRev = cur ? cur.rev : 0;
      if (typeof body.baseRev === 'number' && body.baseRev !== curRev) {
        return json(res, 409, { ok: false, conflict: true, rev: curRev, savedAt: cur && cur.savedAt, stations: cur && cur.stations, data: cur && cur.data });
      }
      if (!body.data || typeof body.data !== 'object' || !Array.isArray(body.data.items)) throw new Error('data.items must be an array');
      const savedAt = new Date().toISOString();
      const next = {
        rev: curRev + 1,
        savedAt,
        stations: Array.isArray(body.stations) ? body.stations : (cur && cur.stations) || null,
        templates: body.templates && typeof body.templates === 'object' ? body.templates : (body.data && body.data.templates && typeof body.data.templates === 'object' ? null : (cur && cur.templates) || null),
        data: body.data,
      };
      // 面板直接改卡也算「动过」：忽略 lastMovedAt 比前后快照，有变化的卡刷新时间戳
      try {
        const prev = new Map(((cur && cur.data && Array.isArray(cur.data.items)) ? cur.data.items : []).map(i => [i.id, i]));
        const strip = o => { const c = Object.assign({}, o); delete c.lastMovedAt; return JSON.stringify(c); };
        for (const it of next.data.items) {
          if (!it || typeof it !== 'object') continue;
          const old = it.id ? prev.get(it.id) : null;
          if (!old) { if (!it.lastMovedAt) it.lastMovedAt = savedAt; continue; }
          if (strip(old) !== strip(it)) it.lastMovedAt = savedAt;
        }
      } catch (e) {}
      writeState(next);
      json(res, 200, { ok: true, rev: next.rev, path: statePath() });
    } catch (err) {
      const code = err instanceof SyntaxError || err.message === 'body too large' ? 400 : 500;
      json(res, code, { ok: false, error: err.message });
    }
  } };
  // SSE：面板连上就收 rev 变化（宿主推，轮询兜底）
  const eventsRoute = { kind: 'exact', path: '/api/pipeline-panel/events', handler: (req, res) => {
    if (req.method !== 'GET') return json(res, 405, { ok: false, error: 'method not allowed' });
    res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', 'Connection': 'keep-alive', 'X-Accel-Buffering': 'no' });
    try {
      res.write('retry: 5000\n\n');
      const s = readState();
      res.write('data: ' + JSON.stringify({ rev: s ? s.rev : 0 }) + '\n\n');
    } catch (e) {}
    sseClients.add(res);
    const ping = setInterval(() => { try { res.write(': ping\n\n'); } catch (e) {} }, 20000);
    if (typeof ping.unref === 'function') ping.unref();
    let done = false;
    const close = () => {
      if (done) return; done = true;
      clearInterval(ping); sseClients.delete(res);
      try { res.end(); } catch (e) {}
    };
    req.on('close', close); req.on('error', close); res.on('error', close);
  } };
  const routes = [stateRoute, eventsRoute];
  const disposers = [];
  for (const route of routes) {
    try {
      const dispose = webServer.register(route);
      if (dispose) disposers.push(dispose);
      log('route registered: ' + route.path);
    } catch (err) {
      // 半死的旧激活可能留了同名路由；同一代码重用是安全的
      if (!/duplicate .* route/i.test(err instanceof Error ? err.message : String(err))) throw err;
      log('route already registered, reusing handler: ' + route.path);
    }
  }
  for (const d of disposers) ctx.on('dispose', d);
  ctx.on('dispose', () => { for (const res of sseClients) { try { res.end(); } catch (e) {} } sseClients.clear(); });

  // AI 指令文件扫描：ops.d 目录与旧单文件用 fs.watch 即时触发（150ms 防抖），2s 定时兜底，dispose 时全停
  let lastBriefAt = 0;
  let pendingScan = null;
  const runScan = () => { try { applyOpsFile(log); } catch (e) { log('ops scan failed: ' + (e && e.message)); } };
  const scheduleScan = () => {
    if (pendingScan) return;
    pendingScan = setTimeout(() => { pendingScan = null; runScan(); }, 150);
    if (typeof pendingScan.unref === 'function') pendingScan.unref();
  };
  const watchers = [];
  try {
    mkdirSync(opsDir(), { recursive: true });
    const wd = watch(opsDir(), (ev, fn) => { if (fn && !/^~/.test(fn) && /\.json$/i.test(fn)) scheduleScan(); });
    wd.on('error', () => {});
    if (typeof wd.unref === 'function') wd.unref();
    watchers.push(wd);
  } catch (e) {}
  try {
    const ws = watch(storageDir(), (ev, fn) => { if (fn === 'pipeline-panel.ops.json') scheduleScan(); });
    ws.on('error', () => {});
    if (typeof ws.unref === 'function') ws.unref();
    watchers.push(ws);
  } catch (e) {}
  const timer = setInterval(() => {
    runScan();
    // brief 里的停滞分钟数不依赖状态写入也会变：每 30s 重算一次，保证读到的 stalled 是新的
    try { if (Date.now() - lastBriefAt > 30000) { const s = readState(); if (s) { writeBrief(s); lastBriefAt = Date.now(); } } } catch (e) {}
  }, 2000);
  if (typeof timer.unref === 'function') timer.unref();
  ctx.on('dispose', () => {
    clearInterval(timer);
    if (pendingScan) { clearTimeout(pendingScan); pendingScan = null; }
    for (const w of watchers) { try { w.close(); } catch (e) {} }
    watchers.length = 0;
  });

  log('board state at ' + statePath() + ' | AI ops via ' + opsPath());
}
