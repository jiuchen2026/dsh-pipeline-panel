/**
 * Host half of the pipeline panel bundle.
 * Receives the browser's board snapshot (POST /api/pipeline-panel/snapshot)
 * and atomically writes it to ~/.dsh/storages/pipeline-panel.json so agents
 * can read the board state with their file tools.
 */
import { mkdirSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';

export const inject = ['webServer'];

function storageDir() {
  return join(homedir(), '.dsh', 'storages');
}
function storagePath() {
  return join(storageDir(), 'pipeline-panel.json');
}

function writeAtomic(snapshot) {
  const dir = storageDir();
  const tmp = join(dir, 'pipeline-panel.json.tmp');
  mkdirSync(dir, { recursive: true });
  writeFileSync(tmp, JSON.stringify(snapshot, null, 2), 'utf8');
  renameSync(tmp, storagePath());
  return storagePath();
}

export function apply(ctx) {
  const webServer = ctx.webServer;
  if (!webServer || typeof webServer.register !== 'function') {
    if (ctx.logger) ctx.logger.warn('[pipeline-panel] webServer unavailable; snapshot route not registered');
    return;
  }
  const handler = async (req, res) => {
    try {
      if (req.method !== 'POST') {
        res.writeHead(405, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: false, error: 'method not allowed' }));
        return;
      }
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const body = Buffer.concat(chunks).toString('utf8');
      if (body.length > 4 * 1024 * 1024) throw new Error('snapshot too large');
      const snapshot = JSON.parse(body);
      if (snapshot === null || typeof snapshot !== 'object' || Array.isArray(snapshot)) {
        throw new Error('snapshot must be a JSON object');
      }
      const target = writeAtomic(snapshot);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, path: target, writtenAt: Date.now() }));
    } catch (err) {
      const clientError = err instanceof SyntaxError || (err instanceof Error && err.message === 'snapshot too large');
      res.writeHead(clientError ? 400 : 500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: false, error: err instanceof Error ? err.message : String(err) }));
    }
  };
  const route = { kind: 'exact', path: '/api/pipeline-panel/snapshot', handler };
  let dispose = null;
  try {
    dispose = webServer.register(route);
  } catch (err) {
    // A half-dead activation attempt from a previous recomposition may have
    // left the route registered without running its disposer. The surviving
    // handler is byte-identical code, so reusing it is safe.
    if (!/duplicate .* route/i.test(err instanceof Error ? err.message : String(err))) throw err;
    if (ctx.logger) ctx.logger.warn('[pipeline-panel] snapshot route already registered; reusing existing handler');
  }
  if (dispose) ctx.on('dispose', dispose);
  if (ctx.logger) ctx.logger.info('[pipeline-panel] POST /api/pipeline-panel/snapshot -> ' + storagePath());
}
