// Turn-flow checks for Mayank Enterprise in real browsers (room owner + 2 guests, game engine on the Node server).
// Covers: lobby, timer, non-blocking buy, auction (anti-sniping, stale bids), timeouts, reconnect, server restart,
// AFK removal, Mayor, Mystery Properties, dashboard, statistics, achievements, customization, end screen.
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
  // the stream cut and the server restart make Chromium log stream errors: expected, not page errors
  pg.on('console', m => { if (m.type() === 'error' && !/ERR_INCOMPLETE_CHUNKED_ENCODING|EventSource's response|502/.test(m.text())) errors.push('p' + i + ': ' + m.text()) });
  pg.on('pageerror', e => errors.push('p' + i + ': ' + e.message));
  await pg.goto(URL); P.push(pg);
}
const [host, g1, g2] = P;
let code = '';
const E = c => SRV.ev(code, c);  // run code in the room on the server
async function until(c, ms = 8000) { const t = Date.now() + ms; while (Date.now() < t) { if (await E(c)) return true; await new Promise(r => setTimeout(r, 100)) } throw new Error('timed out waiting for ' + c) }
const visible = (pg, sel) => pg.evaluate(s => { const e = document.querySelector(s); return !!e && e.offsetParent !== null && getComputedStyle(e).visibility !== 'hidden' }, sel);
try {
  await host.fill('#nm', 'Host'); await host.click('#create');
  await host.waitForFunction(() => /^[A-Z]{4}$/.test(document.getElementById('lcode').textContent));
  code = await host.textContent('#lcode');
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
  await p4.waitForFunction(() => /set by/.test(document.getElementById('lrnote').textContent), null, { timeout: 10000 }).catch(() => {});
  ok(await p4.isDisabled('#ljp') && /set by the room owner/.test(await p4.textContent('#lrnote')), 'guests see house rules read-only');
  ok(await p4.isDisabled('#lmayor') && await host.isChecked('#lmayor') && await host.isChecked('#lmyst') && await host.isChecked('#lach'), 'Mayor, Mystery and achievements are on by default');
  ok(await host.evaluate(() => /👑/.test(document.getElementById('lrows').textContent)), 'room owner is marked in the lobby');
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
  await E(`{const q=[0.01,0.2],r=Math.random;Math.random=()=>q.length?q.shift():r()}`);
  await host.click('#actions .btn.pri');
  await until(`G.st==='buy'`);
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
  await host.click('#dbtns .btn:has-text("Auction")');
  await until(`G.st==='auction'`);
  ok(await E(`G.auc.end-Date.now()>13000&&G.auc.end-Date.now()<=15000`), 'auction clock starts at 15 s');
  await E(`G.auc.end=Date.now()+600000`);  // hold the clock while the test takes screenshots
  for (const pg of P) await pg.waitForFunction(() => !!document.querySelector('#decide.dock .aucp'), null, { timeout: 8000 });
  ok(true, 'auction panel shows for everyone, docked (board stays visible)');
  ok(await g1.evaluate(() => { const a = document.querySelector('.aucp').getBoundingClientRect(); return [...document.querySelectorAll('#board .t, .token')].every(t => { const r = t.getBoundingClientRect(); return r.right <= a.left || r.left >= a.right || r.bottom <= a.top || r.top >= a.bottom }) }), 'desktop auction panel covers no tile or token');
  await g1.click('#dbtns .btn.pri');
  await until(`G.auc&&G.auc.bid===10`);
  await g2.fill('#aucv', '40'); await g2.click('#aucgo');
  await until(`G.auc&&G.auc.bid===40`);
  await g1.waitForFunction(() => /\$40/.test(document.getElementById('dinfo').textContent));
  ok(true, 'quick bid and typed bid both work; everyone sees the leader');
  // two players bid at the same moment on the same price they saw: one wins, the other is told it is stale
  await Promise.all([g1.evaluate(() => act({ a: 'bid', v: 60, b: 40 })), host.evaluate(() => act({ a: 'bid', v: 70, b: 40 }))]);
  await new Promise(r => setTimeout(r, 600));
  const bb = await E(`[G.auc.bid,G.auc.lead]`);
  ok((bb[0] === 60 && bb[1] === 1) || (bb[0] === 70 && bb[1] === 0), 'simultaneous bids: exactly one is accepted (' + bb + ')');
  ok(!!(await E(`G.er&&/bid first/.test(G.er[1])`)), 'the other bidder gets a stale-bid message');
  // anti-sniping: a bid in the last seconds pushes the clock back to 5 s
  await E(`G.auc.end=Date.now()+1500`);
  await g2.evaluate(() => act({ a: 'bid', v: curM.auc.bid + 10, b: curM.auc.bid }));
  await new Promise(r => setTimeout(r, 300));
  ok(await E(`G.auc.end-Date.now()>4000`), 'late bid extends the auction to 5 s');
  await E(`G.auc.end=Date.now()+600000`);
  const top = await E(`G.auc.bid`);
  await g1.setViewportSize({ width: 375, height: 812 }); await g1.waitForTimeout(300);
  ok(await g1.evaluate(() => { const a = document.querySelector('.aucp').getBoundingClientRect(); return a.left >= 0 && a.right <= innerWidth && a.bottom <= innerHeight }), 'auction panel fits a 375 px phone');
  ok(await g1.evaluate(() => { const a = document.querySelector('.aucp').getBoundingClientRect(), b = document.getElementById('board').getBoundingClientRect(); return a.top >= b.bottom }), 'phone auction panel leaves the board visible');
  ok(await g1.evaluate(() => [...document.querySelectorAll('#dbtns .btn')].every(b => b.getBoundingClientRect().height >= 44)), 'auction buttons are at least 44 px tall on phone');
  await g1.screenshot({ path: path.join(OUT, 'auction-guest-375.png') });
  await g1.setViewportSize({ width: 1366, height: 768 });
  await host.screenshot({ path: path.join(OUT, 'auction-host-1366.png') });
  await host.click('#dbtns .btn:has-text("Pass")'); await g1.click('#dbtns .btn:has-text("Pass")');
  await until(`G.st==='end'`);
  ok(await E(`G.o[3]===2&&G.pl[2].cash===1500-${top}`), 'highest bidder (Guest2) gets Baltic for $' + top);
  ok(!!(await g1.waitForSelector('.coin', { timeout: 4000 }).catch(() => null)), 'coins fly when money moves');
  ok(!(await g2.evaluate(() => !!document.querySelector('.coin'))), 'no coins with reduced motion');
  ok((await g1.textContent('#pp2')).includes('worth ' + await g1.evaluate(() => fmt(curM.db[2].nw))) && await E(`mDash(2).nw===G.pl[2].cash+60`), 'net worth (cash + property value) shown on the panel');

  // dashboard, statistics, money log
  await g1.click('#pp2');
  await g1.waitForSelector('#modal .dash');
  ok(/Net worth/.test(await g1.textContent('#modal .dash')) && /Auctions won\s*1/.test(await g1.textContent('#modal .dash')), 'player dashboard shows net worth and stats');
  await g1.screenshot({ path: path.join(OUT, 'dashboard-1366.png') });
  await g1.click('#modal [data-a="done"]');
  await g1.click('#statsBtn'); await g1.waitForSelector('.stt');
  ok(await g1.evaluate(() => document.querySelectorAll('.stt tr').length >= 15), 'statistics table for all players');
  await g1.screenshot({ path: path.join(OUT, 'stats-1366.png') });
  await g1.click('#modal [data-a="done"]');
  await g1.click('#logBtn'); await g1.click('#toled');
  await g1.waitForFunction(() => /Auction/.test(document.querySelector('.loglist') ? document.querySelector('.loglist').textContent : ''), null, { timeout: 5000 });
  ok(true, 'money log lists the auction payment from the server ledger');
  await g1.click('#modal [data-a="done"]');
  ok(await g2.evaluate(() => (curM.ach[2] || []).includes('first')) || await g2.evaluate(() => /First Property/.test(document.body.textContent)), 'achievement "First Property" unlocked for the buyer');

  // timeout: shorten the host deadline instead of waiting 30 s
  await E(`G.dl=Date.now()+200`);
  await until(`G.ti===1&&G.st==='roll'`, 5000);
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
  const before = await E(`JSON.stringify([G.o,G.pl.map(p=>p.cash),G.ti])`);
  await host.reload();
  await host.waitForFunction(() => curM && curM.ph === 'run' && getComputedStyle(document.getElementById('game')).display !== 'none', null, { timeout: 20000 });
  ok(await E(`JSON.stringify([G.o,G.pl.map(p=>p.cash),G.ti])`) === before && await host.evaluate(() => meIdx(curM) === 0), 'reloaded owner tab rejoins; the game is untouched');
  // the game server restarts (deploy): everyone reconnects and the game goes on
  await SRV.restartEngine();
  for (const pg of P) await pg.waitForFunction(() => !document.getElementById('rcov').classList.contains('on') && curM && curM.ph === 'run', null, { timeout: 25000 });
  ok(await E(`JSON.stringify([G.o,G.pl.map(p=>p.cash),G.ti])`) === before, 'server restart: game state restored from disk, all players back');
  await E(`G.msg='ping'`);
  await g1.waitForFunction(() => curM && curM.msg === 'ping', null, { timeout: 15000 });
  ok(true, 'players receive the game after the restart');

  // Mayor: force an election, pick powers in the UI, protect a property
  const may = await E(`G.round=TERM;mRound();G.my&&G.my.pi`);
  ok(Number.isInteger(may) && may >= 0, 'Mayor elected: the lowest net worth (player ' + may + ')');
  const mp = P[may];
  await mp.waitForSelector('#modal .pwc[data-pw]', { timeout: 8000 });
  ok(true, 'the new Mayor gets the power picker');
  await mp.screenshot({ path: path.join(OUT, 'mayor-pick-1366.png') });
  for (const k of ['ji', 'rn', 'pp']) await mp.click(`.pwc[data-pw="${k}"]`);
  await mp.click('#pknext'); await mp.click('#pkok');
  await until(`G.my.on===1&&G.my.pw.join()==='ji,rn,pp'`);
  ok(true, 'Mayor powers confirmed and locked on the server');
  ok(await E(`!mMsg(G.pl[G.my.pi].id,{a:'mpick',p:['ft','td','cd'],q:1e15})||G.my.pw.join()==='ji,rn,pp'`), 'powers cannot be changed after confirming');
  await g2.waitForFunction(() => /🏛️/.test(document.querySelector('#board .polbar').textContent));
  ok(true, 'everyone sees the Mayor on the board');
  await g2.click('#mayorBtn'); await g2.waitForSelector('.mayorp');
  ok(/Jail Immunity/.test(await g2.textContent('.mayorp')), 'City Hall shows the Mayor and powers to others');
  await g2.screenshot({ path: path.join(OUT, 'cityhall-1366.png') });
  await g2.click('#modal [data-a="done"]');

  // Mystery Properties: hidden until bought, then revealed with a rarity
  const ms = { s: await E(`+Object.keys(G.mys).find(s=>G.o[s]<0)`) };
  ok(await g1.evaluate(s => !!document.querySelector('#t' + s + ' .myb:not(.rv)'), ms.s), 'mystery badge on an unrevealed property');
  ok(await g1.evaluate(() => !JSON.stringify(curM.mys).match(/[a-z]{3}/) && curM.seed === undefined), 'mystery traits and seed never reach the browser');
  await E(`G.o[${ms.s}]=1;mReveal(${ms.s})`);
  await g1.waitForFunction(s => !!document.querySelector('#t' + s + ' .myb.rv'), ms.s, { timeout: 8000 });
  ok(true, 'bought mystery property shows its rarity badge');

  // AFK and removal
  await E(`G.pl[1].afk=true`);
  await host.waitForSelector('.kick');
  ok(/AFK/.test(await g2.textContent('#pp1')) || /AFK/.test(await host.textContent('#pp1')), 'AFK badge shows');
  await host.click('.kick');
  await until(`!G.pl[1].alive`);
  ok(await E(`G.ti!==1`), 'removed player loses the turn, next player goes');

  // time limit -> end screen with ranking and stats
  await E(`G.endAt=Date.now()+100`);
  await g2.waitForSelector('.rank tr', { timeout: 15000 });
  ok(await g2.evaluate(() => document.querySelectorAll('.rank tr').length === 3 && document.querySelectorAll('.fun div').length >= 3), 'end screen: ranking + game summary');
  await g2.waitForTimeout(3800);  // let the bankrupt card finish
  await g2.screenshot({ path: path.join(OUT, 'end-guest-1366.png') });
} catch (e) { ok(false, 'flow error: ' + e.message.split('\n')[0] + ' at ' + ((e.stack.match(/flow.mjs:(\d+)/) || [])[1]) + ' ' + JSON.stringify(await E(`[G.st,G.ti,G.auc,G.pl.map(p=>p.cash),G.log.slice(-5)]`).catch(() => 0))) }

// customization: avatar, locked skins, theme
{ const pg = await (await browser.newContext({ viewport: { width: 1366, height: 768 } })).newPage();
  pg.on('pageerror', e => errors.push('look: ' + e.message));
  await pg.goto(URL); await pg.click('#lookBtn');
  ok(await pg.isDisabled('.lk[data-dice="gold"]') && !(await pg.isDisabled('.lk[data-dice="ruby"]')), 'locked dice skins need their achievement');
  await pg.click('.avb[data-av="3"]'); await pg.click('.lk[data-theme="midnight"]').catch(() => {});
  await pg.click('.lk[data-dice="ruby"]');
  ok(await pg.evaluate(() => document.body.dataset.dice === 'ruby' && JSON.parse(localStorage.eprof).av === 3), 'avatar and dice skin saved on the device');
  await pg.screenshot({ path: path.join(OUT, 'customize-1366.png') });
  await pg.context().close() }
ok(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
await browser.close(); SRV.close();
console.log(fail ? `\n${fail} failing` : '\nALL FLOW CHECKS PASSED');
process.exit(fail ? 1 : 0);
