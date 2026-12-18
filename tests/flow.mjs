// Turn-flow checks for Mayank Enterprise in real browsers (host + 2 guests over the VM relay).
// Covers: lobby timer, non-blocking buy decision, auction panel, timeouts, AFK removal.
// usage: node tests/flow.mjs   (screenshots go to review/flow/)
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'review', 'flow');
fs.mkdirSync(OUT, { recursive: true });
const RELAY = { host: 'VM_HOST', port: 80 };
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
await new Promise(r => srv.listen(8091, r));
const URL = 'http://127.0.0.1:8091/enterprise.html';

let fail = 0;
const ok = (c, msg) => { console.log((c ? 'ok   ' : 'FAIL ') + msg); if (!c) fail++ };
const browser = await chromium.launch();
const errors = [], P = [];
for (let i = 0; i < 3; i++) {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  const pg = await ctx.newPage();
  pg.on('console', m => { if (m.type() === 'error') errors.push('p' + i + ': ' + m.text()) });
  pg.on('pageerror', e => errors.push('p' + i + ': ' + e.message));
  await pg.goto(URL); P.push(pg);
}
const [host, g1, g2] = P;
const st = () => host.evaluate(() => G.st);
const visible = (pg, sel) => pg.evaluate(s => { const e = document.querySelector(s); return !!e && e.offsetParent !== null && getComputedStyle(e).visibility !== 'hidden' }, sel);
try {
  await host.fill('#nm', 'Host'); await host.click('#create');
  await host.waitForFunction(() => /^[A-Z]{4}$/.test(document.getElementById('lcode').textContent));
  const code = await host.textContent('#lcode');
  for (const [k, g] of [g1, g2].entries()) { await g.fill('#nm', 'Guest' + (k + 1)); await g.fill('#jc', code); await g.click('#join') }
  await host.waitForFunction(() => document.querySelectorAll('#lrows .srow').length === 3);

  // lobby timer
  ok(await host.inputValue('#ltimer') === '0', 'timer is off by default');
  await host.selectOption('#ltimer', '30');
  await g1.waitForFunction(() => document.getElementById('ltimer').value === '30');
  ok(await g1.isDisabled('#ltimer'), 'guest sees 30 s and cannot change it');
  await host.click('#lstart');
  await g1.waitForFunction(() => getComputedStyle(document.getElementById('game')).display !== 'none');
  await g1.waitForTimeout(800);
  const t = await g1.textContent('#tmr');
  ok(/⏱ (2\d|30)s/.test(t), 'guest sees the turn countdown (' + t + ')');
  ok(await g1.evaluate(() => !!document.querySelector('.pp.act .ring')), 'timer ring on the current player');

  // non-blocking buy: host rolls 1+2 -> Baltic Avenue
  await host.evaluate(() => { const q = [0.01, 0.2]; const r = Math.random; Math.random = () => q.length ? q.shift() : r() });
  await host.click('#actions .btn.pri');
  await host.waitForFunction(() => G.st === 'buy');
  await host.waitForFunction(() => document.getElementById('decide').classList.contains('on'), null, { timeout: 8000 });
  ok(true, 'host gets the buy card');
  await g1.waitForFunction(() => document.getElementById('dban').classList.contains('on'), null, { timeout: 8000 });
  ok(!(await g1.evaluate(() => document.getElementById('decide').classList.contains('on'))), 'guest is not blocked by a full-screen overlay');
  ok(/Host.*Baltic/.test(await g1.textContent('#dban')), 'guest sees the "Host is deciding" banner');
  await g1.setViewportSize({ width: 375, height: 812 }); await g1.waitForTimeout(400);
  ok(await g1.evaluate(() => { const a = document.getElementById('dban').getBoundingClientRect(), h = document.querySelector('.hud').getBoundingClientRect(), b = document.getElementById('board').getBoundingClientRect(); return (a.top >= h.bottom || a.bottom <= h.top) && (a.top >= b.bottom || a.bottom <= b.top) }), 'phone banner covers neither the HUD nor the board');
  await g1.setViewportSize({ width: 1366, height: 768 });
  await g1.click('#actions .btn:has-text("Manage")');
  ok(await g1.evaluate(() => modal === 'manage'), 'guest can open Manage while host decides');
  await g1.click('#modal [data-a="done"]');
  await g1.setViewportSize({ width: 375, height: 812 }); await host.setViewportSize({ width: 375, height: 812 });
  await g1.waitForTimeout(400);
  await host.screenshot({ path: path.join(OUT, 'buy-host-375.png') }); await g1.screenshot({ path: path.join(OUT, 'buy-guest-375.png') });
  await g1.setViewportSize({ width: 1366, height: 768 }); await host.setViewportSize({ width: 1366, height: 768 });

  // auction
  // hold the 20 s auction clock while the test takes screenshots
  await host.evaluate(() => { window.__hold = setInterval(() => { if (G.st === 'auction') G.dl = Date.now() + 60000 }, 200) });
  await host.click('#dbtns .btn:has-text("Auction")');
  for (const pg of P) await pg.waitForFunction(() => !!document.querySelector('#decide.dock .aucp'), null, { timeout: 8000 });
  ok(true, 'auction panel shows for everyone, docked (board stays visible)');
  ok(await g1.evaluate(() => { const a = document.querySelector('.aucp').getBoundingClientRect(); return [...document.querySelectorAll('#board .t, .token')].every(t => { const r = t.getBoundingClientRect(); return r.right <= a.left || r.left >= a.right || r.bottom <= a.top || r.top >= a.bottom }) }), 'desktop auction panel covers no tile or token');
  await g1.click('#dbtns .btn.pri');
  await host.waitForFunction(() => G.auc && G.auc.bid === 10);
  await g2.fill('#aucv', '40'); await g2.click('#aucgo');
  await host.waitForFunction(() => G.auc && G.auc.bid === 40);
  await g1.waitForFunction(() => /\$40/.test(document.getElementById('dinfo').textContent));
  ok(true, 'quick bid and typed bid both work; everyone sees the leader');
  await g1.setViewportSize({ width: 375, height: 812 }); await g1.waitForTimeout(300);
  ok(await g1.evaluate(() => { const a = document.querySelector('.aucp').getBoundingClientRect(); return a.left >= 0 && a.right <= innerWidth && a.bottom <= innerHeight }), 'auction panel fits a 375 px phone');
  ok(await g1.evaluate(() => { const a = document.querySelector('.aucp').getBoundingClientRect(), b = document.getElementById('board').getBoundingClientRect(); return a.top >= b.bottom }), 'phone auction panel leaves the board visible');
  ok(await g1.evaluate(() => [...document.querySelectorAll('#dbtns .btn')].every(b => b.getBoundingClientRect().height >= 44)), 'auction buttons are at least 44 px tall on phone');
  await g1.screenshot({ path: path.join(OUT, 'auction-guest-375.png') });
  await g1.setViewportSize({ width: 1366, height: 768 });
  await host.screenshot({ path: path.join(OUT, 'auction-host-1366.png') });
  await host.click('#dbtns .btn:has-text("Pass")'); await g1.click('#dbtns .btn:has-text("Pass")');
  await host.waitForFunction(() => G.st === 'end');
  await host.evaluate(() => clearInterval(window.__hold));
  const won = await host.evaluate(() => [G.o[3], G.pl.map(p => p.cash), G.log.slice(-4)]);
  ok(won[0] === 2 && won[1][2] === 1460, 'highest bidder (Guest2) gets Baltic for $40 ' + JSON.stringify(won));

  // timeout: shorten the host deadline instead of waiting 30 s
  await host.evaluate(() => { G.dl = Date.now() + 200 });
  await host.waitForFunction(() => G.ti === 1 && G.st === 'roll', null, { timeout: 5000 });
  ok(true, 'end-turn timeout passes the turn');
  await g1.waitForFunction(() => curM && curM.ti === 1);
  ok(true, 'guest receives the new turn');

  // AFK and removal
  await host.evaluate(() => { G.pl[1].afk = true; mPush() });
  await host.waitForSelector('.kick');
  ok(/AFK/.test(await g2.textContent('#pp1')) || /AFK/.test(await host.textContent('#pp1')), 'AFK badge shows');
  await host.click('.kick');
  await host.waitForFunction(() => !G.pl[1].alive);
  ok(await host.evaluate(() => G.ti === 2), 'removed player loses the turn, next player goes');
} catch (e) { ok(false, 'flow error: ' + e.message.split('\n')[0] + ' at ' + ((e.stack.match(/flow.mjs:(\d+)/) || [])[1]) + ' ' + JSON.stringify(await host.evaluate(() => [G.st, G.ti, G.auc, G.pl.map(p => p.cash), G.log.slice(-5)]).catch(() => 0))) }
ok(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
await browser.close(); srv.close();
console.log(fail ? `\n${fail} failing` : '\nALL FLOW CHECKS PASSED');
process.exit(fail ? 1 : 0);
