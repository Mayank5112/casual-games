// Hub smoke test: MONOPOLY opens Mayank Enterprise; every other game still creates a room,
// takes players and starts, with no console errors. Runs against the local relay copy.
// usage: node tests/hub.mjs
import { chromium } from 'playwright';
import { serve } from './serve.mjs';

const SRV = await serve(8094), BASE = SRV.url.replace('/enterprise.html', '/');
let fail = 0;
const ok = (c, msg) => { console.log((c ? 'ok   ' : 'FAIL ') + msg); if (!c) fail++ };
const browser = await chromium.launch(), errors = [];
async function page(tag) {
  const pg = await (await browser.newContext({ viewport: { width: 1366, height: 768 } })).newPage();
  pg.on('console', m => { if (m.type() === 'error') errors.push(tag + ': ' + m.text()) });
  pg.on('pageerror', e => errors.push(tag + ': ' + e.message));
  pg.on('dialog', d => d.dismiss());
  await pg.goto(BASE); return pg;
}
try {
  const p = await page('menu');
  ok(await p.isVisible('#gM'), 'hub menu shows the MONOPOLY button');
  await p.click('#gM'); await p.waitForURL(/enterprise\.html/);
  ok(await p.isVisible('#create'), 'MONOPOLY opens Mayank Enterprise');
  await p.context().close();
  ok(!(await (await fetch(BASE)).text()).includes("g:'mono'"), 'old duplicate Monopoly code is gone');

  for (const [btn, g, n] of [['#gA', 'atlas', 2], ['#gT', 'ttt', 2], ['#gC', 'carrom', 2], ['#gB', 'bluff', 3]]) {
    const pages = [];
    for (let i = 0; i < n; i++) pages.push(await page(g + i));
    const [h, ...gs] = pages;
    await h.click(btn); await h.fill('#nm', 'Host'); await h.click('#create');
    await h.waitForFunction(() => /^[A-Z]{4}$/.test(document.getElementById('code').textContent));
    const code = await h.textContent('#code');
    for (const [k, x] of gs.entries()) { await x.fill('#nm', 'P' + k); await x.fill('#jc', code); await x.click('#join') }
    await h.waitForTimeout(1200);
    await h.click('#start').catch(() => {});
    await h.waitForTimeout(2500);
    const state = await gs[0].evaluate(() => ['menu', 'lobby', 'game', 'ttt', 'car', 'bluff'].filter(k => !document.getElementById(k).classList.contains('hide')));
    ok(!state.includes('menu') && !state.includes('lobby'), `${g}: room created, ${n} players joined, game started (${state.join(',')})`);
    for (const x of pages) await x.context().close();
  }
} catch (e) { ok(false, 'hub error: ' + e.message.split('\n')[0]) }
ok(!errors.length, 'no console errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
await browser.close(); SRV.close();
console.log(fail ? `\n${fail} failing` : '\nALL HUB CHECKS PASSED');
process.exit(fail ? 1 : 0);
