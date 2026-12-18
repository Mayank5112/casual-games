// Plain-Node tests for the Mayank Enterprise rules engine (no dependencies).
// usage: node tests/engine.test.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'enterprise', 'src');
const code = ['data.js', 'engine.js'].map(f => fs.readFileSync(path.join(SRC, f), 'utf8')).join('\n');

let pass = 0, fail = 0;
function eq(a, b, msg) { if (JSON.stringify(a) === JSON.stringify(b)) pass++; else { fail++; console.log('FAIL ' + msg + ': got ' + JSON.stringify(a) + ', want ' + JSON.stringify(b)) } }

// fresh engine instance; dice queue lets a test choose rolls; clock is controllable
function game(n = 2, timer = 0) {
  const env = { now: 1e9, dice: [], pushes: 0 };
  const realNow = Date.now, realRnd = Math.random;
  const api = new Function('env', `
    let G=null;const myId='p0',myName='P0',isHost=true;
    const document={getElementById:()=>null};
    function send(){} function mrender(){env.pushes++}
    const setInterval=()=>1;
    ${code}
    return {get G(){return G},mInit,mAdd,mStart,mMsg,mTick,mRent,mGo,mRoll,mJail,mBust,mSetCfg,mPush,mBuild,SQ};
  `)(env);
  Date.now = () => env.now;
  Math.random = () => env.dice.length ? (env.dice.shift() - 1) / 6 + 0.01 : realRnd();
  api.mInit();
  for (let i = 1; i < n; i++) api.mAdd('p' + i, 'P' + i);
  if (timer) api.mSetCfg('timer', timer);
  api.mStart();
  api.env = env;
  api.act = (i, o) => api.mMsg('p' + i, o);
  api.restore = () => { Date.now = realNow; Math.random = realRnd };
  api.tick = ms => { env.now += ms; api.mTick() };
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
  g.act(1, { a: 'bid', v: 10 }); g.tick(15000); g.act(2, { a: 'bid', v: 20 });
  g.tick(15000); eq(G.st, 'auction', 'bid resets the auction countdown');
  g.tick(6000); eq([G.o[3], G.st], [2, 'end'], 'auction timeout: leader wins');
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

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
