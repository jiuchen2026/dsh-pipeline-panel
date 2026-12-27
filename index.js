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
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';

export const inject = ['webServer'];

const OPS_MAX = 64 * 1024;
const DEFAULT_STATIONS = ['需求', '雏形', '自测', '修改', '归档'];
const NOTE_MAX = 500;
const EDITABLE = ['goal', 'type', 'path', 'input', 'output', 'edge'];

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

function readState() {
  try {
    const raw = JSON.parse(readFileSync(statePath(), 'utf8'));
    // 兼容旧快照（纯 data）：视为 rev 0
    if (typeof raw.rev !== 'number') return { rev: 0, savedAt: raw.savedAt || null, stations: null, data: raw };
    return { rev: raw.rev, savedAt: raw.savedAt || null, stations: Array.isArray(raw.stations) ? raw.stations : null, data: raw.data };
  } catch (e) {
    return null; // 没有文件或读不了：空状态，等第一次写入
  }
}

function writeState(state) {
  const dir = storageDir();
  mkdirSync(dir, { recursive: true });
  const tmp = join(dir, 'pipeline-panel.json.tmp');
  writeFileSync(tmp, JSON.stringify(state, null, 2), 'utf8');
  renameSync(tmp, statePath());
  return statePath();
}

function nextStation(stations, cur) {
  const list = Array.isArray(stations) && stations.length ? stations : DEFAULT_STATIONS;
  const i = list.indexOf(cur);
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
    const stations = state.stations || DEFAULT_STATIONS;
    const it = {
      id: 'a' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      goal: String(op.goal).trim().slice(0, 200),
      type: op.type ? String(op.type).slice(0, 40) : '工具',
      path: op.path ? String(op.path).slice(0, 200) : '',
      station: stations[0],
      date: new Date().toISOString().slice(0, 10),
      since: new Date().toISOString(),
      input: op.input ? String(op.input).slice(0, 500) : '',
      output: op.output ? String(op.output).slice(0, 500) : '',
      edge: op.edge ? String(op.edge).slice(0, 500) : '',
      accept: Array.isArray(op.accept) ? op.accept.map(a => String(a).slice(0, 200)) : [],
      questions: [], checks: {}, done: false, ai: true,
    };
    items.push(it);
    return { ok: true, id: it.id, station: it.station };
  }

  const it = find();
  if (!it) return { ok: false, error: 'card not found: ' + op.id };

  if (kind === 'pushCard') {
    const to = op.to || nextStation(state.stations, it.station);
    if (!to) return { ok: false, error: 'already at last station' };
    const stations = state.stations || DEFAULT_STATIONS;
    if (!stations.includes(to)) return { ok: false, error: 'unknown station: ' + to };
    const isFinal = stations.indexOf(to) === stations.length - 1;
    if (isFinal) {
      const acc = it.accept || [];
      const allTicked = acc.length === 0 || acc.every((_, i) => it.acceptDone && it.acceptDone[i]);
      if (!allTicked) return { ok: false, error: 'evidence gate: unticked acceptance items' };
    }
    it.station = to;
    if (isFinal) it.done = true;
    it.since = new Date().toISOString();
    return { ok: true, station: it.station };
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
      if (op[k] !== undefined) { it[k] = String(op[k]).slice(0, 500); touched++; }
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

  return { ok: false, error: 'unknown op: ' + kind };
}

/** 扫描并应用 AI 指令文件；有则写回 state 并留结果文件。 */
function applyOpsFile(log) {
  if (!existsSync(opsPath())) return;
  let ops;
  try {
    ops = JSON.parse(readFileSync(opsPath(), 'utf8'));
    if (Array.isArray(ops)) ops = { ops };
  } catch (err) {
    writeFileSync(opsResultPath(), JSON.stringify({ at: new Date().toISOString(), applied: 0, errors: ['ops file unreadable: ' + err.message] }, null, 2));
    try { rmSync(opsPath()); } catch (e) {}
    log('ops file unreadable: ' + err.message);
    return;
  }
  const state = readState() || { rev: 0, savedAt: null, stations: null, data: { items: [], logs: [] } };
  const results = [];
  let applied = 0;
  for (const op of (ops.ops || []).slice(0, 100)) {
    const r = applyOp(state, op);
    if (r.ok) applied++;
    results.push({ op: op.op, id: op.id || undefined, ok: r.ok, error: r.error, newId: r.id, station: r.station });
  }
  state.rev += 1;
  state.savedAt = new Date().toISOString();
  writeState(state);
  writeFileSync(opsResultPath(), JSON.stringify({ at: state.savedAt, rev: state.rev, applied, results }, null, 2));
  try { rmSync(opsPath()); } catch (e) {}
  log('applied ' + applied + ' op(s), rev=' + state.rev);
}

export function apply(ctx) {
  const webServer = ctx.webServer;
  if (!webServer || typeof webServer.register !== 'function') {
    if (ctx.logger) ctx.logger.warn('[pipeline-panel] webServer unavailable; board routes not registered');
    return;
  }
  const log = m => { if (ctx.logger) ctx.logger.info('[pipeline-panel] ' + m); };
  const json = (res, code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(obj)); };

  async function readBody(req, res, limit) {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = Buffer.concat(chunks).toString('utf8');
    if (body.length > limit) throw new Error('body too large');
    return JSON.parse(body);
  }

  // 面板读全量状态
  const getState = { kind: 'exact', path: '/api/pipeline-panel/state', handler: async (req, res) => {
    try {
      const s = readState();
      if (!s) return json(res, 200, { ok: true, empty: true });
      json(res, 200, { ok: true, rev: s.rev, savedAt: s.savedAt, stations: s.stations, data: s.data });
    } catch (err) { json(res, 500, { ok: false, error: err.message }); }
  } };

  // 面板写全量状态（带 baseRev 乐观冲突检测）
  const putState = { kind: 'exact', path: '/api/pipeline-panel/state', handler: async (req, res) => {
    try {
      if (req.method !== 'POST' && req.method !== 'PUT') return json(res, 405, { ok: false, error: 'method not allowed' });
      const body = await readBody(req, res, 4 * 1024 * 1024);
      const cur = readState();
      const curRev = cur ? cur.rev : 0;
      if (typeof body.baseRev === 'number' && body.baseRev !== curRev) {
        return json(res, 409, { ok: false, conflict: true, rev: curRev, savedAt: cur && cur.savedAt, stations: cur && cur.stations, data: cur && cur.data });
      }
      if (!body.data || typeof body.data !== 'object' || !Array.isArray(body.data.items)) throw new Error('data.items must be an array');
      const next = {
        rev: curRev + 1,
        savedAt: new Date().toISOString(),
        stations: Array.isArray(body.stations) ? body.stations : (cur && cur.stations) || null,
        data: body.data,
      };
      writeState(next);
      json(res, 200, { ok: true, rev: next.rev, path: statePath() });
    } catch (err) {
      const code = err instanceof SyntaxError || err.message === 'body too large' ? 400 : 500;
      json(res, code, { ok: false, error: err.message });
    }
  } };

  const routes = [getState, putState];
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

  // AI 指令文件扫描：2s 一轮，dispose 时停
  const timer = setInterval(() => {
    try { applyOpsFile(log); } catch (e) { log('ops scan failed: ' + (e && e.message)); }
  }, 2000);
  if (typeof timer.unref === 'function') timer.unref();
  ctx.on('dispose', () => clearInterval(timer));

  log('board state at ' + statePath() + ' | AI ops via ' + opsPath());
}
