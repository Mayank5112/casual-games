// Layout checks for Mayank Enterprise with Playwright.
// Serves enterprise/dist/enterprise.html locally and proxies /a-api to the VM relay.
// usage: node tests/layout.mjs <tag>   (screenshots go to review/<tag>/)
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TAG = process.argv[2] || 'run';
const OUT = path.join(ROOT, 'review', TAG);
fs.mkdirSync(OUT, { recursive: true });
const RELAY = { host: 'VM_HOST', port: 80 };
const VIEWS = [[1920, 1080], [1366, 768], [1211, 908], [768, 1024], [375, 812], [812, 375]];

const srv = http.createServer((req, res) => {
  if (req.url.startsWith('/a-api/')) {
    const p = http.request({ ...RELAY, path: req.url, method: req.method, headers: { 'content-type': req.headers['content-type'] || 'text/plain' } }, r => {
      res.writeHead(r.statusCode, r.headers); r.pipe(res);
    });
    p.on('error', () => res.end()); req.pipe(p); return;
  }
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
  res.end(fs.readFileSync(path.join(ROOT, 'enterprise', 'dist', 'enterprise.html')));
});
await new Promise(r => srv.listen(8090, r));
const URL = 'http://127.0.0.1:8090/enterprise.html';

function checks() {
  const W = innerWidth, H = innerHeight, mob = W <= 900, bad = [];
  const R = e => e.getBoundingClientRect();
  const inside = (a, b, t = 1) => a.left >= b.left - t && a.right <= b.right + t && a.top >= b.top - t && a.bottom <= b.bottom + t;
  const hit = (a, b) => !(a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom);
  if (document.documentElement.scrollWidth > W) bad.push('horizontal overflow ' + document.documentElement.scrollWidth + '>' + W);
  const scr = { left: 0, top: 0, right: W, bottom: mob ? 1e9 : H };
  document.querySelectorAll('.pp').forEach(p => { if (!inside(R(p), scr)) bad.push('panel clipped ' + p.id) });
  const board = R(document.getElementById('board'));
  if (!inside(board, scr)) bad.push('board clipped');
  document.querySelectorAll('.st').forEach(s => {
    if (!s.textContent.trim()) return;
    const r = R(s);
    if (!inside(r, R(s.closest('.pp')))) bad.push('badge outside panel ' + s.closest('.pp').id);
    if (hit(r, board)) bad.push('badge under board ' + s.closest('.pp').id);
  });
  document.querySelectorAll('#board .tn').forEach(t => {
    if (getComputedStyle(t).display === 'none') return;
    const tile = t.closest('.t'), o = [t.style.overflowWrap, t.style.hyphens, t.style.wordBreak];
    t.style.overflowWrap = 'normal'; t.style.hyphens = 'manual'; t.style.wordBreak = 'normal';
    const wordTooWide = t.scrollWidth > t.clientWidth + 1;
    [t.style.overflowWrap, t.style.hyphens, t.style.wordBreak] = o;
    if (wordTooWide || !inside(R(t), R(tile), 1)) bad.push('tile name clipped: ' + t.textContent);
  });
  document.querySelectorAll('.hud button').forEach(b => { if (b.offsetParent && hit(R(b), board)) bad.push('HUD over board') });
  const feed = document.getElementById('feed');
  document.querySelectorAll('.token').forEach(k => {
    const i = +k.id.slice(2), tile = document.getElementById('t' + dpos[i]);
    if (!inside(R(k), R(tile), 1)) bad.push('token outside tile ' + k.id + '@' + dpos[i]);
    if (feed && hit(R(k), R(feed))) bad.push('token over log ' + k.id);
  });
  return [...new Set(bad)];
}

async function game(n) {
  const browser = await chromium.launch();
  const errors = [], pages = [];
  for (let i = 0; i < n; i++) {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    const pg = await ctx.newPage();
    pg.on('console', m => { if (m.type() === 'error') errors.push('p' + i + ': ' + m.text()) });
    pg.on('pageerror', e => errors.push('p' + i + ': ' + e.message));
    await pg.goto(URL); pages.push(pg);
  }
  const [host, ...guests] = pages;
  await host.fill('#nm', 'Host'); await host.click('#create');
  await host.waitForFunction(() => /^[A-Z]{4}$/.test(document.getElementById('lcode').textContent));
  const code = await host.textContent('#lcode');
  for (const [k, g] of guests.entries()) { await g.fill('#nm', 'Guest' + (k + 1)); await g.fill('#jc', code); await g.click('#join') }
  await host.waitForFunction(n => document.querySelectorAll('#lrows .srow').length === n, n);
  await host.click('#lstart');
  await host.waitForFunction(() => getComputedStyle(document.getElementById('game')).display !== 'none');
  await guests[0].waitForFunction(() => getComputedStyle(document.getElementById('game')).display !== 'none');
  await host.waitForTimeout(1200);
  const results = [];
  for (const [w, h] of VIEWS) {
    for (const [who, pg] of [['host', host], ['guest', guests[0]]]) {
      await pg.setViewportSize({ width: w, height: h });
      await pg.waitForTimeout(500);
      const bad = await pg.evaluate(checks);
      results.push({ view: w + 'x' + h, players: n, who, bad });
      if (who === 'host') await pg.screenshot({ path: path.join(OUT, `${w}x${h}-${n}p.png`) });
    }
  }
  await browser.close();
  return { results, errors };
}

let fail = 0;
for (const n of [6, 2]) {
  const { results, errors } = await game(n);
  for (const r of results) {
    console.log((r.bad.length ? 'FAIL' : 'ok  ') + ` ${r.players}p ${r.view} ${r.who}` + (r.bad.length ? '\n   - ' + r.bad.slice(0, 8).join('\n   - ') + (r.bad.length > 8 ? `\n   … ${r.bad.length - 8} more` : '') : ''));
    if (r.bad.length) fail++;
  }
  console.log(`console errors (${n}p): ${errors.length}` + (errors.length ? '\n   ' + errors.slice(0, 5).join('\n   ') : ''));
  if (errors.length) fail++;
}
srv.close();
console.log(fail ? `\n${fail} failing checks` : '\nALL LAYOUT CHECKS PASSED');
process.exit(fail ? 1 : 0);
