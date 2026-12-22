'use strict';
/* Mayank Enterprise game server: runs the rules for every room and streams the state to players.
   No dependencies; Node 12+.  nginx: /e-api/ -> http://127.0.0.1:8003/api/
   GET  /api/stream?create=1&name=&av=     new room (you own it)
   GET  /api/stream?room=CODE&name=&av=    join a room in the lobby
   GET  /api/stream?room=CODE&tok=TOKEN    take your seat back after a reload or a drop
   POST /api/act?room=CODE&tok=TOKEN       {a:'roll', q:<sequence number>, ...}
   GET  /api/ledger?room=CODE&tok=TOKEN    every money movement of the game
   GET  /api/rooms                         public rooms waiting in the lobby
   GET  /api/busy                          rooms with a game in progress (deploys wait for 0) */
const http = require('http'), fs = require('fs'), path = require('path'), vm = require('vm'), crypto = require('crypto');
const PORT = +process.env.PORT || 8003;
const DATA = process.env.DATA || path.join(__dirname, 'rooms.json');
const SRC = process.env.SRC || path.join(__dirname, '..', 'src');
const TEST = process.env.ENGINE_TEST === '1';
const MAXROOMS = 30, GRACE_LOBBY = 30e3, GRACE_RUN = 120e3, OFF_AFTER = 3e3, IDLE = 30 * 60e3;

/* the rules run in one sandbox; G is switched to the room being handled */
const ctx = { console, Date, Math, setTimeout, clearTimeout };
vm.createContext(ctx);
[path.join(SRC, 'data.js'), path.join(SRC, 'rules.js'), path.join(__dirname, 'engine.js')]
  .forEach(f => vm.runInContext(fs.readFileSync(f, 'utf8'), ctx, { filename: f }));

const log = o => console.log(JSON.stringify(Object.assign({ at: new Date().toISOString() }, o)));
const rooms = {};   // code -> {code, G, seats: {id: {tok, res, offT, gone}}, last}
let cur = null;     // room being handled (for KICK)

function run(r, fn) {
  cur = r; ctx.G = r.G;
  let out;
  try { out = fn(); } catch (e) { log({ t: 'error', room: r.code, e: String(e && e.stack || e) }); }
  r.G = ctx.G; cur = null;
  return out;
}
function push(r) {
  run(r, () => { ctx.OUT = m => { const s = 'data: ' + JSON.stringify(m) + '\n\n'; for (const id in r.seats) { const x = r.seats[id]; if (x.res) x.res.write(s); } }; ctx.mPush(); });
  save();
}
ctx.KICK = id => {
  const r = cur, x = r && r.seats[id]; if (!x) return;
  if (x.res) { x.res.write('data: ' + JSON.stringify({ ev: 'kicked' }) + '\n\n'); x.res.end(); }
  clearTimeout(x.offT); delete r.seats[id];
};

/* ----- persistence: games survive a server restart ----- */
let saveT = null;
function save() {
  if (saveT) return;
  saveT = setTimeout(() => {
    saveT = null;
    const o = {};
    for (const c in rooms) { const r = rooms[c], seats = {}; for (const id in r.seats) seats[id] = r.seats[id].tok; o[c] = { G: r.G, seats }; }
    try { fs.writeFileSync(DATA + '.tmp', JSON.stringify(o)); fs.renameSync(DATA + '.tmp', DATA); } catch (e) { log({ t: 'save-failed', e: String(e) }); }
  }, 1000);
}
function load() {
  let o; try { o = JSON.parse(fs.readFileSync(DATA, 'utf8')); } catch (e) { return; }
  for (const c in o) {
    const r = rooms[c] = { code: c, G: o[c].G, seats: {}, seen: Date.now() };
    // clocks restart fresh: nobody times out because of the downtime
    run(r, () => { const G = ctx.G; ctx.mMigrate(); G.pl.forEach(p => { if (!p.gone) p.off = true; }); G.sig = ''; if (G.auc) G.auc.end = Date.now() + vm.runInContext('AUC_MS', ctx); if (G.tr && G.tr.dl) G.tr.dl = Date.now() + G.cfg.timer * 1000; });
    for (const id in o[c].seats) { r.seats[id] = { tok: o[c].seats[id], res: null }; expireLater(r, id); }
  }
  log({ t: 'loaded', rooms: Object.keys(rooms).length });
}

/* ----- seats ----- */
const newId = () => crypto.randomBytes(6).toString('hex');
const cleanName = s => String(s || '').replace(/[^\p{L}\p{N} ]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 12) || 'Player';
function newCode() { let c; do { c = ''; for (let i = 0; i < 4; i++) c += String.fromCharCode(65 + crypto.randomBytes(1)[0] % 26); } while (rooms[c]); return c; }
function expireLater(r, id) {
  const x = r.seats[id]; if (!x) return;
  clearTimeout(x.offT);
  x.offT = setTimeout(() => {
    if (!rooms[r.code] || r.seats[id] !== x || x.res) return;
    delete r.seats[id];
    run(r, () => ctx.mDrop(id)); log({ t: 'seat-expired', room: r.code, id });
    push(r); cleanup(r);
  }, r.G.ph === 'lobby' ? GRACE_LOBBY : GRACE_RUN);
}
function cleanup(r) {
  if (!Object.keys(r.seats).length) { delete rooms[r.code]; log({ t: 'room-closed', room: r.code }); save(); }
}
function attach(r, id, res, req) {
  const x = r.seats[id];
  if (x.res && x.res !== res) { try { x.res.end(); } catch (e) {} }
  x.res = res; clearTimeout(x.offT); r.seen = Date.now();
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', 'X-Accel-Buffering': 'no' });
  res.write('data: ' + JSON.stringify({ hello: { room: r.code, id, tok: x.tok } }) + '\n\n');
  const ping = setInterval(() => res.write(': ping\n\n'), 15000);
  req.on('close', () => {
    clearInterval(ping);
    if (x.res !== res) return;
    x.res = null;
    setTimeout(() => { if (r.seats[id] === x && !x.res) { run(r, () => ctx.mOff(id, true)); push(r); } }, OFF_AFTER);
    expireLater(r, id);
  });
}

/* ----- http ----- */
function json(res, code, o) { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); }
function sseErr(res, msg) { res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' }); res.end('data: ' + JSON.stringify({ err: msg }) + '\n\n'); }
function body(req, max) {
  return new Promise((ok, no) => { let b = ''; req.on('data', d => { b += d; if (b.length > max) { no(new Error('too big')); req.destroy(); } }); req.on('end', () => ok(b)); req.on('error', no); });
}
function seatOf(r, tok) { for (const id in r.seats) if (tok && r.seats[id].tok === tok) return id; return null; }

const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x'), q = k => u.searchParams.get(k) || '';
  try {
    if (u.pathname === '/api/stream' && req.method === 'GET') {
      if (q('create')) {
        if (Object.keys(rooms).length >= MAXROOMS) return sseErr(res, 'Server is full, try again later');
        const code = newCode(), id = newId(), r = rooms[code] = { code, G: null, seats: {}, seen: Date.now() };
        r.seats[id] = { tok: newId() + newId(), res: null };
        run(r, () => ctx.mInit(id, cleanName(q('name')), +q('av')));
        log({ t: 'room-created', room: code, id });
        attach(r, id, res, req); return push(r);
      }
      const r = rooms[q('room').toUpperCase()];
      if (!r) return sseErr(res, q('tok') ? 'Seat expired' : 'Room not found');
      if (q('tok')) {
        const id = seatOf(r, q('tok')); if (!id) return sseErr(res, 'Seat expired');
        attach(r, id, res, req); run(r, () => ctx.mOff(id, false)); log({ t: 'seat-back', room: r.code, id }); return push(r);
      }
      if (r.G.ph !== 'lobby') return sseErr(res, 'That game has already started');
      if (r.G.pl.length >= 6) return sseErr(res, 'Room is full');
      const id = newId(); r.seats[id] = { tok: newId() + newId(), res: null };
      run(r, () => ctx.mAdd(id, cleanName(q('name')), +q('av')));
      log({ t: 'join', room: r.code, id }); attach(r, id, res, req); return push(r);
    }
    if (u.pathname === '/api/act' && req.method === 'POST') {
      const r = rooms[q('room').toUpperCase()], id = r && seatOf(r, q('tok'));
      if (!id) return json(res, 403, { err: 'Not in this room' });
      let o; try { o = JSON.parse(await body(req, 4096)); } catch (e) { return json(res, 400, { err: 'Bad request' }); }
      const x = r.seats[id], now = Date.now(); r.seen = now;
      x.hits = (x.hits || []).filter(t => now - t < 1000); x.hits.push(now);
      if (x.hits.length > 30) return json(res, 429, { err: 'Slow down' });
      if (o && o.a === 'bye') {
        if (x.res) x.res.end(); clearTimeout(x.offT); delete r.seats[id];
        run(r, () => ctx.mDrop(id)); log({ t: 'leave', room: r.code, id }); push(r); cleanup(r); return json(res, 200, {});
      }
      run(r, () => ctx.mMsg(id, o)); push(r);
      return json(res, 200, {});
    }
    if (u.pathname === '/api/ledger') {
      const r = rooms[q('room').toUpperCase()], id = r && seatOf(r, q('tok'));
      if (!id) return json(res, 403, { err: 'Not in this room' });
      return json(res, 200, r.G.lg || []);
    }
    if (u.pathname === '/api/rooms') {
      const L = []; for (const c in rooms) { const G = rooms[c].G; if (G.ph === 'lobby' && !G.cfg.priv && G.pl.length < 6) L.push({ c, h: G.pl[0] ? G.pl[0].name : '', n: G.pl.length, m: 6, g: 'tycoon' }); }
      return json(res, 200, L);
    }
    if (u.pathname === '/api/busy') {
      let n = 0; for (const c in rooms) if (rooms[c].G.ph === 'run' && Object.keys(rooms[c].seats).some(id => rooms[c].seats[id].res)) n++;
      return json(res, 200, { rooms: n });
    }
    if (TEST && u.pathname === '/api/_eval' && req.method === 'POST') {  // tests only: run code inside a room
      const r = rooms[q('room').toUpperCase()]; if (!r) return json(res, 404, {});
      const code = await body(req, 100000), out = run(r, () => vm.runInContext(code, ctx));
      push(r); return json(res, 200, { out: out === undefined ? null : out });
    }
    json(res, 404, { err: 'Not found' });
  } catch (e) { log({ t: 'error', e: String(e && e.stack || e) }); try { json(res, 500, { err: 'Server error' }); } catch (e2) {} }
});

/* clocks: auctions, turn timers, time limit; idle rooms are closed */
setInterval(() => {
  const now = Date.now();
  for (const c in rooms) {
    const r = rooms[c];
    if (r.G && r.G.ph === 'run' && run(r, () => ctx.mTick())) push(r);
    if (now - r.seen > IDLE && !Object.keys(r.seats).some(id => r.seats[id].res)) { delete rooms[c]; log({ t: 'room-idle-closed', room: c }); save(); }
  }
}, 250);

load();
server.listen(PORT, '127.0.0.1', () => log({ t: 'listening', port: PORT }));
