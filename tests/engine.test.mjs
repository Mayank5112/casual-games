// Plain-Node tests for the Mayank Enterprise rules engine (no dependencies).
// usage: node tests/engine.test.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const E = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'enterprise');
const code = ['src/data.js', 'src/rules.js', 'server/engine.js'].map(f => fs.readFileSync(path.join(E, f), 'utf8')).join('\n');

let pass = 0, fail = 0;
function eq(a, b, msg) { if (JSON.stringify(a) === JSON.stringify(b)) pass++; else { fail++; console.log('FAIL ' + msg + ': got ' + JSON.stringify(a) + ', want ' + JSON.stringify(b)) } }

// fresh engine instance; dice queue lets a test choose rolls; clock is controllable
function game(n = 2, timer = 0, cfg = {}) {
  const env = { now: 1e9, dice: [], pushes: 0 };
  const realNow = Date.now, realRnd = Math.random;
  const api = new Function('env', `
    let G=null;
    function OUT(){env.pushes++} function KICK(id){env.kicked=id}
    ${code}
    return {get G(){return G},CCH,mInit,mAdd,mStart,mMsg,mTick,mRent,mGo,mRoll,mJail,mBust,mSetCfg,mPush,mBuild,mNW,mDash,mElect,mRound,mNext,mTx,mQuote,mAchChk,mDrop,mMigrate,SQ,MPW,TRAITS,ACH};
  `)(env);
  Date.now = () => env.now;
  Math.random = () => env.dice.length ? (env.dice.shift() - 1) / 6 + 0.01 : realRnd();
  api.mInit('p0', 'P0', 0);
  for (let i = 1; i < n; i++) api.mAdd('p' + i, 'P' + i, i);
  if (timer) api.mSetCfg('timer', timer);
  // new systems are off unless a test turns them on, so the classic rules are tested on their own
  for (const [k, v] of Object.entries(Object.assign({ ach: 0, mayor: 0, myst: 0, mayx: 0 }, cfg))) api.mSetCfg(k, v);
  api.mStart(); api.mPush();
  api.env = env;
  api.act = (i, o) => { api.mMsg('p' + i, o); api.mPush() };   // the server pushes after every message
  api.restore = () => { Date.now = realNow; Math.random = realRnd };
  api.tick = ms => { env.now += ms; if (api.mTick()) api.mPush() };
  return api;
}

// ---- rent ----
{ const g = game(); const G = g.G;
  G.o[1] = 1; eq(g.mRent(1), 2, 'base rent Mediterranean');
  G.o[3] = 1; eq(g.mRent(1), 4, 'full colour set doubles base rent');
  G.h[1] = 2; eq(g.mRent(1), 30, 'rent with 2 houses');
  G.h[1] = 5; eq(g.mRent(1), 250, 'rent with hotel');
  G.o[5] = 1; eq(g.mRent(5), 25, '1 railroad');
  G.o[15] = 1; G.o[25] = 1; eq(g.mRent(5), 100, '3 railroads');
  eq(g.mRent(5, { rm: 2 }), 200, 'card: double railroad rent');
  G.o[12] = 1; G.d = [3, 4]; eq(g.mRent(12), 28, 'utility x4');
  G.o[28] = 1; eq(g.mRent(12), 70, 'both utilities x10');
  g.restore() }

// ---- landing pays rent, passing GO ----
{ const g = game(); const G = g.G;
  G.o[1] = 1; G.pl[0].pos = 38; g.mGo(0, 1);
  eq(G.pl[0].cash, 1500 + 200 - 2, 'pass GO +200 then pay rent 2');
  eq(G.pl[1].cash, 1502, 'owner receives rent');
  G.pl[0].pos = 5; g.mGo(0, 0); eq(G.pl[0].cash, 1698 + 200, 'landing on GO by card pays 200');
  g.restore() }

// ---- doubles and jail ----
{ const g = game(); const G = g.G;
  g.env.dice.push(3, 3); g.act(0, { a: 'roll' });
  eq(G.pl[0].pos, 6, 'moved 6'); eq(G.st, 'buy', 'unowned -> buy');
  g.act(0, { a: 'buy' }); eq(G.st, 'roll', 'doubles -> roll again');
  g.env.dice.push(1, 1); g.act(0, { a: 'roll' }); g.act(0, { a: 'buy' });
  g.env.dice.push(2, 2); g.act(0, { a: 'roll' });
  eq([G.pl[0].pos, G.pl[0].jail], [10, 1], 'third double -> jail');
  eq(G.st, 'end', 'turn ends after jail');
  g.act(0, { a: 'end' }); g.env.dice.push(1, 2); g.act(1, { a: 'roll' }); if (G.st === 'buy') g.act(1, { a: 'auc' }), g.act(0, { a: 'pass' }), g.act(1, { a: 'pass' }); g.act(1, { a: 'end' });
  g.env.dice.push(1, 2); g.act(0, { a: 'roll' }); eq(G.pl[0].jail, 2, 'failed jail roll 1');
  g.act(0, { a: 'end' }); g.env.dice.push(1, 2); g.act(1, { a: 'roll' }); if (G.st === 'buy') g.act(1, { a: 'auc' }), g.act(0, { a: 'pass' }), g.act(1, { a: 'pass' }); g.act(1, { a: 'end' });
  g.env.dice.push(1, 2); g.act(0, { a: 'roll' }); eq(G.pl[0].jail, 3, 'failed jail roll 2');
  g.act(0, { a: 'end' }); g.env.dice.push(1, 2); g.act(1, { a: 'roll' }); if (G.st === 'buy') g.act(1, { a: 'auc' }), g.act(0, { a: 'pass' }), g.act(1, { a: 'pass' }); g.act(1, { a: 'end' });
  const c = G.pl[0].cash; g.env.dice.push(2, 3); g.act(0, { a: 'roll' });
  eq([G.pl[0].jail, G.pl[0].cash <= c - 50, G.pl[0].pos], [0, true, 15], 'third failed roll pays $50 and moves');
  g.restore() }

// ---- auction ----
{ const g = game(3); const G = g.G;
  g.env.dice.push(1, 2); g.act(0, { a: 'roll' }); g.act(0, { a: 'auc' });
  eq(G.st, 'auction', 'auction started');
  g.act(1, { a: 'bid', v: 30 }); g.act(2, { a: 'bid', v: 20 });
  eq(G.auc.bid, 30, 'lower bid rejected');
  g.act(2, { a: 'bid', v: 40 }); g.act(0, { a: 'pass' }); g.act(1, { a: 'pass' });
  eq([G.o[3], G.pl[2].cash, G.st], [2, 1460, 'end'], 'highest bidder wins and pays');
  g.restore() }

// ---- trade ----
{ const g = game(); const G = g.G;
  G.o[1] = 0; G.o[3] = 1;
  g.act(0, { a: 'tr', to: 1, gc: 100, rc: 0, gp: [1], rp: [3] }); g.act(1, { a: 'tacc' });
  eq([G.o[1], G.o[3], G.pl[0].cash, G.pl[1].cash], [1, 0, 1400, 1600], 'trade swaps properties and cash');
  G.h[3] = 1; G.o[1] = 1;
  g.act(0, { a: 'tr', to: 1, gc: 0, rc: 0, gp: [3], rp: [] }); eq(G.tr, null, 'trade with buildings in set rejected');
  g.restore() }

// ---- bankruptcy ----
{ const g = game(3); const G = g.G;
  G.o[39] = 1; G.h[39] = 5; G.pl[0].cash = 100; G.o[1] = 0; G.pl[0].pos = 35;
  g.env.dice.push(1, 3); g.act(0, { a: 'roll' });
  eq([G.st, G.debt && G.debt.amt], ['debt', 2000], 'cannot pay hotel rent -> debt');
  g.act(0, { a: 'bk' });
  eq([G.pl[0].alive, G.o[1], G.pl[1].cash], [false, 1, 1600], 'bankrupt: assets to creditor');
  eq(G.ph, 'run', 'game continues with 2 players');
  g.restore() }

// ---- timer off: nothing happens on its own ----
{ const g = game(2, 0); const G = g.G;
  g.tick(10 * 60 * 1000); eq([G.st, G.ti, G.dl], ['roll', 0, 0], 'timer off: no auto actions');
  g.restore() }

// ---- timers ----
{ const g = game(3, 30); const G = g.G;
  eq(G.dl > 0, true, 'deadline set at start');
  g.env.dice.push(1, 2); g.tick(29000); eq(G.st, 'roll', 'not yet timed out');
  g.tick(1500); eq([G.pl[0].pos, G.st], [3, 'buy'], 'roll timeout auto-rolls');
  g.tick(31000); eq(G.st, 'auction', 'buy timeout -> auction');
  g.act(1, { a: 'bid', v: 10, b: 0 }); g.tick(14000); g.act(2, { a: 'bid', v: 20, b: 10 });
  g.tick(4000); eq(G.st, 'auction', 'late bid extends the auction clock (anti-sniping)');
  g.tick(1500); eq([G.o[3], G.st], [2, 'end'], 'auction clock runs out: leader wins');
  g.tick(31000); eq([G.ti, G.st], [1, 'roll'], 'end timeout -> next player');
  eq(G.pl[0].to, 3, 'three timeouts counted'); eq(G.pl[0].afk, true, 'AFK after 3 timeouts');
  g.act(0, { a: 'tr', to: 1, gc: 0, rc: 10, gp: [], rp: [] }); eq(G.pl[0].afk, false, 'any action clears AFK');
  g.tick(31000); eq(G.tr, null, 'trade offer expires');
  g.restore() }
{ const g = game(3, 30); const G = g.G;
  G.o[39] = 1; G.h[39] = 5; G.pl[0].cash = 100; G.pl[0].pos = 35;
  g.env.dice.push(1, 3); g.act(0, { a: 'roll' }); eq(G.st, 'debt', 'in debt');
  g.tick(60000); eq(G.st, 'debt', 'debt timer is longer (3x)');
  g.tick(31000); eq(G.pl[0].alive, false, 'debt timeout -> bankrupt');
  g.restore() }
{ const g = game(3, 30); const G = g.G;
  for (let k = 0; k < 3; k++) { g.env.dice.push(1, 2); g.tick(31000); if (G.st === 'buy') g.tick(31000); if (G.st === 'auction') g.tick(21000); g.tick(31000); g.tick(31000); g.tick(31000) }
  const afk = G.pl.findIndex(p => p.afk && p.id !== 'p0');
  eq(afk >= 0, true, 'a guest is AFK');
  g.act(afk === 1 ? 2 : 1, { a: 'kick', i: afk }); eq(G.pl[afk].alive, true, 'only the host can remove');
  g.mMsg('p0', { a: 'kick', i: afk }); eq(G.pl[afk].alive, false, 'host removes AFK player');
  g.restore() }

// ---- defaults reproduce the old rules ----
{ const g = game(2); const G = g.G;
  eq([G.cfg.cash, G.cfg.auc, G.cfg.jp, G.cfg.dgo, G.cfg.tl, G.cfg.timer], [1500, 1, 0, 0, 0, 0], 'default house rules');
  eq(G.pl.map(p => p.cash), [1500, 1500], 'default starting cash');
  G.pl[0].pos = 1; g.env.dice.push(1, 2); g.act(0, { a: 'roll' });
  eq([G.pl[0].pos, G.pl[0].cash, G.pot], [4, 1300, 0], 'income tax goes to the bank by default');
  g.act(0, { a: 'end' }); G.pl[1].pos = 15; g.env.dice.push(2, 3); g.act(1, { a: 'roll' });
  eq([G.pl[1].pos, G.pl[1].cash], [20, 1500], 'Free Parking pays nothing by default');
  g.act(1, { a: 'end' }); G.pl[0].pos = 37; g.env.dice.push(1, 2); g.act(0, { a: 'roll' });
  eq(G.pl[0].cash, 1500, 'landing on GO pays $200 by default');
  g.restore() }

// ---- house rules ----
{ const g = game(2, 0, { cash: 2000 }); eq(g.G.pl.map(p => p.cash), [2000, 2000], 'starting cash 2000'); g.restore() }
{ const g = game(2, 0, { jp: 1 }); const G = g.G;
  G.pl[0].pos = 1; g.env.dice.push(1, 2); g.act(0, { a: 'roll' });
  eq(G.pot, 200, 'jackpot: income tax goes to the pot');
  g.act(0, { a: 'end' }); G.pl[1].pos = 15; g.env.dice.push(2, 3); g.act(1, { a: 'roll' });
  eq([G.pl[1].cash, G.pot], [1700, 0], 'jackpot: Free Parking collects the pot');
  g.restore() }
{ const g = game(2, 0, { dgo: 1 }); const G = g.G;
  G.pl[0].pos = 37; g.env.dice.push(1, 2); g.act(0, { a: 'roll' });
  eq(G.pl[0].cash, 1900, 'double salary for landing exactly on GO');
  g.act(0, { a: 'end' }); G.pl[1].pos = 37; g.env.dice.push(2, 2); g.act(1, { a: 'roll' });
  eq(G.pl[1].cash, 1700, 'passing GO is still $200');
  g.restore() }
{ const g = game(2, 0, { auc: 0 }); const G = g.G;
  g.env.dice.push(1, 2); g.act(0, { a: 'roll' }); g.act(0, { a: 'auc' });
  eq([G.st, G.o[3], G.auc], ['end', -1, null], 'auctions off: declining leaves it unsold');
  g.restore() }
{ const g = game(2, 30, { auc: 0 }); const G = g.G;
  g.env.dice.push(1, 2); g.act(0, { a: 'roll' }); g.tick(31000);
  eq([G.st, G.o[3]], ['end', -1], 'auctions off: buy timeout declines');
  g.restore() }
{ const g = game(3, 0, { tl: 30 }); const G = g.G;
  G.o[39] = 2; G.h[39] = 1;
  g.tick(29 * 60000); eq(G.ph, 'run', 'time limit not reached');
  g.tick(61000); eq([G.ph, G.win], ['over', 'P2'], 'time limit: richest by net worth wins');
  const m = g.mBuild(); eq(m.end.rk[0], 2, 'ranking starts with the winner');
  eq(m.end.nw[2], 1500 + 400 + 200, 'net worth = cash + price + buildings');
  g.restore() }
{ const g = game(2); const G = g.G;
  G.o[39] = 1; G.mg[39] = 1; eq(g.mBuild().pl.length, 2, 'snapshot builds');
  g.act(0, { a: 'rx', e: 2 }); g.act(0, { a: 'rx', e: 3 });
  g.tick(1600); g.act(0, { a: 'rx', e: 4 });
  g.restore() }
{ const g = game(2); const G = g.G; let n = 0;
  const realPush = g.mPush; G.evs = [];
  g.act(1, { a: 'rx', e: 1 }); const a = G.pl[1].rxt; g.act(1, { a: 'rx', e: 1 });
  eq(G.pl[1].rxt, a, 'reactions rate-limited to one per 1.5 s');
  g.restore() }

// ---- Community Chest deck: max 2 copies of any card, power cards ----
{ const g = game(2); const n = {}; g.CCH.forEach(c => n[c[0]] = (n[c[0]] || 0) + 1);
  eq(Math.max(...Object.values(n)) <= 2, true, 'no card more than twice in Community Chest');
  eq(g.CCH.filter(c => c[1] === 'pw').map(c => c[2]).sort().join(','), 'hh,hh,pg,rw,rw', 'power cards: 2 waivers, 2 half houses, 1 grab');
  g.restore() }
{ const g = game(2); const G = g.G;  // rent waiver
  const i = g.CCH.findIndex(c => c[2] === 'rw'); G.dk.c = [i, ...G.dk.c.filter(x => x !== i)];
  g.env.dice.push(1, 1); g.act(0, { a: 'roll' });                     // lands on CC (2), keeps waiver, doubles
  eq(G.pl[0].pw.length, 1, 'waiver is kept by the player');
  eq(G.dk.c.includes(i), false, 'kept card leaves the deck');
  G.o[3] = 1; G.pl[0].pos = 1; g.env.dice.push(1, 1); g.act(0, { a: 'roll' });  // 1 -> Baltic (owned by P1)
  eq([G.st, G.wv && G.wv.amt], ['waive', 4], 'owing rent with a waiver asks first');
  g.act(0, { a: 'wvuse' });
  eq([G.pl[0].cash, G.pl[1].cash, G.pl[0].pw.length, G.dk.c.includes(i)], [1500, 1500, 0, true], 'waiver skips the rent and goes back to the deck');
  g.restore() }
{ const g = game(2); const G = g.G;  // waiver kept when paying, and on timeout
  G.pl[0].pw = [g.CCH.findIndex(c => c[2] === 'rw')]; G.o[3] = 1; G.pl[0].pos = 1;
  g.env.dice.push(1, 1); g.act(0, { a: 'roll' }); g.act(0, { a: 'wvpay' });
  eq([G.pl[0].cash, G.pl[1].cash], [1496, 1504], 'choosing to pay pays the rent');
  eq(G.pl[0].pw.length, 1, 'choosing to pay keeps the waiver');
  g.restore() }
{ const g = game(2); const G = g.G;  // half-price house
  G.o[1] = 0; G.o[3] = 0; G.pl[0].pw = [g.CCH.findIndex(c => c[2] === 'hh')];
  g.act(0, { a: 'build', s: 1, half: 1 }); eq([G.h[1], G.pl[0].cash, G.pl[0].pw.length], [1, 1475, 0], 'half-price house costs $25 and uses the card');
  g.act(0, { a: 'build', s: 3, half: 1 }); eq(G.h[3], 0, 'no card, no half price');
  g.restore() }
{ const g = game(3); const G = g.G;  // property grab
  G.o[39] = 1; G.o[37] = 1; G.h[37] = 0; G.o[1] = 2; G.o[3] = 2; G.h[3] = 1; G.pl[0].pw = [g.CCH.findIndex(c => c[2] === 'pg')];
  g.act(0, { a: 'grab', s: 1 }); eq(G.o[1], 2, 'cannot grab from a set with buildings');
  g.act(0, { a: 'grab', s: 39 }); eq([G.o[39], G.pl[0].pw.length], [0, 0], 'grab takes the property and uses the card');
  g.act(0, { a: 'grab', s: 37 }); eq(G.o[37], 1, 'only one grab per card');
  g.restore() }

// ---- savings account ----
{ const g = game(2); const G = g.G;
  G.pl[0].pos = 9; g.act(0, { a: 'dep', v: 400 });
  eq([G.pl[0].cash, G.pl[0].dep.a, G.pl[0].dep.at], [1100, 400, 9], 'deposit takes cash, remembers the tile');
  g.act(0, { a: 'dep', v: 100 }); eq(G.pl[0].dep.a, 400, 'one deposit at a time');
  g.act(0, { a: 'claim' }); eq(G.pl[0].cash, 1100, 'cannot claim before a full lap');
  g.mGo(0, 30); eq(G.pl[0].dep.ok, 0, 'not matured mid-lap');
  g.mGo(0, 5); eq(G.pl[0].dep.ok, 0, 'passing GO is not enough');
  g.mGo(0, 12); eq(G.pl[0].dep.ok, 1, 'matures when passing the deposit tile');
  const c = G.pl[0].cash; g.act(0, { a: 'claim' }); eq([G.pl[0].cash - c, G.pl[0].dep], [500, null], 'claim pays 25% interest');
  g.act(0, { a: 'dep', v: 200 }); g.act(0, { a: 'wd' }); eq(G.pl[0].dep, null, 'early withdrawal');
  eq(G.pl[0].cash, c + 500, 'early withdrawal returns the deposit without interest');
  g.restore() }
{ const g = game(2); const G = g.G;
  G.pl[0].pos = 9; g.act(0, { a: 'dep', v: 100 }); g.mGo(0, 9 + 0); eq(G.pl[0].dep.ok, 0, 'no move, no maturity');
  G.pl[0].pos = 3; g.mGo(0, 9); eq(G.pl[0].dep.ok, 1, 'landing exactly on the deposit tile also matures');
  g.restore() }
{ const g = game(3); const G = g.G;
  G.pl[0].pos = 35; G.pl[0].dep = { a: 300, at: 0, ok: 0 }; G.pl[0].cash = 10; G.o[39] = 1; G.h[39] = 5;
  eq(g.mBuild().end, null, 'snapshot ok');
  g.env.dice.push(1, 3); g.act(0, { a: 'roll' }); eq(G.st, 'debt', 'in debt with savings');
  g.act(0, { a: 'wd' }); eq([G.st, G.pl[0].dep], ['debt', null], 'withdraw savings while in debt');
  g.act(0, { a: 'bk' }); eq(G.pl[1].cash, 1500 + 310, 'bankrupt: cash incl. savings goes to the creditor');
  g.restore() }

// ================= new systems =================
// helper: make player pi's turn come round to "end" state
const endTurn = (g, i) => { g.G.ti = i; g.G.st = 'end'; g.act(i, { a: 'end' }) };
// play whole rounds without moving anyone: each player just ends the turn
const rounds = (g, n) => { for (let k = 0; k < n; k++) { const L = g.G.pl.map((p, i) => i).filter(i => g.G.pl[i].alive); L.forEach(i => endTurn(g, i)) } };

// ---- money pipeline: modifiers stack in order, never negative, every movement in the ledger ----
{ const g = game(2, 0, { mayor: 1 }); const G = g.G;
  G.o[39] = 1; G.my = { pi: 0, r1: 99, pw: ['rn', 'td', 'aa'], on: 1, prot: -1, eo: 0, u: {} };
  eq(g.mQuote('rent', 200, 0, 1, { s: 39 }), 150, 'Rent Negotiator: 25% off rent');
  G.pol.push({ k: 'rr', r1: 99, s: -1 });
  eq(g.mQuote('rent', 200, 0, 1, { s: 39 }), 120, 'stacking: Mayor power, then Rent Regulation (200*0.75*0.8)');
  eq(g.mQuote('rent', 200, 1, 0, { s: 39 }), 160, 'other players only get the city policy');
  eq(g.mQuote('tax', 200, 0, -1), 100, 'Tax Discount 50%');
  eq(g.mQuote('auction', 300, 0, -1), 240, 'Auction Advantage 20%');
  eq(g.mQuote('auction', 4000, 0, -1), 3500, 'Auction Advantage capped at $500');
  eq(g.mQuote('rent', -50, 1, 0, {}), 0, 'amounts never go negative');
  const n = G.lg.length; g.mTx(1, 0, 100, 'trade', { raw: 1 });
  eq([G.lg.length - n, G.lg[G.lg.length - 1].src, G.lg[G.lg.length - 1].a], [1, 'trade', 100], 'ledger entry with source and amount');
  const c = G.pl[0].cash; g.mTx(-1, 0, 50, 'ach', { raw: 1, key: 'k1' }); g.mTx(-1, 0, 50, 'ach', { raw: 1, key: 'k1' });
  eq(G.pl[0].cash, c + 50, 'idempotency key: paid once');
  eq(g.mTx(1, 0, 99999, 'trade', { raw: 1 }), false, 'cannot pay more than you have (checked payment)');
  g.restore() }

// ---- net worth ----
{ const g = game(2); const G = g.G;
  G.o[1] = 0; G.o[3] = 0; G.h[1] = 2; G.mg[3] = 1; G.pl[0].dep = { a: 100, at: 0, ok: 0 };
  const d = g.mDash(0);
  eq([d.pv, d.bv, d.liab, d.nw], [120, 100, 30, 1500 + 100 + 120 + 100 - 30], 'net worth = cash + savings + property + buildings - mortgages');
  g.restore() }

// ---- rounds ----
{ const g = game(3); const G = g.G;
  eq(G.round, 1, 'round 1 at start'); endTurn(g, 0); endTurn(g, 1); eq(G.round, 1, 'still round 1 mid-way');
  endTurn(g, 2); eq(G.round, 2, 'round ends when everyone has played');
  g.restore() }

// ---- Mayor election ----
{ const g = game(3, 0, { mayor: 1 }); const G = g.G;
  G.pl[0].cash = 900; G.pl[1].cash = 700; G.pl[2].cash = 1200;
  rounds(g, 3); eq([G.round, G.my && G.my.pi], [4, 1], 'after 3 rounds the poorest player is Mayor');
  eq(G.my.r1, 7, 'term lasts 3 rounds');
  g.act(1, { a: 'mpick', p: ['sal', 'sal', 'ef'] }); eq(G.my.on, 0, 'duplicate powers refused');
  g.act(1, { a: 'mpick', p: ['sal', 'ef'] }); eq(G.my.on, 0, 'two powers refused');
  g.act(0, { a: 'mpick', p: ['sal', 'ef', 'ld'] }); eq(G.my.on, 0, 'only the Mayor picks');
  g.act(1, { a: 'mpick', p: ['sal', 'ef', 'xx'] }); eq(G.my.on, 0, 'unknown power refused');
  g.act(1, { a: 'mpick', p: ['sal', 'ef', 'cd'] }); eq([G.my.on, G.my.pw], [1, ['sal', 'ef', 'cd']], '3 distinct powers locked');
  g.act(1, { a: 'mpick', p: ['td', 'ef', 'cd'] }); eq(G.my.pw[0], 'sal', 'locked for the whole term');
  const c = G.pl[1].cash; rounds(g, 1); eq(G.pl[1].cash, c + 300, "Mayor's salary at the start of the round");
  G.pl[1].cash = 400; G.ti = 1; G.st = 'roll'; g.act(1, { a: 'mef' }); g.act(1, { a: 'mef' });
  eq(G.pl[1].cash, 700, 'Emergency Fund: once a round');
  rounds(g, 2); eq(G.round, 7, 'round 7'); eq(G.my.pi !== 1, true, 'no second term in a row');
  eq(G.mh.length, 2, 'Mayor history kept');
  g.restore() }
{ const g = game(3, 0, { mayor: 1 }); const G = g.G;
  G.pl.forEach(p => p.cash = 1000); rounds(g, 3);
  eq(G.my.pi, 0, 'tie on net worth and cash: lowest turn order');
  g.mDrop('p0'); eq(G.my && G.my.pi, 1, 'Mayor leaves: next-lowest takes over');
  eq(G.my.r1, 7, 'replacement keeps the remaining term');
  g.restore() }

// ---- powers that change the rules ----
{ const g = game(2, 0, { mayor: 1 }); const G = g.G;
  G.my = { pi: 0, r1: 99, pw: ['ji', 'ld', 'ft'], on: 1, prot: -1, eo: 0, u: {} };
  G.pl[0].pos = 27; g.env.dice.push(1, 2); g.act(0, { a: 'roll' });
  eq(G.st, 'lucky', 'Lucky Dice: choose after the roll');
  g.env.dice.push(5, 6); g.act(0, { a: 'lre' }); eq(G.dc.b, [5, 6], 'reroll shown');
  g.act(0, { a: 'luse', i: 0 }); eq(G.pl[0].pos, 30, 'chose the first roll');
  eq([G.pl[0].jail, G.pl[0].pos], [0, 30], 'Jail Immunity: Go To Jail tile does nothing');
  endTurn(g, 0); endTurn(g, 1);
  G.ti = 0; G.st = 'roll'; g.env.dice.push(2, 3); g.act(0, { a: 'roll' }); eq(G.st, 'lucky', 'new round: Lucky Dice again');
  g.act(0, { a: 'lkeep' }); eq(G.pl[0].pos, 35, 'kept roll lands on Short Line');
  g.act(0, { a: 'buy' }); g.act(0, { a: 'trav', s: 5 }); eq(G.pl[0].pos, 5, 'Free Travel between railroads');
  g.act(0, { a: 'buy' }); g.act(0, { a: 'trav', s: 15 }); eq(G.pl[0].pos, 5, 'travel once a turn');
  g.restore() }
{ const g = game(2, 0, { mayor: 1 }); const G = g.G;
  G.my = { pi: 1, r1: 99, pw: ['pp', 'cd', 'sal'], on: 1, prot: -1, eo: 0, u: {} };
  G.o[39] = 1; g.act(1, { a: 'mprot', s: 39 }); eq(G.my.prot, 39, 'Property Protection set');
  G.pl[0].pw = [g.CCH.findIndex(c => c[2] === 'pg')]; G.ti = 0; G.st = 'roll';
  g.act(0, { a: 'grab', s: 39 }); eq(G.o[39], 1, 'protected property cannot be grabbed');
  [1, 3].forEach(s => G.o[s] = 1); G.ti = 1; G.st = 'roll'; const c = G.pl[1].cash;
  g.act(1, { a: 'build', s: 1 }); eq(c - G.pl[1].cash, 25, 'Construction Discount: half price house');
  G.my.r1 = G.round + 1; G.my.pw = ['sal', 'cd', 'pp']; rounds(g, 1);
  eq(G.my === null || G.my.pi !== 1 || G.my.on === 0, true, 'powers end with the term');
  g.restore() }
{ const g = game(3, 0, { mayor: 1, mayx: 1 }); const G = g.G;
  G.my = { pi: 0, r1: 99, pw: ['sal', 'cd', 'td'], on: 1, prot: -1, eo: 0, u: {} };
  G.ti = 0; G.st = 'roll'; const c1 = G.pl[1].cash;
  g.act(0, { a: 'mfine', t: 1 }); g.act(0, { a: 'mfine', t: 2 });
  eq([c1 - G.pl[1].cash, G.pl[2].cash], [200, 1500], "Mayor's Fine: one per round");
  g.act(0, { a: 'meo', k: 'rc', s: 7 }); eq(G.pol.length, 1, 'Executive Order starts a policy');
  g.act(0, { a: 'meo', k: 'gv' }); eq(G.pol.length, 1, 'Executive Order once a term');
  G.ti = 1; G.st = 'roll'; G.pl[1].pos = 4; g.env.dice.push(1, 2); const c2 = G.pl[1].cash; g.act(1, { a: 'roll' });
  eq(G.pl[1].cash - c2, 200, 'Road Construction pays the player landing on it');
  rounds(g, 3); eq(G.pol.length, 0, 'policy ends after its rounds');
  g.restore() }

// ---- auctions ----
{ const g = game(3, 0, { mayor: 1 }); const G = g.G;
  G.my = { pi: 2, r1: 99, pw: ['aa', 'sal', 'cd'], on: 1, prot: -1, eo: 0, u: {} };
  g.env.dice.push(1, 2); g.act(0, { a: 'roll' }); g.act(0, { a: 'auc' });
  g.act(1, { a: 'bid', v: 50, b: 0 }); g.act(2, { a: 'bid', v: 60, b: 0 });
  eq([G.auc.bid, G.auc.lead], [50, 1], 'stale bid (saw an old price) refused');
  g.act(2, { a: 'bid', v: 2000, b: 50 }); eq(G.auc.bid, 50, 'bid above cash refused');
  g.act(2, { a: 'bid', v: 100, b: 50 }); g.act(0, { a: 'pass' }); g.act(1, { a: 'pass' });
  eq([G.o[3], 1500 - G.pl[2].cash, G.pl[2].st.aw], [2, 80, 1], 'Mayor wins with 20% off; counted as an auction win');
  g.restore() }

// ---- achievements ----
{ const g = game(2, 0, { ach: 1 }); const G = g.G;
  g.env.dice.push(1, 2); g.act(0, { a: 'roll' }); g.act(0, { a: 'buy' });
  eq(G.pl[0].ach, ['first'], 'First Property unlocked');
  g.mAchChk(); g.mAchChk(); eq(G.pl[0].ach.filter(a => a === 'first').length, 1, 'never unlocked twice');
  [1, 3, 5, 6, 8, 9, 11, 12, 13, 14].forEach(s => G.o[s] = 0); const c = G.pl[0].cash;
  g.mAchChk(); g.mAchChk();
  eq([G.pl[0].ach.includes('tycoon'), G.pl[0].cash - c], [true, 100 + 50], 'Tycoon + Mogul rewards paid once each');
  G.round = 3; G.pl[1].cash = 100; g.mAchChk(); eq(G.pl[1].lowR, 3, 'low point recorded');
  G.round = 7; G.pl[1].cash = 3000; g.mAchChk(); eq(G.pl[1].ach.includes('comeback'), false, 'Comeback needs 5 rounds');
  G.round = 8; g.mAchChk(); eq(G.pl[1].ach.includes('comeback'), true, 'Comeback King');
  g.restore() }

// ---- statistics ----
{ const g = game(2); const G = g.G;
  G.o[39] = 1; G.pl[0].pos = 37; g.env.dice.push(1, 1); g.act(0, { a: 'roll' });
  const a = G.pl[0].st, b = G.pl[1].st;
  eq([a.rp, a.hr, b.rc, b.rcN], [50, 50, 50, 1], 'rent paid / highest rent / rent collected');
  g.restore() }

// ---- Mystery Properties ----
{ const g = game(2, 0, { myst: 1 }); const G = g.G;
  const S = Object.keys(G.mys).map(Number); eq(S.length, 4, '4 mystery properties');
  const snap = JSON.stringify(g.mBuild().mys); eq(S.every(s => !snap.includes(G.mys[s].t)), true, 'traits hidden in the snapshot');
  eq(JSON.stringify(g.mBuild()).includes('"seed"'), false, 'seed never sent');
  const s = S[0]; G.mys[s].t = 'gold'; G.pl[0].pos = (s + 37) % 40; g.env.dice.push(1, 2); g.act(0, { a: 'roll' }); g.act(0, { a: 'buy' });
  eq([G.mys[s].rv, g.mBuild().mys.find(x => x[0] === s)[1]], [1, 'gold'], 'revealed when bought');
  G.my = null; G.pol = [{ k: 'rr', r1: 99, s: -1 }];
  eq(g.mQuote('rent', 100, 1, 0, { s }), 240, 'trait multiplier first, then Rent Regulation (100*3*0.8)');
  g.restore() }

// ---- saved game from before these systems ----
{ const g = game(2); const G = g.G;
  delete G.my; delete G.lg; delete G.round; delete G.cfg.mayor; G.pl.forEach(p => { delete p.st; delete p.ach }); G.v = 1;
  g.mMigrate();
  eq([G.v, G.my, G.lg, G.round, G.cfg.mayor, !!G.pl[0].st, G.pl[0].ach], [2, null, [], 0, 1, true, []], 'old saved game gets safe defaults');
  g.restore() }

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
