// Test server: serves the built page and proxies /a-api/* to a local copy of the relay
// (server/server.py), the same way nginx maps /a-api/ to the relay's /api/ on the VM.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export async function serve(port) {
  // LIVE=<server host>: use the relay on your deployed server instead of a local copy
  const live = process.env.LIVE || '', rport = port + 100;
  const relay = live ? { kill() {} } : spawn(process.platform === 'win32' ? 'python' : 'python3', [path.join(ROOT, 'server', 'server.py')], { env: { ...process.env, PORT: String(rport) }, stdio: 'ignore' });
  for (let k = 0; k < (live ? 0 : 50); k++) {  // wait until the relay answers
    try { await fetch(`http://127.0.0.1:${rport}/api/rooms`); break } catch { await new Promise(r => setTimeout(r, 200)) }
  }
  const streams = new Set();
  const srv = http.createServer((req, res) => {
    if (req.url.startsWith('/a-api/')) {
      const p = http.request({ host: live || '127.0.0.1', port: live ? 80 : rport, path: live ? req.url : req.url.replace('/a-api/', '/api/'), method: req.method, headers: { 'content-type': req.headers['content-type'] || 'text/plain', ...(req.headers['content-length'] ? { 'content-length': req.headers['content-length'] } : {}) } }, r => {
        res.writeHead(r.statusCode, r.headers); r.pipe(res);
      });
      p.on('error', () => res.end());
      if (req.url.includes('/room/stream')) { const s = { url: req.url, res }; streams.add(s); res.on('close', () => streams.delete(s)) }
      res.on('close', () => p.destroy());  // browser went away: drop the relay stream too
      req.pipe(p); return;
    }
    const file = req.url.startsWith('/enterprise.html') ? path.join(ROOT, 'enterprise', 'dist', 'enterprise.html') : path.join(ROOT, 'hub', 'index.html');
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end(fs.readFileSync(file));
  });
  await new Promise(r => srv.listen(port, r));
  return {
    url: `http://127.0.0.1:${port}/enterprise.html`,
    // cut a player's live stream (TCP reset), like a phone losing signal
    kill(match) { let n = 0; for (const s of streams) if (decodeURIComponent(s.url).includes(match)) { s.res.socket.destroy(); n++ } return n },
    close() { srv.close(); relay.kill() }
  };
}
