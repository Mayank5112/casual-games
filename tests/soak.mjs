// Soak test: 4 and 6 real browsers play Mayank Enterprise by themselves for a while.
// Each page runs a small bot that only uses the normal player actions (roll, buy, auction,
// bid, build, mortgage, sell, trade, end, bankrupt, Mayor powers, Lucky Dice). Checks: no page errors, the game moves on,
// money and buildings stay valid, layout stays clean mid-game.
// usage: node tests/soak.mjs [seconds]   (default 75 per game)
import { chromium } from 'playwright';
import { serve } from './serve.mjs';

const SECS = +(process.argv[2] || 75);
const SRV = await serve(8092);
let fail = 0;
const ok = (c, msg) => { console.log((c ? 'ok   ' : 'FAIL ') + msg); if (!c) fail++ };

function bot() {
  setInterval(() => {
    const m = curM; if (!m || m.ph !== 'run' || modal || window.__stop) return;
    const me = meIdx(m); if (me < 0 || !m.pl[me][6]) return;
    const R = Math.random, cash = m.pl[me][3], mine = t => ownerOf(m, t.i) === me;
    if (m.my && m.my.pi === me && !m.my.on) { const k = Object.keys(MPW).sort(() => R() - .5).slice(0, 3); act({ a: 'mpick', p: k }); return }
    if (m.st === 'lucky' && m.ti === me) { act(m.dc.b ? { a: 'luse', i: 1 } : { a: R() < .5 ? 'lkeep' : 'lre' }); return }
    if (m.tr && m.tr.t === me) { act({ a: R() < .5 ? 'tacc' : 'tdec' }); return }
    if (m.st === 'auction' && m.auc && !m.auc.out.includes(me)) {
      if (R() < .4 && m.auc.bid + 10 <= cash) act({ a: 'bid', v: m.auc.bid + 10, b: m.auc.bid }); else act({ a: 'pass' }); return }
    if (m.st === 'debt' && m.debt && m.debt.pi === me) {
      const h = T.find(t => mine(t) && hsOf(m, t.i) > 0);
      const s = T.find(t => t.group && mine(t) && !mgOf(m, t.i) && !T.some(x => x.group === t.group && hsOf(m, x.i) > 0));
      if (h) act({ a: 'sell', s: h.i }); else if (s) act({ a: 'mort', s: s.i }); else act({ a: 'bk' }); return }
    if (m.st === 'waive' && m.wv && m.wv.pi === me) { act({ a: R() < .5 ? 'wvuse' : 'wvpay' }); return }
    if (m.ti !== me) return;
    if (m.st === 'roll') {
      const b = T.filter(t => t.type === 'prop' && mine(t));
      if (b.length && R() < .4) act({ a: 'build', s: b[Math.floor(R() * b.length)].i });
      const u = T.find(t => mine(t) && mgOf(m, t.i));
      if (u && cash > 600 && R() < .3) act({ a: 'unmort', s: u.i });
      const mo = T.find(t => t.group && mine(t) && !mgOf(m, t.i) && !T.some(x => x.group === t.group && hsOf(m, x.i) > 0));
      if (mo && R() < .08) act({ a: 'mort', s: mo.i });
      act({ a: 'roll' });
    } else if (m.st === 'buy') act({ a: R() < .75 ? 'buy' : 'auc' });
    else if (m.st === 'end') {
      const d = m.pl[me][10];
      if (d && d[2]) act({ a: 'claim' }); else if (!d && cash > 150 && R() < .3) act({ a: 'dep', v: 50 });
      if ((m.pl[me][11] || '').includes('pg')) { const t = T.find(t => t.type === 'station' && ownerOf(m, t.i) >= 0 && ownerOf(m, t.i) !== me); if (t) act({ a: 'grab', s: t.i }) }
      if (R() < .08 && !m.tr) { const o = m.pl.findIndex((p, i) => i !== me && p[6]); if (o >= 0) act({ a: 'tr', to: o, gc: 20, rc: 0, gp: [], rp: [] }) }
      act({ a: 'end' });
    }
  }, 200);
}

function quick() {
  const W = innerWidth, bad = [], R = e => e.getBoundingClientRect();
  if (document.documentElement.scrollWidth > W) bad.push('overflow');
  document.querySelectorAll('.pp').forEach(p => { const r = R(p); if (r.left < -1 || r.right > W + 1) bad.push('panel ' + p.id) });
  document.querySelectorAll('.token').forEach(k => { const t = document.getElementById('t' + dpos[+k.id.slice(2)]), a = R(k), b = R(t);
    if (a.left < b.left - 1 || a.right > b.right + 1 || a.top < b.top - 1 || a.bottom > b.bottom + 1) bad.push('token ' + k.id) });
  return bad;
}

async function game(n) {
  const browser = await chromium.launch(), errors = [], pages = [];
  for (let i = 0; i < n; i++) {
    const pg = await (await browser.newContext({ viewport: { width: 1366, height: 768 } })).newPage();
    pg.on('console', m => { if (m.type() === 'error') errors.push('p' + i + ': ' + m.text()) });
    pg.on('pageerror', e => errors.push('p' + i + ': ' + e.message));
    await pg.goto(SRV.url); pages.push(pg);
  }
  const [host, ...guests] = pages;
  await host.fill('#nm', 'Host'); await host.click('#create');
  await host.waitForFunction(() => /^[A-Z]{4}$/.test(document.getElementById('lcode').textContent));
  const code = await host.textContent('#lcode'), E = c => SRV.ev(code, c);
  for (const [k, g] of guests.entries()) { await g.fill('#nm', 'Bot' + (k + 1)); await g.fill('#jc', code); await g.click('#join') }
  await host.waitForFunction(n => document.querySelectorAll('#lrows .srow').length === n, n);
  await host.selectOption('#lcash', '1000');
  await host.click('#lstart');
  for (const pg of pages) await pg.waitForFunction(() => curM && curM.ph === 'run');
  // seed: Bot1 owns the brown set, so building is always exercised (bots rarely finish a set in a minute)
  // and the first election comes after one round, so the Mayor runs during the soak
  await E(`G.o[1]=1;G.o[3]=1;G.round=TERM`);
  for (const pg of pages) await pg.evaluate(bot);
  const t0 = Date.now(), seen = { rent: 0, jail: 0, build: 0, mort: 0, trade: 0, bk: 0, auction: 0, save: 0, mayor: 0, ach: 0 }, bad = [];
  while (Date.now() - t0 < SECS * 1000) {
    await host.waitForTimeout(3000);
    const s = await E(`({
      ph: G.ph, rn: G.rn, log: G.log.join('\\n'),
      cash: G.pl.every(p => p.cash >= 0), hs: G.h.filter(x => x > 0 && x < 5).reduce((a, x) => a + x, 0), ht: G.h.filter(x => x === 5).length,
      own: G.o.every((o, s) => o < 0 || G.pl[o].alive), my: !!(G.my && G.my.on), ach: G.pl.some(p => p.ach.length)
    })`);
    if (s.my) seen.mayor++; if (s.ach) seen.ach++;
    if (!s.cash) bad.push('negative cash');
    if (s.hs > 32 || s.ht > 12) bad.push('building bank exceeded');
    if (!s.own) bad.push('bankrupt player still owns property');
    for (const [k, re] of Object.entries({ rent: /pays \$\d+ rent/, jail: /goes to jail/, build: /builds on/, mort: /mortgages/, trade: /Trade done/, save: /deposits \$/, bk: /bankrupt|out of the game/, auction: /Auction:/ })) if (re.test(s.log)) seen[k]++;
    if (s.ph === 'over') break;
  }
  // force one real bankruptcy: the player on turn has $10, no property, and rolls 1+3 from Short Line onto a Boardwalk hotel
  for (const pg of pages) await pg.evaluate(() => { window.__stop = true });
  await host.waitForTimeout(800);
  const victim = await E(`(() => {
    if (G.ph !== 'run') return -1;
    if (G.st !== 'roll') { G.auc = null; G.tr = null; G.debt = null; G.st = 'roll' }
    const v = G.ti, o = G.pl.findIndex((p, i) => i !== v && p.alive);
    for (let s = 0; s < 40; s++) if (G.o[s] === v) { G.o[s] = -1; G.h[s] = 0; G.mg[s] = 0 }
    G.o[39] = o; G.h[39] = 5; G.mg[39] = 0; G.pl[v].cash = 10; G.pl[v].pw = []; G.pl[v].dep = null; G.pl[v].goj = 0; G.pl[v].pos = 35; G.pl[v].jail = 0;
    if (G.my && G.my.pi === v) G.my.on = 0;  // no Mayor powers for the victim (Jail Immunity / Rent Negotiation would change the test)
    const q = [0.01, 0.4], r = Math.random; Math.random = () => q.length ? q.shift() : r(); return v })()`);
  if (victim >= 0) {
    await pages[victim].evaluate(() => { window.__stop = false });
    for (let k = 0; k < 200 && !(await E(`!G.pl[${victim}].alive`)); k++) await host.waitForTimeout(100);
    const gone = await E(`!G.pl[${victim}].alive && G.o.every(o => o !== ${victim})`);
    ok(gone, `${n}p: player in debt with nothing to sell declares bankruptcy, assets go to the creditor`);
    if (gone) seen.bk++;
  }
  for (const pg of pages) await pg.evaluate(() => { window.__stop = true });
  await host.waitForTimeout(4000);  // let tokens and cards settle before measuring
  const end = await E(`({ ph: G.ph, rn: G.rn, alive: G.pl.filter(p => p.alive).length })`);
  const lay = [];
  for (const [w, h] of [[1366, 768], [375, 812]]) for (const pg of [host, guests[0]]) { await pg.setViewportSize({ width: w, height: h }); await pg.waitForTimeout(400);
    if (!(await pg.waitForFunction(() => target.every((t, i) => !curM.pl[i][6] || dpos[i] === t) && !tAnim.some(Boolean), null, { timeout: 20000 }).then(() => 1, () => 0))) lay.push(w + ': tokens never settled'); lay.push(...(await pg.evaluate(quick)).map(x => w + ': ' + x)) }
  await browser.close();
  console.log(`\n${n} players: ${end.rn} rolls, phase ${end.ph}, ${end.alive} left; saw ` + Object.entries(seen).map(([k, v]) => k + (v ? '✓' : '✗')).join(' '));
  ok(end.rn > 20, `${n}p: game keeps moving (${end.rn} rolls)`);
  ok(!bad.length, `${n}p: money, buildings, ownership stay valid` + (bad.length ? ': ' + [...new Set(bad)].join(', ') : ''));
  ok(seen.rent && seen.build && seen.mort && seen.auction, `${n}p: rent, building, mortgage and auctions all happened`);
  ok(seen.mayor && seen.ach, `${n}p: a Mayor took office and achievements unlocked`);
  ok(!lay.length, `${n}p: layout clean mid-game` + (lay.length ? ': ' + [...new Set(lay)].slice(0, 5).join(', ') : ''));
  ok(!errors.length, `${n}p: no console errors` + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
}

await game(4);
await game(6);
SRV.close();
console.log(fail ? `\n${fail} failing` : '\nALL SOAK CHECKS PASSED');
process.exit(fail ? 1 : 0);
