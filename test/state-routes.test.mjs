// dsh-pipeline-panel 宿主侧回归测试：不依赖 DSH runtime。
// 模拟 webServer.register（按 path 去重、重复抛 duplicate）与 ctx.on/logger，覆盖：
//   - 状态路由 GET/POST/PUT/冲突/坏 JSON/方法白名单
//   - SSE 事件路由推送 rev 与断开清理
//   - 写前滚动备份（上限 BACKUP_KEEP=10）
//   - ops 文件通道：addCard / ask(progress)
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, existsSync, rmSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const home = mkdtempSync(join(tmpdir(), 'pp-test-'));
process.env.HOME = home;
process.env.USERPROFILE = home;
if (process.platform === 'win32') {
  process.env.HOMEDRIVE = home.slice(0, 2);
  process.env.HOMEPATH = home.slice(2);
}

const mod = await import(pathToFileURL(fileURLToPath(new URL('../index.js', import.meta.url))).href);
const sleep = ms => new Promise(r => setTimeout(r, ms));

let pass = 0, fail = 0;
const check = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('PASS ' + name); }
  else { fail++; console.log('FAIL ' + name + (extra ? ' :: ' + extra : '')); }
};

const routes = new Map();
const disposeHandlers = [];
const logs = [];
const ctx = {
  logger: { info: m => logs.push(String(m)), warn: m => logs.push('WARN ' + m) },
  webServer: {
    register(route) {
      if (routes.has(route.path)) throw new Error(`webserver: duplicate ${route.kind} route "${route.path}"`);
      routes.set(route.path, route);
      return () => routes.delete(route.path);
    },
  },
  on(event, fn) { if (event === 'dispose') disposeHandlers.push(fn); },
};

mod.apply(ctx);

function req(method, body) {
  return {
    method,
    url: '/api/pipeline-panel/state',
    headers: { host: '127.0.0.1', 'content-type': 'application/json' },
    async *[Symbol.asyncIterator]() { if (body !== undefined) yield Buffer.from(body, 'utf8'); },
  };
}
function resObj() {
  return {
    code: 0, headers: null, body: null,
    writeHead(c, h) { this.code = c; this.headers = h; },
    end(b) { this.body = b; },
  };
}
async function call(method, body) {
  const route = routes.get('/api/pipeline-panel/state');
  if (!route) throw new Error('route not registered');
  const res = resObj();
  await route.handler(req(method, body), res);
  let json = null;
  try { json = JSON.parse(res.body); } catch {}
  return { code: res.code, json, raw: res.body };
}
function sseConnect() {
  const route = routes.get('/api/pipeline-panel/events');
  const res = {
    code: 0, headers: null, writes: [], ended: false,
    writeHead(c, h) { this.code = c; this.headers = h; },
    write(chunk) { this.writes.push(String(chunk)); return true; },
    end() { this.ended = true; },
    on() {},
  };
  const listeners = {};
  const reqObj = { method: 'GET', on(ev, fn) { listeners[ev] = fn; } };
  const handled = route.handler(reqObj, res);
  return { res, close: () => listeners.close && listeners.close(), handled };
}

check('T1 注册两条路由（state + events）', routes.size === 2, 'size=' + routes.size);
check('T1b 没有 duplicate 被吞的日志', !logs.some(l => /already registered|reusing handler/.test(l)), logs.join(' | '));

let r = await call('GET');
check('T2 空状态 GET → 200 empty', r.code === 200 && r.json && r.json.ok === true && r.json.empty === true, JSON.stringify(r));

const stateFile = join(home, '.dsh', 'storages', 'pipeline-panel.json');
const backupDir = join(home, '.dsh', 'storages', 'pipeline-panel-backups');
const opsFile = join(home, '.dsh', 'storages', 'pipeline-panel.ops.json');
r = await call('POST', JSON.stringify({ baseRev: 0, stations: ['需求', '雏形', '自测', '修改', '归档'], data: { items: [] } }));
check('T3 POST 首次写入 → 200 rev=1', r.code === 200 && r.json && r.json.ok === true && r.json.rev === 1, JSON.stringify(r));
check('T3b 状态文件落盘 rev=1', existsSync(stateFile) && JSON.parse(readFileSync(stateFile, 'utf8')).rev === 1);

r = await call('GET');
check('T4 GET 回读 rev=1 且 items=[]', r.code === 200 && r.json && r.json.rev === 1 && Array.isArray(r.json.data.items) && r.json.data.items.length === 0, JSON.stringify(r));

r = await call('POST', JSON.stringify({ baseRev: 0, data: { items: [{ id: 'x' }] } }));
check('T5 过期 baseRev → 409 conflict，带回当前状态', r.code === 409 && r.json && r.json.conflict === true && r.json.rev === 1 && r.json.data && r.json.data.items.length === 0, JSON.stringify(r));
check('T5b 冲突后状态没被覆盖（仍 rev=1）', JSON.parse(readFileSync(stateFile, 'utf8')).rev === 1);

r = await call('POST', '{bad json');
check('T6 坏 JSON → 400', r.code === 400 && r.json && r.json.ok === false, JSON.stringify(r));

r = await call('DELETE');
check('T7 DELETE → 405', r.code === 405 && r.json && r.json.ok === false, JSON.stringify(r));

r = await call('POST', JSON.stringify({ data: { items: [{ id: 'card-1', goal: 'g' }], view: 'user' } }));
check('T8 不带 baseRev 的写入 → 200 rev=2', r.code === 200 && r.json && r.json.rev === 2, JSON.stringify(r));
const st = JSON.parse(readFileSync(stateFile, 'utf8'));
check('T8b 落盘数据含 card-1', st.rev === 2 && st.data.items[0].id === 'card-1' && st.data.view === 'user');

r = await call('PUT', JSON.stringify({ baseRev: 2, data: { items: [], view: 'user' }, stations: ['a'] }));
check('T9 PUT → 200 rev=3 且 stations 保留', r.code === 200 && r.json && r.json.rev === 3 && JSON.parse(readFileSync(stateFile, 'utf8')).stations[0] === 'a', JSON.stringify(r));

r = await call('POST', JSON.stringify({ data: { items: 'not-array' } }));
check('T10 data.items 非数组 → 500 拒绝', r.code === 500 && r.json && r.json.ok === false, JSON.stringify(r));

// 滚动备份：写前存上一版，只留最近 10 份
let bk = existsSync(backupDir) ? readdirSync(backupDir).filter(f => f.endsWith('.json')) : [];
check('T11 写前留了备份（>=1 份）', bk.length >= 1, 'count=' + bk.length);
for (let i = 0; i < 12; i++) await call('POST', JSON.stringify({ data: { items: [], n: i } }));
bk = readdirSync(backupDir).filter(f => f.endsWith('.json'));
check('T11b 备份滚动上限 10 份', bk.length === 10, 'count=' + bk.length);

// SSE：连上先收到当前 rev；再写一次能收到新 rev；断开后结束响应
const sse = sseConnect();
check('T12 SSE 连通 → 200 text/event-stream', sse.res.code === 200 && /text\/event-stream/.test(String(sse.res.headers && sse.res.headers['Content-Type'])), JSON.stringify(sse.res.headers));
const firstData = sse.res.writes.join('').match(/data: (\{[^}]+\})/);
const firstRev = firstData ? JSON.parse(firstData[1]).rev : -1;
const curRev = JSON.parse(readFileSync(stateFile, 'utf8')).rev;
check('T12b SSE 首包带当前 rev', firstRev === curRev, 'first=' + firstRev + ' cur=' + curRev);
r = await call('POST', JSON.stringify({ data: { items: [], afterSse: true } }));
const all = sse.res.writes.join('');
check('T12c 状态写入后 SSE 推出新 rev', r.json && all.includes('"rev":' + r.json.rev), all.slice(-200));
sse.close();
check('T12d 断开后 SSE 响应 end', sse.res.ended === true);
await sse.handled;

// ops 文件通道：addCard → ask 带 progress
r = await call('POST', JSON.stringify({ baseRev: r.json.rev, stations: ['需求', '雏形', '自测', '修改', '归档'], data: { items: [] } }));
writeFileSync(opsFile, JSON.stringify({ ops: [{ op: 'addCard', goal: '测试工具', type: '工具' }] }), 'utf8');
await sleep(2600);
let st2 = JSON.parse(readFileSync(stateFile, 'utf8'));
const card = st2.data.items[0];
check('T13 ops addCard 生效', st2.data.items.length === 1 && card && card.station === '需求' && !existsSync(opsFile), JSON.stringify(st2.data.items));
check('T13b ops-result 写了 applied=1', existsSync(join(home, '.dsh', 'storages', 'pipeline-panel.ops-result.json')) && JSON.parse(readFileSync(join(home, '.dsh', 'storages', 'pipeline-panel.ops-result.json'), 'utf8')).applied === 1);
if (card) {
  writeFileSync(opsFile, JSON.stringify({ ops: [{ op: 'ask', id: card.id, text: '要选哪个？', options: ['A', 'B'], lean: '倾向 A', progress: '需求已理清，正在写雏形' }] }), 'utf8');
  await sleep(2600);
  st2 = JSON.parse(readFileSync(stateFile, 'utf8'));
  const ask = st2.data.items[0] && st2.data.items[0].asks && st2.data.items[0].asks[0];
  check('T14 ops ask 写入 progress/options/lean', ask && ask.progress === '需求已理清，正在写雏形' && ask.options.length === 2 && ask.lean === '倾向 A' && ask.answer === '', JSON.stringify(ask));
}

// 3.2.0：ops 应用后写一条给人看的「最近改动」日志
const logsNow = Array.isArray(st2.data.logs) ? st2.data.logs : [];
check('T17 ops 改动写入 data.logs', logsNow.some(e => /新建/.test(e.text)) && logsNow.some(e => /发来拍板/.test(e.text)), JSON.stringify(logsNow));
check('T17b 日志每条带 at/op/text', logsNow.every(e => e && typeof e.at === 'string' && e.at && typeof e.op === 'string' && typeof e.text === 'string'));


// ---- 3.4.0: ops.d 每会话独立文件 + owner 记账 + reopen ----
const opsDir = join(home, '.dsh', 'storages', 'pipeline-panel.ops.d');
const opsResultDir = join(home, '.dsh', 'storages', 'pipeline-panel.ops-result.d');
mkdirSync(opsDir, { recursive: true });
const sessA = 'session-test-aaaa';
const sessB = 'session-test-bbbb';
writeFileSync(join(opsDir, sessA + '.json'), JSON.stringify({ ops: [{ op: 'addCard', goal: '并发测试卡A', type: '工具', accept: ['一'] }] }), 'utf8');
writeFileSync(join(opsDir, sessB + '.json'), JSON.stringify({ ops: [{ op: 'addCard', goal: '并发测试卡B', type: '工具', accept: ['二'] }] }), 'utf8');
await sleep(2800);
let st3 = JSON.parse(readFileSync(stateFile, 'utf8'));
const cardA = st3.data.items.find(x => x.goal === '并发测试卡A');
const cardB = st3.data.items.find(x => x.goal === '并发测试卡B');
check('T18 ops.d 两文件并发都被应用', !!cardA && !!cardB, JSON.stringify(st3.data.items.map(x => x.goal)));
check('T18b 两个文件处理完都被删掉', !existsSync(join(opsDir, sessA + '.json')) && !existsSync(join(opsDir, sessB + '.json')));
check('T18c 按文件名记负责会话 owner', !!(cardA && cardA.owner === sessA && cardB && cardB.owner === sessB), (cardA && cardA.owner) + '|' + (cardB && cardB.owner));
const resA = existsSync(join(opsResultDir, sessA + '.json')) ? JSON.parse(readFileSync(join(opsResultDir, sessA + '.json'), 'utf8')) : null;
check('T18d 每个文件有独立回执 ops-result.d/<file>', !!(resA && resA.applied === 1 && resA.results[0].ok === true && resA.results[0].newId), JSON.stringify(resA));

// op.session 覆盖文件名，且能顺带把 owner 记到卡上
writeFileSync(join(opsDir, sessA + '.json'), JSON.stringify({ ops: [{ op: 'note', id: cardA.id, text: 'hi', session: 'explicit-sess' }] }), 'utf8');
await sleep(2600);
st3 = JSON.parse(readFileSync(stateFile, 'utf8'));
const cardA2 = st3.data.items.find(x => x.id === cardA.id);
check('T18e op.session 优先记 owner', !!(cardA2 && cardA2.owner === 'explicit-sess'), cardA2 && cardA2.owner);

// 推站到归档（证据门：accept 未勾）→ tick → push → reopen
writeFileSync(opsFile, JSON.stringify({ ops: [
  { op: 'pushCard', id: cardA.id }, { op: 'pushCard', id: cardA.id }, { op: 'pushCard', id: cardA.id },
  { op: 'pushCard', id: cardA.id }, { op: 'tickAccept', id: cardA.id, index: 0 }, { op: 'pushCard', id: cardA.id },
] }), 'utf8');
await sleep(2600);
st3 = JSON.parse(readFileSync(stateFile, 'utf8'));
let ca = st3.data.items.find(x => x.id === cardA.id);
check('T19 推 4 站到归档', !!(ca && ca.station === '归档' && ca.done === true), ca && ca.station);

// ---- 3.5.0: 给 agent 读的紧凑简报 brief ----
const briefFile = join(home, '.dsh', 'storages', 'pipeline-panel.brief.json');
let bj = existsSync(briefFile) ? JSON.parse(readFileSync(briefFile, 'utf8')) : null;
const bArch = bj && bj.archived ? bj.archived.find(x => x.id === cardA.id) : null;
check('T22 brief 随状态写入生成', !!(bj && typeof bj.rev === 'number' && Array.isArray(bj.active) && Array.isArray(bj.archived)), JSON.stringify(bj && Object.keys(bj)));
check('T22a 归档卡在 brief 里压成一行', !!(bArch && bArch.goal && !bArch.asks && !bArch.notes && !bArch.tests && Object.keys(bArch).length <= 3), JSON.stringify(bArch));
writeFileSync(opsFile, JSON.stringify({ ops: [{ op: 'reopen', id: cardA.id }] }), 'utf8');
await sleep(2600);
st3 = JSON.parse(readFileSync(stateFile, 'utf8'));
ca = st3.data.items.find(x => x.id === cardA.id);
check('T20 reopen 打回第一站且清验收', !!(ca && ca.station === '需求' && ca.done === false && Object.keys(ca.acceptDone || {}).length === 0), JSON.stringify(ca && { st: ca.station, done: ca.done, acc: ca.acceptDone }));
check('T20b 返工写进 data.logs 与备注', st3.data.logs.some(e => /返工/.test(e.text)) && (ca.notes || []).some(nn => /返工/.test(nn.text)));

// 该环境没装 Notification 服务时也不该崩（非 win32 直接跳过）
writeFileSync(opsFile, JSON.stringify({ ops: [{ op: 'ask', id: cardA.id, text: '通知冒烟测试？', options: ['是', '否'], lean: '是' }] }), 'utf8');
await sleep(2600);
st3 = JSON.parse(readFileSync(stateFile, 'utf8'));
ca = st3.data.items.find(x => x.id === cardA.id);
check('T21 ask 在 ops.d 通道照常工作', !!(ca.asks && ca.asks.some(a => a.text === '通知冒烟测试？')));
const bj2 = existsSync(briefFile) ? JSON.parse(readFileSync(briefFile, 'utf8')) : null;
const bAct = bj2 ? bj2.active.find(x => x.id === cardA.id) : null;
check('T22b 未归档卡在 brief 里带待拍板问题', !!(bAct && bAct.station === '需求' && Array.isArray(bAct.asks) && bAct.asks.some(a => a.text === '通知冒烟测试？' && a.options.length === 2)), JSON.stringify(bAct));
check('T22c brief 不带 logs/notes/tests 且比 state 小', !!(bj2 && !('logs' in bj2) && bAct && !('notes' in bAct) && !('tests' in bAct) && JSON.stringify(bj2).length < JSON.stringify(st3).length), 'brief=' + (bj2 ? JSON.stringify(bj2).length : 0) + ' state=' + JSON.stringify(st3).length);

// T23 改动文件清单 + brief 的 ready/blockedBy 标注
writeFileSync(opsFile, JSON.stringify({ ops: [
  { op: 'setFiles', id: cardA.id, files: [{ path: 'lib\\index.js', note: '主逻辑' }, { path: '' }, 'README.md'] },
  { op: 'setDeps', id: cardB.id, dependsOn: [cardA.id] },
] }), 'utf8');
await sleep(2600);
st3 = JSON.parse(readFileSync(stateFile, 'utf8'));
ca = st3.data.items.find(x => x.id === cardA.id);
const cb = st3.data.items.find(x => x.id === cardB.id);
check('T23 setFiles 登记改动文件并裁剪空项', !!(ca && Array.isArray(ca.files) && ca.files.length === 2 && ca.files[0].path === 'lib\\index.js' && ca.files[0].note === '主逻辑' && ca.files[1].path === 'README.md' && !ca.files[1].note), JSON.stringify(ca && ca.files));
const bj3 = existsSync(briefFile) ? JSON.parse(readFileSync(briefFile, 'utf8')) : null;
const bA = bj3 ? bj3.active.find(x => x.id === cardA.id) : null;
const bB = bj3 ? bj3.active.find(x => x.id === cardB.id) : null;
check('T23a brief：无依赖卡带 ready 标', !!(bA && bA.ready === 1 && !('blockedBy' in bA)), JSON.stringify(bA));
check('T23b brief：被依赖卡带 blockedBy', !!(bB && !bB.ready && typeof bB.blockedBy === 'string' && bB.blockedBy.includes(cardA.id)), JSON.stringify(bB));
writeFileSync(opsFile, JSON.stringify({ ops: [
  { op: 'tickAccept', id: cardA.id, index: 0 },
  { op: 'pushCard', id: cardA.id, to: '归档' },
] }), 'utf8');
await sleep(2600);
st3 = JSON.parse(readFileSync(stateFile, 'utf8'));
const bj4 = existsSync(briefFile) ? JSON.parse(readFileSync(briefFile, 'utf8')) : null;
const bB2 = bj4 ? bj4.active.find(x => x.id === cardB.id) : null;
check('T23c 前置归档后 B 转为 ready', !!(bB2 && bB2.ready === 1 && !('blockedBy' in bB2)), JSON.stringify(bB2));

// T24 停滞检测：lastMovedAt 超过阈值(STALL_MIN=30)的卡 brief 里带 stalled 分钟数；改一下就清零
let stNow = JSON.parse(readFileSync(stateFile, 'utf8'));
const oldAt = new Date(Date.now() - 45 * 60000).toISOString();
stNow.data.items.push({ id: 'old-card', goal: '放了很久的卡片', station: '需求', since: oldAt, lastMovedAt: oldAt, accept: [], done: false });
let pr = await call('POST', JSON.stringify({ baseRev: stNow.rev, data: stNow.data, stations: stNow.stations }));
check('T24 写入一张 45 分钟没动的卡 → 200', pr.code === 200 && pr.json && pr.json.ok === true, JSON.stringify(pr.json));
let bj5 = existsSync(briefFile) ? JSON.parse(readFileSync(briefFile, 'utf8')) : null;
const bOld = bj5 ? bj5.active.find(x => x.id === 'old-card') : null;
check('T24a brief 给停滞卡带 stalled 分钟数', !!(bOld && typeof bOld.stalled === 'number' && bOld.stalled >= 44), JSON.stringify(bOld));
stNow = JSON.parse(readFileSync(stateFile, 'utf8'));
const oc = stNow.data.items.find(x => x.id === 'old-card');
oc.goal = '动过的卡片';
pr = await call('POST', JSON.stringify({ baseRev: stNow.rev, data: stNow.data, stations: stNow.stations }));
stNow = JSON.parse(readFileSync(stateFile, 'utf8'));
const oc2 = stNow.data.items.find(x => x.id === 'old-card');
check('T24b 面板改卡刷新 lastMovedAt', !!(oc2 && oc2.lastMovedAt && (Date.now() - new Date(oc2.lastMovedAt).getTime()) < 60000), oc2 && oc2.lastMovedAt);
bj5 = existsSync(briefFile) ? JSON.parse(readFileSync(briefFile, 'utf8')) : null;
const bOld2 = bj5 ? bj5.active.find(x => x.id === 'old-card') : null;
check('T24c 动过的卡不再带 stalled', !!(bOld2 && !('stalled' in bOld2)), JSON.stringify(bOld2));
writeFileSync(opsFile, JSON.stringify({ ops: [{ op: 'addCard', goal: '新卡带时间戳' }] }), 'utf8');
await sleep(2600);
stNow = JSON.parse(readFileSync(stateFile, 'utf8'));
const fresh = stNow.data.items.find(x => x.goal === '新卡带时间戳');
check('T24d ops addCard 卡带 lastMovedAt', !!(fresh && fresh.lastMovedAt && (Date.now() - new Date(fresh.lastMovedAt).getTime()) < 60000), fresh && fresh.lastMovedAt);


// T25 批内引用（$0/$prev）+ 紧凑回执
writeFileSync(opsFile, JSON.stringify({ ops: [
  { op: 'addCard', goal: '批内引用测试卡', accept: ['条一', '条二'] },
  { op: 'setDoing', id: '$0', text: '写批内引用' },
  { op: 'tickAccept', id: '$prev', index: 0 },
  { op: 'tickAccept', id: '$prev', index: 1 },
  { op: 'pushCard', id: '$prev', to: '归档' },
  { op: 'setFiles', id: '$prev', files: ['index.js'] },
] }), 'utf8');
await sleep(2600);
let stRef = JSON.parse(readFileSync(stateFile, 'utf8'));
const refCard = stRef.data.items.find(x => x.goal === '批内引用测试卡');
const refLast = (stRef.stations || ['需求', '雏形', '自测', '修改', '归档']).slice(-1)[0];
check('T25a $0/$prev 引用解析：一批建卡推站归档', !!(refCard && refCard.done === true && refCard.station === refLast), JSON.stringify(refCard && { station: refCard.station, done: refCard.done }));
check('T25b $0 引用 setDoing 生效、验收全勾', !!(refCard && refCard.doing === '写批内引用' && refCard.acceptDone && refCard.acceptDone[0] && refCard.acceptDone[1]), JSON.stringify(refCard && { doing: refCard.doing, acceptDone: refCard.acceptDone }));
check('T25c $prev 引用 setFiles 生效', !!(refCard && Array.isArray(refCard.files) && refCard.files[0] && refCard.files[0].path === 'index.js'), JSON.stringify(refCard && refCard.files));
const refResRaw = readFileSync(join(home, '.dsh', 'storages', 'pipeline-panel.ops-result.json'), 'utf8');
check('T25d 回执紧凑单行', refResRaw.length > 0 && refResRaw.indexOf('\n') < 0 && JSON.parse(refResRaw).applied === 6, refResRaw.slice(0, 120));
writeFileSync(opsFile, JSON.stringify({ ops: [{ op: 'setDoing', id: '$7', text: '不该成功' }] }), 'utf8');
await sleep(2600);
const badRes = JSON.parse(readFileSync(join(home, '.dsh', 'storages', 'pipeline-panel.ops-result.json'), 'utf8'));
check('T25e 无效引用原样报 card not found', !!(badRes && badRes.results && badRes.results[0] && badRes.results[0].ok === false && /card not found/.test(badRes.results[0].error || '')), JSON.stringify(badRes && badRes.results));

// ---- 3.9.0: brief 裁剪/无 generatedAt/asks 带 lean+progress、证据门带未勾项、模板套用、bid、fs.watch ----
// T26 brief 归档卡只留最近 12 张 + archivedCount
let stB = JSON.parse(readFileSync(stateFile, 'utf8'));
for (let i = 0; i < 14; i++) stB.data.items.push({ id: 'arch-cap-' + i, goal: '归档上限测试' + i, station: '归档', done: true, product: { use: '用法' + i } });
pr = await call('POST', JSON.stringify({ baseRev: stB.rev, data: stB.data, stations: stB.stations }));
bj = JSON.parse(readFileSync(briefFile, 'utf8'));
const allArchCount = stB.data.items.filter(x => x.done === true || x.station === '归档').length;
check('T26 brief archived 截到最近 12 张', bj.archived.length === 12 && bj.archivedCount === allArchCount, 'arch=' + bj.archived.length + ' count=' + bj.archivedCount + ' all=' + allArchCount);
check('T26a brief 不再带 generatedAt', !('generatedAt' in bj), Object.keys(bj).join(','));

// T26b/c asks 带 lean/progress + bid 回传
writeFileSync(opsFile, JSON.stringify({ bid: 'b-390', ops: [
  { op: 'addCard', goal: '带倾向的卡', accept: ['甲', '乙'] },
  { op: 'ask', id: '$prev', text: '选一个？', options: ['A', 'B'], lean: '倾向 A', progress: '已经推进到一半' },
] }), 'utf8');
await sleep(2600);
const bjAsk = JSON.parse(readFileSync(briefFile, 'utf8'));
const askCardB = bjAsk.active.find(x => x.goal === '带倾向的卡');
const askQ = askCardB && askCardB.asks && askCardB.asks[0];
check('T26b brief 待拍板问题带 lean/progress', !!(askQ && askQ.lean === '倾向 A' && askQ.progress === '已经推进到一半'), JSON.stringify(askQ));
const resBid = JSON.parse(readFileSync(join(home, '.dsh', 'storages', 'pipeline-panel.ops-result.json'), 'utf8'));
check('T26c 回执原样回传 bid', resBid.bid === 'b-390' && resBid.applied === 2, JSON.stringify(resBid));

// T26d 证据门回执带未勾项
writeFileSync(opsFile, JSON.stringify({ ops: [
  { op: 'addCard', goal: '证据门未勾项测试', accept: ['检查甲', '检查乙'] },
  { op: 'pushCard', id: '$prev', to: '归档' },
] }), 'utf8');
await sleep(2600);
const resEv = JSON.parse(readFileSync(join(home, '.dsh', 'storages', 'pipeline-panel.ops-result.json'), 'utf8'));
const evErr = resEv.results[1] && resEv.results[1].error;
check('T26d 证据门回执列出未勾项', !!(evErr && /evidence gate/.test(evErr) && evErr.includes('检查甲') && evErr.includes('检查乙')), evErr);

// T26e accept 留空时套用同类型模板
writeFileSync(opsFile, JSON.stringify({ ops: [
  { op: 'setTemplate', type: '模板测', checks: ['模板项一', '模板项二'] },
  { op: 'addCard', goal: '模板套用卡', type: '模板测' },
] }), 'utf8');
await sleep(2600);
let stT = JSON.parse(readFileSync(stateFile, 'utf8'));
const tplCard = stT.data.items.find(x => x.goal === '模板套用卡');
check('T26e accept 留空时套用同类型模板', !!(tplCard && Array.isArray(tplCard.accept) && tplCard.accept.length === 2 && tplCard.accept[0] === '模板项一' && tplCard.accept[1] === '模板项二'), JSON.stringify(tplCard && tplCard.accept));

// T26f fs.watch 即时应用 ops.d（不等 2s 定时）
mkdirSync(opsDir, { recursive: true });
const watchBefore = Date.now();
writeFileSync(join(opsDir, 'watch-sess.json'), JSON.stringify({ bid: 'watch-bid', ops: [{ op: 'addCard', goal: 'watch 即时卡' }] }), 'utf8');
let watchOk = false;
for (let i = 0; i < 32 && !watchOk; i++) {
  await sleep(50);
  try {
    const wj = JSON.parse(readFileSync(stateFile, 'utf8'));
    watchOk = wj.data.items.some(x => x.goal === 'watch 即时卡');
  } catch {}
}
const watchMs = Date.now() - watchBefore;
check('T26f fs.watch 即时应用 ops.d（<1.5s）', watchOk && watchMs < 1500, 'ms=' + watchMs);
const watchResFile = join(opsResultDir, 'watch-sess.json');
const watchRes = existsSync(watchResFile) ? JSON.parse(readFileSync(watchResFile, 'utf8')) : null;
check('T26g ops.d 回执同样带 bid', !!(watchRes && watchRes.bid === 'watch-bid' && watchRes.applied === 1), JSON.stringify(watchRes));


// ---- 3.10.0: 站名/模板统一、done 复位、损坏 state 保护、入参校验 ----

// T27a 面板 stations=key 时 ops 的中文站名照样认（pushCard to:'归档'）
let t310_stNow = JSON.parse(readFileSync(stateFile, 'utf8'));
t310_stNow.data.items.push({ id: 'mix1', goal: '混写站名测试卡', station: 'req', accept: [], done: false, since: new Date().toISOString(), lastMovedAt: new Date().toISOString() });
await call('POST', JSON.stringify({ baseRev: t310_stNow.rev, stations: ['req', 'draft', 'test', 'fix', 'done'], data: t310_stNow.data }));
writeFileSync(opsFile, JSON.stringify({ ops: [{ op: 'pushCard', id: 'mix1', to: '归档' }] }), 'utf8');
await sleep(2600);
let t310_resMix = JSON.parse(readFileSync(join(home, '.dsh', 'storages', 'pipeline-panel.ops-result.json'), 'utf8'));
let t310_stMix = JSON.parse(readFileSync(stateFile, 'utf8'));
let t310_cardMix = t310_stMix.data.items.find(x => x.id === 'mix1');
check('T27a stations 是 key 时中文 to 被认出', !!(t310_resMix.results[0] && t310_resMix.results[0].ok && t310_cardMix && t310_cardMix.station === 'done' && t310_cardMix.done === true), JSON.stringify({ r: t310_resMix.results[0], st: t310_cardMix && t310_cardMix.station }));

// T27b 旧卡 station 还是中文「归档」时 setProduct/reopen 认它
t310_stMix = JSON.parse(readFileSync(stateFile, 'utf8'));
t310_stMix.data.items.push({ id: 'legacy1', goal: '旧中文站卡', station: '归档', accept: [], done: true, since: new Date().toISOString() });
await call('POST', JSON.stringify({ baseRev: t310_stMix.rev, stations: ['req', 'draft', 'test', 'fix', 'done'], data: t310_stMix.data }));
writeFileSync(opsFile, JSON.stringify({ ops: [
  { op: 'setProduct', id: 'legacy1', use: '旧卡用法' },
  { op: 'reopen', id: 'legacy1' },
] }), 'utf8');
await sleep(2600);
let t310_resLeg = JSON.parse(readFileSync(join(home, '.dsh', 'storages', 'pipeline-panel.ops-result.json'), 'utf8'));
let t310_stLeg = JSON.parse(readFileSync(stateFile, 'utf8'));
let t310_cardLeg = t310_stLeg.data.items.find(x => x.id === 'legacy1');
check('T27b 中文站名旧卡 setProduct/reopen 可用', !!(t310_resLeg.results[0] && t310_resLeg.results[0].ok && t310_resLeg.results[1] && t310_resLeg.results[1].ok && t310_cardLeg && t310_cardLeg.station === 'req' && t310_cardLeg.done === false), JSON.stringify(t310_resLeg.results));

// T27c 归档卡推回中间站 done 复位
writeFileSync(opsFile, JSON.stringify({ ops: [{ op: 'pushCard', id: 'mix1', to: 'draft' }] }), 'utf8');
await sleep(2600);
let t310_stBack = JSON.parse(readFileSync(stateFile, 'utf8'));
let t310_cardBack = t310_stBack.data.items.find(x => x.id === 'mix1');
let t310_bjBack = JSON.parse(readFileSync(briefFile, 'utf8'));
check('T27c 推到中间站 done 落回 false 且回到 active', !!(t310_cardBack && t310_cardBack.station === 'draft' && t310_cardBack.done === false && t310_bjBack.active.some(x => x.id === 'mix1')), JSON.stringify(t310_cardBack && { st: t310_cardBack.station, done: t310_cardBack.done }));

// T27d 顶层 templates 读时合并进 data.templates，面板保存后写进 data.templates，ops addCard 能套
let t310_stTpl = JSON.parse(readFileSync(stateFile, 'utf8'));
await call('POST', JSON.stringify({ baseRev: t310_stTpl.rev, stations: ['req', 'draft', 'test', 'fix', 'done'], templates: { '统一模板测': ['模板检查甲'] }, data: { items: t310_stTpl.data.items, logs: [] } }));
const t310_getTpl = await call('GET');
check('T27d GET 把顶层 templates 合并进 data.templates', !!(t310_getTpl.json && t310_getTpl.json.ok && t310_getTpl.json.data && t310_getTpl.json.data.templates && t310_getTpl.json.data.templates['统一模板测'] && t310_getTpl.json.data.templates['统一模板测'][0] === '模板检查甲'), JSON.stringify(t310_getTpl.json && t310_getTpl.json.data && t310_getTpl.json.data.templates));
let t310_stTpl2 = JSON.parse(readFileSync(stateFile, 'utf8'));
const t310_postTpl2 = await call('POST', JSON.stringify({ baseRev: t310_stTpl2.rev, stations: ['req', 'draft', 'test', 'fix', 'done'], data: Object.assign({}, t310_stTpl2.data, { templates: { '统一模板测': ['模板检查甲', '模板检查乙'] } }) }));
let t310_stTpl3 = JSON.parse(readFileSync(stateFile, 'utf8'));
check('T27d2 面板保存模板后写进 data.templates 且不再有顶层 templates', !!(t310_postTpl2.json && t310_postTpl2.json.ok && t310_stTpl3.data.templates && t310_stTpl3.data.templates['统一模板测'].length === 2 && !t310_stTpl3.templates), JSON.stringify({ ok: t310_postTpl2.json && t310_postTpl2.json.ok, t: t310_stTpl3.data.templates, top: t310_stTpl3.templates }));
writeFileSync(opsFile, JSON.stringify({ ops: [{ op: 'addCard', goal: '模板统一测试卡', type: '统一模板测' }] }), 'utf8');
await sleep(2600);
let t310_stTpl4 = JSON.parse(readFileSync(stateFile, 'utf8'));
let t310_cardTpl = t310_stTpl4.data.items.find(x => x.goal === '模板统一测试卡');
check('T27d3 ops addCard 能套面板保存的 data.templates', !!(t310_cardTpl && t310_cardTpl.accept && t310_cardTpl.accept.length === 2 && t310_cardTpl.accept[1] === '模板检查乙'), JSON.stringify(t310_cardTpl && t310_cardTpl.accept));

// T27e updateCard goal 不许清空；addCard dependsOn 未知卡被拒
writeFileSync(opsFile, JSON.stringify({ ops: [
  { op: 'updateCard', id: 'mix1', goal: '   ' },
  { op: 'addCard', goal: '依赖不存在卡', dependsOn: ['no-such-card'] },
] }), 'utf8');
await sleep(2600);
let t310_resRe = JSON.parse(readFileSync(join(home, '.dsh', 'storages', 'pipeline-panel.ops-result.json'), 'utf8'));
check('T27e updateCard 空 goal 拒绝', !!(t310_resRe.results[0] && t310_resRe.results[0].ok === false && /goal/.test(t310_resRe.results[0].error || '')), JSON.stringify(t310_resRe.results[0]));
check('T27e2 addCard 依赖未知卡拒绝', !!(t310_resRe.results[1] && t310_resRe.results[1].ok === false && /unknown card/.test(t310_resRe.results[1].error || '')), JSON.stringify(t310_resRe.results[1]));

// T27f 超 4MB 的 body 提前判限返回 400
const t310_big = '{"data":{"items":[]},"pad":"' + 'x'.repeat(4 * 1024 * 1024) + '"}';
const t310_resBig = await call('POST', t310_big);
check('T27f 超 4MB 的 body 返回 400', t310_resBig.code === 400, 'code=' + t310_resBig.code);

// T27g 损坏 state 保护：不覆盖、ops 留着；修好后能应用
const t310_goodState = readFileSync(stateFile, 'utf8');
writeFileSync(stateFile, '{not valid json', 'utf8');
writeFileSync(opsFile, JSON.stringify({ ops: [{ op: 'addCard', goal: '损坏期间不应应用' }] }), 'utf8');
await sleep(2600);
const t310_afterBad = readFileSync(stateFile, 'utf8');
check('T27g 状态文件损坏时不被空板覆盖', t310_afterBad === '{not valid json' && existsSync(opsFile), t310_afterBad.slice(0, 20));
writeFileSync(stateFile, t310_goodState, 'utf8');
await sleep(2600);
const t310_stFixed = JSON.parse(readFileSync(stateFile, 'utf8'));
check('T27g2 状态恢复后 ops 照常应用', t310_stFixed.data.items.some(x => x.goal === '损坏期间不应应用'), 'items=' + t310_stFixed.data.items.length);

for (const h of disposeHandlers) h();
check('T15 dispose 清掉路由', routes.size === 0, 'size=' + routes.size);
check('T16 没有 reqlog 探针文件', !existsSync(join(home, '.dsh', 'storages', 'pipeline-panel-req.log')));

try { rmSync(home, { recursive: true, force: true }); } catch {}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
