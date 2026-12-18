// Turn-flow checks for Mayank Enterprise in real browsers (host + 2 guests over the VM relay).
// Covers: lobby timer, non-blocking buy decision, auction panel, timeouts, AFK removal.
// usage: node tests/flow.mjs   (screenshots go to review/flow/)
import { chromium } from 'playwright';
import { serve } from './serve.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'review', 'flow');
fs.mkdirSync(OUT, { recursive: true });
const SRV = await serve(8091);
const URL = SRV.url;

let fail = 0;
const ok = (c, msg) => { console.log((c ? 'ok   ' : 'FAIL ') + msg); if (!c) fail++ };
const browser = await chromium.launch();
const errors = [], P = [];
for (let i = 0; i < 3; i++) {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, reducedMotion: i === 2 ? 'reduce' : 'no-preference' });
  const pg = await ctx.newPage();
  // the stream cut in the reconnect test makes Chromium log ERR_INCOMPLETE_CHUNKED_ENCODING: expected, not a page error
  pg.on('console', m => { if (m.type() === 'error' && !m.text().includes('ERR_INCOMPLETE_CHUNKED_ENCODING')) errors.push('p' + i + ': ' + m.text()) });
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

  // lobby: share link, private room, unicode names, read-only rules, kick
  const link = await host.evaluate(() => shareURL());
  const p4 = await (await browser.newContext()).newPage();
  p4.on('pageerror', e => errors.push('p4: ' + e.message));
  await p4.goto(link); await p4.waitForTimeout(600);
  ok(await p4.inputValue('#jc') === code, 'share link pre-fills the room code');
  ok(!(await p4.textContent('#rooms')).includes(code), 'private room is not in the public list');
  await p4.fill('#nm', 'Rāhul  Kumār!'); await p4.click('#join');
  await host.waitForFunction(() => document.querySelectorAll('#lrows .srow').length === 4);
  ok((await host.textContent('#lrows')).includes('Rāhul Kumār'), 'names keep spaces and non-Latin letters (12 max, see relay test)');
  await p4.waitForFunction(() => /set by host/.test(document.getElementById('lrnote').textContent), null, { timeout: 10000 }).catch(() => {});
  ok(await p4.isDisabled('#ljp') && /set by host/.test(await p4.textContent('#lrnote')), 'guests see house rules read-only');
  ok(/Waiting for/.test(await p4.textContent('#lwait')), 'guest sees a clear "waiting for host" state');
  await host.check('#ljp');
  await p4.waitForFunction(() => document.getElementById('ljp').checked);
  ok(true, 'house rule change reaches guests');
  await host.uncheck('#ljp');
  await host.click('.lkick[data-kick="3"]');
  await host.waitForFunction(() => document.querySelectorAll('#lrows .srow').length === 3);
  await p4.waitForFunction(() => getComputedStyle(document.getElementById('menu')).display !== 'none' && !sessionStorage.me);
  ok(true, 'host kicks a player in the lobby; they go back to the menu');
  await p4.context().close();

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
  ok(await host.evaluate(() => G.o[3] === 2 && G.pl[2].cash === 1460), 'highest bidder (Guest2) gets Baltic for $40');
  ok(!!(await g1.waitForSelector('.coin', { timeout: 4000 }).catch(() => null)), 'coins fly when money moves');
  ok(!(await g2.evaluate(() => !!document.querySelector('.coin'))), 'no coins with reduced motion');
  ok(/worth \$1,5\d\d/.test(await g1.textContent('#pp2')), 'net worth shown on the panel');

  // timeout: shorten the host deadline instead of waiting 30 s
  await host.evaluate(() => { G.dl = Date.now() + 200 });
  await host.waitForFunction(() => G.ti === 1 && G.st === 'roll', null, { timeout: 5000 });
  ok(true, 'end-turn timeout passes the turn');
  await g1.waitForFunction(() => curM && curM.ti === 1);
  ok(true, 'guest receives the new turn');

  // reactions
  await g1.click('#rxBtn'); await g1.click('#rxbar [data-e="3"]');
  ok(!!(await host.waitForSelector('.bub', { timeout: 4000 }).catch(() => null)), 'emoji reaction bubbles for others');
  // full log
  await g2.click('#logBtn');
  ok(await g2.evaluate(() => document.querySelectorAll('.loglist div').length >= 5 && !!document.querySelector('.loglist b')), 'full log with coloured names');
  await g2.click('#modal [data-a="done"]');

  // reconnect: drop a guest's network, then reload a guest tab, then reload the host tab
  const tok2 = await g2.evaluate(() => JSON.parse(sessionStorage.me).tok);
  ok(SRV.kill('name=Guest2') + SRV.kill(tok2) > 0, 'guest stream cut');
  await g2.waitForFunction(() => document.getElementById('rcov').classList.contains('on'), null, { timeout: 5000 }).catch(() => {});
  ok(await g2.evaluate(() => document.getElementById('rcov').classList.contains('on')), 'guest sees "Reconnecting…"');
  await g2.waitForFunction(() => !document.getElementById('rcov').classList.contains('on') && myId, null, { timeout: 20000 });
  ok(await g2.evaluate(() => meIdx(curM) === 2), 'dropped guest is back in the same seat');
  await g2.reload();
  await g2.waitForFunction(() => curM && curM.ph === 'run' && getComputedStyle(document.getElementById('game')).display !== 'none', null, { timeout: 20000 });
  ok(await g2.evaluate(() => meIdx(curM) === 2), 'reloaded guest tab rejoins the same seat');
  const before = await host.evaluate(() => JSON.stringify([G.o, G.pl.map(p => p.cash), G.ti]));
  await host.reload();
  await host.waitForFunction(() => G && G.ph === 'run' && getComputedStyle(document.getElementById('game')).display !== 'none', null, { timeout: 20000 });
  ok(await host.evaluate(() => JSON.stringify([G.o, G.pl.map(p => p.cash), G.ti])) === before, 'reloaded host keeps the game state');
  await host.evaluate(() => { G.msg = 'ping'; mPush() });
  await g1.waitForFunction(() => curM && curM.msg === 'ping', null, { timeout: 15000 });
  ok(true, 'guests still receive the game after the host returns');

  // AFK and removal
  await host.evaluate(() => { G.pl[1].afk = true; mPush() });
  await host.waitForSelector('.kick');
  ok(/AFK/.test(await g2.textContent('#pp1')) || /AFK/.test(await host.textContent('#pp1')), 'AFK badge shows');
  await host.click('.kick');
  await host.waitForFunction(() => !G.pl[1].alive);
  ok(await host.evaluate(() => G.ti === 2), 'removed player loses the turn, next player goes');

  // time limit -> end screen with ranking and stats
  await host.evaluate(() => { G.endAt = Date.now() + 100 });
  await g2.waitForSelector('.rank tr', { timeout: 15000 });
  ok(await g2.evaluate(() => document.querySelectorAll('.rank tr').length === 3 && document.querySelectorAll('.fun div').length >= 1), 'end screen: ranking + fun stats');
  await g2.waitForTimeout(3800);  // let the bankrupt card finish
  await g2.screenshot({ path: path.join(OUT, 'end-guest-1366.png') });
} catch (e) { ok(false, 'flow error: ' + e.message.split('\n')[0] + ' at ' + ((e.stack.match(/flow.mjs:(\d+)/) || [])[1]) + ' ' + JSON.stringify(await host.evaluate(() => [G.st, G.ti, G.auc, G.pl.map(p => p.cash), G.log.slice(-5)]).catch(() => 0))) }
ok(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
await browser.close(); SRV.close();
console.log(fail ? `\n${fail} failing` : '\nALL FLOW CHECKS PASSED');
process.exit(fail ? 1 : 0);
