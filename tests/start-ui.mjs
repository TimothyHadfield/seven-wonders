// The first screen (a picture card per version, one Continue bar), headless iPhone WebKit + laptop Chrome.
//   node tests/start-ui.mjs [shotDir]     SITE_ROOT=<other checkout> tests that one; ONLY=phone|laptop runs one of them
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { join, extname, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = resolve(process.env.SITE_ROOT || join(dirname(fileURLToPath(import.meta.url)), '..')), SHOTS = process.argv[2];
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const pw = createRequire(join(homedir(), '.claude/tools/package.json'))('playwright');
const CARDS = { base: false, leaders: true };   // card -> the setup's Leaders switch
// js/online.js without the network: sessionStorage.room = 'lobby' | 'playing' brings a room back on resume(), 'gone' doesn't
const NET = `export const findPlayers = () => {};
export const createOnline = () => { const L = {}; let snap = null; const emit = () => (L.change || (() => {}))(snap);
  return { on: (k, f) => { L[k] = f; }, act: async () => ({ ok: true }), start: async () => ({ ok: true }), createRoom: async () => ({ ok: false, message: 'no' }), joinRoom: async () => ({ ok: false, message: 'no' }), setSeat: async () => ({ ok: true }), close: async () => {},
    leave: async () => { snap = { status: 'left', seats: [] }; emit(); },
    resume: async () => { const r = sessionStorage.room; if (r === 'gone') return false; const E = window.SWEngine, st = E.newGame({ ed: 1, n: 3, names: ['Ann', 'Bo', 'Cy'], bots: [null, null, null], sides: 'A', seed: 5 });
      snap = { status: r, code: '42', isHost: true, mySeat: 0, options: { ed: 1, level: 'easy' }, pub: r === 'playing' ? E.view(st, 0) : null, seats: ['Ann', 'Bo', 'Cy'].map((n) => ({ kind: 'human', name: n, online: true })) };
      emit(); return true; } }; };`;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };

for (const [name, engine, viewport] of [['phone', 'webkit', { width: 393, height: 659 }], ['laptop', 'chromium', { width: 1280, height: 800 }]]) {
  if (process.env.ONLY && process.env.ONLY !== name) continue;
  test(name, { timeout: 240000 }, async (t) => {
    const srv = http.createServer(async (q, r) => {
      const p = decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html');
      if (p === '/js/online.js') { r.writeHead(200, { 'content-type': 'text/javascript' }); r.end(NET); return; }
      try { const b = await readFile(join(ROOT, p)); r.writeHead(200, { 'content-type': TYPES[extname(p)] || 'application/octet-stream' }); r.end(b); } catch { r.writeHead(404); r.end(); }
    });
    await new Promise((r) => srv.listen(0, '127.0.0.1', r));
    t.after(() => { srv.closeAllConnections(); srv.close(); });
    const browser = await pw[engine].launch(); t.after(() => browser.close());
    const ctx = await browser.newContext({ viewport, serviceWorkers: 'block', reducedMotion: 'reduce', ...(name === 'phone' ? { hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : {}) });
    await ctx.route((u) => u.hostname !== '127.0.0.1', (r) => r.abort());
    const p = await ctx.newPage(), errs = [], URL0 = `http://127.0.0.1:${srv.address().port}/`;
    p.setDefaultTimeout(6000); p.on('pageerror', (e) => errs.push(e.message));
    const wait = (ms) => p.waitForTimeout(ms);
    const shot = async (n) => { if (SHOTS) await p.screenshot({ path: join(SHOTS, `${n}-${name}.png`) }); };
    const calm = async () => { const no = p.getByText('No thanks', { exact: true }); if (await no.isVisible().catch(() => false)) { await no.click(); await wait(200); } };
    const open = async (h = '') => { await p.goto('about:blank'); await p.goto(URL0 + h); await p.waitForFunction(() => window.SWApp); await wait(900); await calm(); };
    const cards = () => p.locator('[data-st-card]:visible').count();
    const saved = () => p.evaluate(() => { const g = JSON.parse(localStorage['sevenwonders:v1'] || '{}').game; return g ? { gid: g.gid, lead: !!g.init.leaders, n: g.acts.length } : null; });
    const games = () => p.evaluate(() => Profile.stats().games);
    const inGame = () => p.locator('#game').isVisible();
    const leaders = () => p.locator('#v-play [data-sw="leaders"]').isChecked();
    const back = async () => { await p.goBack({ waitUntil: 'commit' }).catch(() => {}); await wait(400); };
    const tab = async (k) => { await p.click(`#tabs [data-tab=${k}]`); await wait(200); };
    const yes = '.confirm-back [data-c="yes"]', no = '.confirm-back [data-c="no"]', asks = () => p.locator('.confirm-back').count();
    const move = () => p.evaluate(() => { const v = SWApp.table.view(); if (v.phase === 'side') SWApp.act({ t: 'side', side: 'A' }); const w = SWApp.table.view(); SWApp.act({ t: w.phase === 'ldraft' ? 'lkeep' : w.phase === 'recruit' ? 'lsell' : 'sell', i: 0 }); });

    await t.test('opening the site for the first time shows the two cards on one screen', async () => {
      await open(); assert.equal(await cards(), 2); assert.equal(await saved(), null);
      const s = await p.evaluate(() => { const e = document.querySelector('#start'), nav = document.querySelector('#tabs').getBoundingClientRect(), foot = document.querySelector('.st-foot').getBoundingClientRect().bottom; return { scroll: e.scrollHeight - e.clientHeight, page: document.documentElement.scrollWidth - innerWidth, foot, bar: nav.top > 100 ? nav.top : innerHeight, low: Math.min(...[...document.querySelectorAll('.st-card')].map((c) => c.offsetHeight)), wide: Math.min(...[...document.querySelectorAll('.st-card')].map((c) => c.offsetWidth)) }; });
      assert.ok(s.scroll <= 0 && s.page <= 0 && s.foot <= s.bar && s.low >= (name === 'phone' ? 180 : 400) && s.wide >= (name === 'phone' ? 360 : 500), JSON.stringify(s));
      assert.equal(await p.locator('[data-st-go]').count(), 0, 'nothing to continue yet');
      assert.equal(await p.locator('a[href="../"]:visible').count(), 1, 'the Hub icon');
    });
    for (const id of Object.keys(CARDS)) await t.test(`${id}: its card opens the setup with that choice; back leads to the cards`, async () => {
      await p.click(`[data-st-card="${id}"]`); await p.waitForSelector('[data-start]'); assert.equal(await leaders(), CARDS[id]); assert.equal(await cards(), 0);
      assert.ok(await p.evaluate(() => { const e = document.querySelector('.setup.home'); return e.scrollHeight <= e.clientHeight + 1 && document.documentElement.scrollWidth <= innerWidth; }), 'the setup fits');
      if (id === 'leaders') { await p.reload(); await p.waitForSelector('[data-start]'); await wait(500); assert.equal(await leaders(), true, 'reloaded in the setup'); await shot('setup'); await back(); }
      else { await p.click('.st-back:visible'); await wait(300); }
      assert.equal(await cards(), 2);
    });
    await t.test('a card changes only its expansion; the switch in the setup still does too', async () => {
      const set = () => p.evaluate(() => { const s = { ...SWApp.store.settings }; delete s.leaders; return JSON.stringify(s); });
      await p.evaluate(() => Object.assign(SWApp.store.settings, { n: 6, ed: 2, sides: 'B', level: 'easy', wonder: 'gizah' })); const was = await set();
      await p.click('[data-st-card="leaders"]'); await back(); await p.click('[data-st-card="base"]'); assert.equal(await set(), was); assert.match(await p.locator('#v-play').innerText(), /2nd edition/);
      await p.click('#v-play .switch'); assert.equal(await leaders(), true); await p.click('#v-play .switch'); assert.equal(await leaders(), false);
      await p.evaluate(() => Object.assign(SWApp.store.settings, { n: 3, ed: 1, sides: 'A', wonder: '' })); await back(); assert.equal(await cards(), 2);
    });
    await t.test('"?" shows the rules and doesn’t choose that card', async () => {
      for (const id of Object.keys(CARDS)) { await p.click(`[data-st-rules="${id}"]`); await p.waitForSelector('.coach-rules'); await wait(300); if (id === 'leaders') await shot('help'); await back(); assert.equal(await p.locator('.coach-rules').count(), 0); assert.equal(await cards(), 2); }
    });
    let g = null;
    await t.test('a game started from a card survives a reload in the middle; Back stays in it', async () => {
      await p.click('[data-st-card="leaders"]'); await p.click('[data-start]'); await wait(500); assert.ok(await inGame());
      await move(); await wait(900); g = await saved(); assert.equal(g.lead, true); assert.ok(g.n >= 1, JSON.stringify(g));
      await p.reload(); await p.waitForFunction(() => window.SWApp); await wait(600);
      assert.ok(await inGame(), 'straight back in the game'); assert.equal(await cards(), 0); assert.deepEqual(await saved(), g);
      await back(); assert.ok(await inGame(), 'Back mid-game stays in the game, as before'); await back(); assert.ok(await inGame());
    });
    await t.test('Play tapped in the game shows the cards with Continue', async () => {
      await tab('play'); assert.equal(await cards(), 2); await shot('continue');
      assert.match(await p.locator('[data-st-go]').innerText(), /Continue\s+Leaders · 3 players · Leaders draft/); assert.equal(await p.locator('.st-on-now').count(), 1);
      await p.click('[data-st-go]'); await wait(300); assert.ok(await inGame()); assert.deepEqual(await saved(), g);
      await tab('score'); await tab('play'); assert.ok(await inGame(), 'from another section: the game');
    });
    await t.test('opening the site again shows the cards with Continue', async () => {
      await open(); assert.equal(await cards(), 2); await p.click('[data-st-go]'); await wait(300); assert.ok(await inGame()); assert.deepEqual(await saved(), g); await back(); assert.ok(await inGame(), 'Back mid-game');
    });
    await t.test('a card with a game saved keeps it; Deal asks first; no keeps it, yes counts the loss once', async () => {
      for (let i = 0; i < 12 && (await p.evaluate(() => SWApp.table.view().phase)) !== 'pick'; i++) { await move(); await wait(300); }
      await move(); await wait(600); g = await saved(); const n = await games();
      await tab('play'); await p.click('[data-st-card="base"]'); await back(); assert.equal(await cards(), 2); assert.deepEqual(await saved(), g);
      await p.click('[data-st-link="daily"]'); await p.waitForSelector(yes); assert.match(await p.locator('.confirm-back').innerText(), /counts as a loss/); await shot('asks'); await p.click(no); await wait(300); assert.equal(await cards(), 2, 'Daily: no stays on the cards'); assert.deepEqual(await saved(), g);
      await p.click('[data-st-card="base"]'); await p.click('[data-start]'); await p.waitForSelector(yes); await wait(300); await back(); assert.equal(await asks(), 0, 'the phone’s Back = Cancel'); assert.equal(await p.locator('[data-start]').count(), 1, 'still in the setup'); assert.deepEqual(await saved(), g);
      await p.click('[data-start]'); await p.waitForSelector(yes); await p.click(no); await wait(300); assert.deepEqual(await saved(), g); assert.equal(await games(), n);
      await p.click('[data-start]'); await p.click(yes); await wait(500);
      assert.ok(await inGame()); const s = await saved(); assert.equal(s.lead, false); assert.notEqual(s.gid, g.gid); assert.equal(await games(), n + 1);
      await move(); await wait(600); g = await saved(); await tab('play'); assert.match(await p.locator('[data-st-go]').innerText(), /Base game · 3 players · Age I, turn 2/);
    });
    await t.test('Play online, Daily and My stats from the cards', async () => {
      await p.click('[data-st-link="stats"]'); await p.waitForSelector('.pf-panel'); await wait(300); await back(); assert.equal(await p.locator('.pf-panel').count(), 0); assert.equal(await cards(), 2);
      await p.click('[data-st-link="stats"]'); await p.waitForSelector('.pf-panel'); await wait(300); await p.keyboard.press('Escape'); await p.evaluate(() => Profile.isOpen() && Profile.closePanel()); await p.click('[data-st-link="daily"]'); await p.waitForSelector(yes); await p.click(no); await wait(300); assert.equal(await cards(), 2, 'the Daily right after closing My stats');
      await p.click('[data-st-link="online"]'); await wait(400); assert.ok(await p.locator('#on-code').isVisible()); await shot('online'); await back(); assert.equal(await cards(), 2); assert.deepEqual(await saved(), g);
      await p.click('[data-st-link="online"]'); await wait(400); await p.click('[data-on="back"]'); await wait(400); assert.equal(await cards(), 2);
      await p.click('[data-st-link="daily"]'); await p.click(yes); await wait(500); assert.ok(await inGame()); await move(); await wait(600); await tab('play'); assert.match(await p.locator('[data-st-go]').innerText(), /Daily · /); g = await saved();
      await p.click('[data-st-link="daily"]'); await wait(400); assert.equal(await asks(), 0); assert.ok(await inGame(), 'today’s Daily goes on'); assert.deepEqual(await saved(), g);
    });
    await t.test('straight in: #play, a section, an online game, a room still waiting; a room that is gone leads to the cards', async () => {
      const room = (r) => p.evaluate((r) => { sessionStorage.room = r; SWApp.store.online = true; const s = JSON.parse(localStorage['sevenwonders:v1']); s.online = true; localStorage['sevenwonders:v1'] = JSON.stringify(s); }, r);
      await open('#play'); assert.ok(await inGame()); assert.equal(await cards(), 0); await open('#odds'); assert.ok(await p.locator('#v-odds').isVisible()); await open('#play');
      await room('playing'); await open(); assert.equal(await cards(), 0); assert.ok(await inGame()); assert.equal(await p.evaluate(() => !!SWApp.table.online), true);
      await tab('play'); assert.equal(await cards(), 0, 'Play tapped in an online game'); await back(); assert.ok(await inGame());
      await room('lobby'); await open(); assert.equal(await cards(), 0); assert.equal(await p.locator('.code-big').innerText(), '42');
      await p.click('[data-on="back"]'); await p.click(yes); await wait(500); assert.equal(await cards(), 2, 'left the lobby'); assert.deepEqual(await saved(), g);
      await room('gone'); await open(); assert.equal(await cards(), 2); await p.click('[data-st-card="base"]'); await p.waitForSelector('[data-start]'); assert.equal(await leaders(), false); assert.deepEqual(await saved(), g);
    });
    await t.test('no page errors', () => assert.deepEqual(errs, []));
  });
}
