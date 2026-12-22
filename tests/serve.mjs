// Test server: serves the built pages and proxies the APIs the way nginx does on the server:
//   /a-api/* -> hub relay (server/server.py)         /e-api/* -> Enterprise game server (enterprise/server/server.js)
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

async function waitUp(url) { for (let k = 0; k < 60; k++) { try { await fetch(url); return } catch { await new Promise(r => setTimeout(r, 200)) } } }

export async function serve(port) {
  // LIVE=<server host>: use the deployed server instead of local copies
  const live = process.env.LIVE || '', rport = port + 100, eport = port + 200;
  const data = path.join(os.tmpdir(), `enterprise-test-${port}.json`);
  try { fs.unlinkSync(data) } catch {}
  const relay = live ? { kill() {} } : spawn(process.platform === 'win32' ? 'python' : 'python3', [path.join(ROOT, 'server', 'server.py')], { env: { ...process.env, PORT: String(rport) }, stdio: 'ignore' });
  const startEngine = () => live ? { kill() {} } : spawn(process.execPath, [path.join(ROOT, 'enterprise', 'server', 'server.js')], { env: { ...process.env, PORT: String(eport), DATA: data, ENGINE_TEST: '1' }, stdio: ['ignore', 'ignore', 'inherit'] });
  let engine = startEngine();
  if (!live) { await waitUp(`http://127.0.0.1:${rport}/api/rooms`); await waitUp(`http://127.0.0.1:${eport}/api/rooms`) }
  const streams = new Set();
  const srv = http.createServer((req, res) => {
    const api = req.url.startsWith('/a-api/') ? rport : req.url.startsWith('/e-api/') ? eport : 0;
    if (api) {
      const p = http.request({ host: live || '127.0.0.1', port: live ? 80 : api, path: live ? req.url : req.url.replace(/^\/[ae]-api\//, '/api/'), method: req.method, headers: { 'content-type': req.headers['content-type'] || 'text/plain', ...(req.headers['content-length'] ? { 'content-length': req.headers['content-length'] } : {}) } }, r => {
        res.writeHead(r.statusCode, r.headers); r.pipe(res);
      });
      p.on('error', () => { if (!res.headersSent) res.writeHead(502); res.end() });  // like nginx while the upstream is down
      if (req.url.includes('stream')) { const s = { url: req.url, res }; streams.add(s); res.on('close', () => streams.delete(s)) }
      res.on('close', () => p.destroy());  // browser went away: drop the upstream stream too
      req.pipe(p); return;
    }
    const u = req.url.split('?')[0];
    const file = u === '/enterprise.html' ? path.join(ROOT, 'enterprise', 'dist', 'enterprise.html') : u === '/places.json' ? path.join(ROOT, 'hub', 'places.json') : path.join(ROOT, 'hub', 'index.html');
    res.writeHead(200, { 'content-type': u.endsWith('.json') ? 'application/json' : 'text/html; charset=utf-8' });
    res.end(fs.readFileSync(file));
  });
  await new Promise(r => srv.listen(port, r));
  const S = {
    url: `http://127.0.0.1:${port}/enterprise.html`,
    // cut a player's live stream (TCP reset), like a phone losing signal
    kill(match) { let n = 0; for (const s of streams) if (decodeURIComponent(s.url).includes(match)) { s.res.socket.destroy(); n++ } return n },
    // run code inside a room on the game server (test builds only) and push the new state
    async ev(room, code) { const r = await fetch(`http://127.0.0.1:${eport}/api/_eval?room=${room}`, { method: 'POST', body: code }); return (await r.json()).out },
    // stop and start the game server (state is saved to disk)
    async restartEngine() { await new Promise(r => setTimeout(r, 1300)); engine.kill(); await new Promise(r => setTimeout(r, 1500)); engine = startEngine(); await waitUp(`http://127.0.0.1:${eport}/api/rooms`) },
    close() { srv.close(); relay.kill(); engine.kill() }
  };
  return S;
}
