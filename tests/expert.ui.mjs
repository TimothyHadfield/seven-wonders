/* The Expert level in a real page, iPhone size in Safari's engine and laptop size in Chrome. Serves itself:
     node tests/expert.ui.mjs [shots folder]        (ONLY=phone or ONLY=laptop)
   1. setup and Settings: the choice fits, tables it can't play are off while it is chosen and the other way round
   2. a game: one worker, one question a pick, and the worker's real messages hold nothing hidden
   3. undo, another tab, quitting and reload while it thinks; the same answer in the page's worker as in node
   4. when it can't run the page says so, nobody plays for it, and no way out of that game is a loss
   5. a whole game without internet counts against "Expert", and Study replays it; the Daily and online rooms stay on Hard */
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { dirname, extname, join } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
const pw = createRequire(join(homedir(), '.claude/tools/package.json'))('playwright'), require = createRequire(import.meta.url);
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'), shots = process.argv[2];
const E = require('../js/engine.js'), B = require('../js/bots.js'), R = require('../js/expert-search.js'), X = require('../js/expert.js');
const SET = JSON.parse(await readFile(join(ROOT, 'tests/expert-moves.json'), 'utf8'));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
let down = false, noWorker = false;
const server = createServer(async (q, r) => {
  if (down) return q.socket.destroy();
  let p = decodeURIComponent(q.url.split('?')[0]).replace(/^\/game/, ''); if (p.endsWith('/')) p += 'index.html';
  if (noWorker && p.includes('expert-worker')) { r.writeHead(500); return r.end(); }
  try { const d = await readFile(join(ROOT, p)); r.writeHead(200, { 'Content-Type': TYPES[extname(p)] || 'application/octet-stream' }); r.end(d); } catch (e) { r.writeHead(404); r.end(); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const URL_ = `http://localhost:${server.address().port}/game/`;
let bad = 0;
const ok = (n, good, info) => { if (!good) bad++; console.log((good ? 'ok   ' : 'FAIL ') + n + (info === undefined ? '' : '  ' + JSON.stringify(info))); };
setTimeout(() => { console.log('FAIL out of time'); process.exit(3); }, 900000).unref();

// counts workers and keeps every message with the true game beside it; __slow holds answers back
const spy = () => {
  const Real = window.Worker; window.__asked = []; window.__made = 0; window.__killed = 0; window.__slow = 0;
  window.Worker = class extends Real {
    constructor(...a) { super(...a); if (/expert/.test(a[0])) window.__made++; }
    terminate() { window.__killed++; this.dead = true; return super.terminate(); }
    postMessage(m) { const g = window.SWApp && SWApp.store.game; window.__asked.push(JSON.parse(JSON.stringify({ m, st: m.q && g && g.state }))); return super.postMessage(m); }
    set onmessage(f) { super.onmessage = (e) => { const s = e.data && e.data.move ? window.__slow : 0; if (s) setTimeout(() => { if (!this.dead) f(e); }, s); else f(e); }; }
  };
};
// every name of a card in a message that its seat has no right to: checked against the true game
function secrets(m, st) {
  const q = m.q, s = q.seat, known = new Set(), out = [];
  st.players.forEach((p) => p.city.forEach((c) => known.add(c))); st.players[s].hand.forEach((c) => known.add(c)); q.memory.hands.forEach((h) => h.hand.forEach((c) => known.add(c))); if (st.phase === 'discard') E.discardChoices(st, s).forEach((c) => known.add(c)); if (q.memory.pile) q.memory.pile.ids.forEach((c) => known.add(c));
  if (JSON.stringify(q.hand) !== JSON.stringify(st.players[s].hand)) out.push('hand');
  const now = q.memory.hands[q.memory.hands.length - 1]; if (st.phase === 'pick' && (now.age !== st.age || now.turn !== st.turn || now.hand.join() !== st.players[s].hand.join())) out.push('memory');
  for (const t of JSON.stringify(m).match(/"[^"]+\|[123]"/g) || []) if (!known.has(JSON.parse(t))) out.push(t);
  for (const e of q.log) for (const v of e.moves) if (v.t !== 'build' && 'id' in v) out.push('sold card');
  const keys = (o) => Object.keys(o).sort().join(); if (keys(m) !== 'id,ms,q,seed,sent' || keys(q) !== 'age,ed,hand,log,memory,phase,pile,players,seat,turn') out.push(keys(m) + ' / ' + keys(q));
  if (q.players.some((p) => 'picked' in p || 'hand' in p || 'pick' in p) || /"(seed|decks|discard|picked)":/.test(JSON.stringify(q))) out.push('a secret field');
  return out;
}
for (const [name, engine, width, height] of [['phone', 'webkit', 393, 659], ['laptop', 'chromium', 1280, 800]]) {
  if (process.env.ONLY && process.env.ONLY !== name) continue;
  down = noWorker = false;
  const b = await pw[engine].launch(), errs = []; let c, p;
  const open = async () => {   // a new visitor
    c = await b.newContext({ viewport: { width, height }, hasTouch: name === 'phone' }); p = await c.newPage(); p.on('pageerror', (e) => errs.push(e.message)); p.setDefaultTimeout(30000);
    await c.addInitScript(spy); await c.addInitScript(() => { try { localStorage.setItem('coach-offer:seven-wonders-first-game', '1'); } catch (e) { /* blocked */ } });
    await p.goto(URL_); await boot(); await p.evaluate(() => navigator.serviceWorker.ready.then(() => 1));
  };
  const t = (s) => `${name}: ${s}`, shot = async (n) => { if (shots) { await p.waitForTimeout(500); await p.screenshot({ path: join(shots, `expert-${n}-${name}.png`) }); } };
  const until = (f, a) => p.waitForFunction(f, a, { timeout: 60000, polling: 40 }).catch(async (e) => { console.log('     waited in vain, the page:', JSON.stringify(await p.evaluate(() => { const g = window.SWApp && SWApp.store.game, v = g && SWApp.table && SWApp.table.view(); return { act: (document.querySelector('#game .act') || {}).textContent, view: v && [v.age, v.turn, v.phase, v.waiting, !!v.pick], log: g && g.state.log.length, wonder: v && v.players[0].wonder, stuck: g && g.stuck }; }))); throw e; }), boot = () => until(() => window.SWApp && document.querySelector('#v-' + SWApp.ui.tab).innerHTML);
  const st = () => p.evaluate(() => { const g = SWApp.store.game; return { game: !!g, gid: g && g.gid, level: g && g.level, stuck: !!(g && g.stuck), turns: g && g.state.log.length, phase: g && g.state.phase, acts: g && g.acts.length, mine: g && g.acts.filter((a) => a.s === undefined).length, act: (document.querySelector('#game .act') || {}).textContent, made: window.__made, killed: window.__killed, asked: window.__asked.filter((q) => q.m.q).length, losses: window.Profile.stats().losses, games: window.Profile.log().length, open: !!window.Profile.openGame('g') }; });
  const mine = () => p.evaluate(() => { const v = SWApp.table.view(); if (v.phase === 'side') return SWApp.act({ t: 'side', side: 'B' }); if (v.phase === 'discard') return SWApp.act({ t: 'discard', id: v.discardPile[0] }); const h = SWBots.rank(v, 0, v.hand)[0]; return SWApp.act(h.a); });
  const myTurn = () => until(() => { const v = SWApp.table && SWApp.table.view(); return !v || v.phase === 'over' || (v.waiting.includes(0) && !v.pick); });
  const settled = () => until(() => { const v = SWApp.table.view(); return v.phase === 'over' || v.waiting.join() === '0'; });   // all Experts have picked, only I am left
  const tab = (x) => p.click(`#tabs button[data-tab="${x}"]`), deal = (o) => p.evaluate((o) => SWApp.startGame(o), o || { level: 'expert', n: 4, seed: 11 });
  const fits = (q) => p.evaluate((q) => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll(q)].every((x) => x.scrollWidth <= x.clientWidth + 1 && x.getBoundingClientRect().right <= innerWidth), q);
  const off = () => p.evaluate(() => ({ n: [...document.querySelectorAll('[data-set="n"] button')].filter((x) => x.disabled).map((x) => x.dataset.v).join(), level: [...document.querySelectorAll('[data-set="level"] button')].filter((x) => x.disabled).map((x) => x.dataset.v).join(), on: (document.querySelector('[data-set="level"] [aria-pressed="true"]') || { dataset: {} }).dataset.v, note: (document.querySelector('.setup').textContent.match(/Expert(:| doesn’t play with)/g) || []).length }));
  await open();

  // 1. setup and Settings
  ok(t('no worker before it is needed'), (await st()).made === 0);
  await p.click('[data-set="level"] [data-v="expert"]'); let o = await off(); ok(t('Expert chosen: every table stays open, no extra line'), o.on === 'expert' && o.n === '' && o.level === '' && o.note === 0, o);
  const sight = () => p.evaluate(() => { const r = document.querySelector('[data-start]').getBoundingClientRect(); return r.bottom <= innerHeight; });
  ok(t('the setup screen fits, Deal is in sight'), await fits('.setup .seg button') && await sight()); await shot('setup');
  if (name === 'phone') { await p.setViewportSize({ width: 320, height: 568 }); ok('320 wide: the levels fit', await fits('.setup .seg button')); await shot('setup-320'); await p.setViewportSize({ width, height }); }
  await tab('settings'); const set = () => p.evaluate(() => ({ ed: [...document.querySelectorAll('[data-ed] button')].filter((x) => x.disabled).map((x) => x.dataset.v).join(), leaders: document.querySelector('[data-sw="leaders"]').disabled, notes: (document.querySelector('#v-settings').textContent.match(/Expert(:| doesn’t play with)/g) || []).length }));
  o = await set(); ok(t('Settings: only Leaders is off while it is chosen, with one line why'), o.ed === '' && o.leaders && o.notes === 1, o); await p.evaluate(() => document.querySelector('[data-sw="leaders"]').scrollIntoView({ block: 'center' })); await shot('settings'); await tab('play');
  await p.click('[data-set="level"] [data-v="hard"]'); await tab('settings'); await p.evaluate(() => document.querySelector('[data-sw="leaders"]').click()); await tab('play'); o = await off(); ok(t('Leaders on: Expert can\'t be chosen, one line why, Deal still in sight'), o.level === 'expert' && o.n === '' && o.note === 1 && await sight(), o); await shot('leaders'); await tab('settings'); await p.evaluate(() => document.querySelector('[data-sw="leaders"]').click()); await tab('play');
  // the one list (js/expert.js OPEN) closes tables everywhere
  await p.evaluate(() => { window.__was = [SWExpert.OPEN[1], SWExpert.OPEN[2]]; SWExpert.OPEN[1] = [3, 4]; SWExpert.OPEN[2] = []; }); await p.click('[data-set="level"] [data-v="expert"]'); o = await off(); await tab('settings'); const o2 = await set(); await tab('play'); ok(t('a shorter list switches 5-7 players and the 2nd edition off'), o.n === '5,6,7' && o.note === 1 && o2.ed === '2' && o2.notes === 2, { o, o2 }); await p.evaluate(() => { [SWExpert.OPEN[1], SWExpert.OPEN[2]] = window.__was; SWApp.store.settings.level = 'hard'; }); await tab('odds'); await tab('play'); await p.click('[data-set="level"] [data-v="expert"]');

  // 2. a game, started with the button
  if (process.env.WONDER) await p.evaluate((w) => { const s = SWApp.store.settings; s.wonder = w; s.sides = 'B'; }, process.env.WONDER);   // a wonder with a turn of its own
  await p.click('[data-start]'); await until(() => SWApp.store.game && SWApp.store.game.level === 'expert');
  await p.evaluate(() => { let last = performance.now(); window.__gap = 0; setInterval(() => { const n = performance.now(); window.__gap = Math.max(window.__gap, n - last); last = n; }, 10); });
  await settled(); let z = await st(); ok(t('all Experts have picked while I am still choosing'), z.turns === 0 && z.asked === 3 && z.made === 1, { asked: z.asked }); await shot('game'); await p.evaluate(() => { window.__gap = 0; });   // a screenshot stops the page too
  for (let i = 0; i < 20 && (await st()).turns < 8; i++) { await myTurn(); await mine(); } await settled(); z = await st();
  let msgs = await p.evaluate(() => window.__asked.filter((q) => q.m.q)); const found = msgs.flatMap((x) => secrets(x.m, x.st));
  const own = await p.evaluate(() => SWApp.store.game.acts.filter((a) => a.s !== undefined && a.t !== 'side').length), once = new Set(msgs.map((x) => [x.m.q.age, x.m.q.turn, x.m.q.phase, x.m.q.seat].join())).size;
  ok(t('one question a pick, one worker'), z.turns >= 8 && once === msgs.length && own === msgs.length && z.made === 1, { asked: msgs.length, different: once, picks: own, workers: z.made, turns: z.turns });
  ok(t('the real messages to the worker hold nothing hidden'), found.length === 0 && msgs.length >= 24, { messages: msgs.length, found: found.slice(0, 5) });
  const leaks = [(m, s) => { m.q.players[0].hand = s.players[0].hand; }, (m, s) => { m.q.next = s.decks[3][0]; }, (m, s) => { m.q.log[0].moves[0] = { s: 0, t: 'sell', id: 'Altar|1' }; }, (m, s) => { m.q.hand = s.players[0].hand; }, (m) => { m.q.players[0].picked = true; }, (m, s) => { m.st = s.seed; }];
  const last = msgs[msgs.length - 1]; ok(t('planted leaks in those messages are noticed'), leaks.every((f) => { const m = JSON.parse(JSON.stringify(last.m)), before = JSON.stringify(m); f(m, last.st); return before !== JSON.stringify(m) && secrets(m, last.st).length > 0; }), leaks.length);
  ok(t('the thinking code is not in the page'), await p.evaluate(() => typeof window.SWExpertSearch === 'undefined')); console.log('     longest pause of the page', Math.round(await p.evaluate(() => window.__gap)), 'ms');
  const rows = SET.flatMap((g) => g.ask.map(([k, seat, seed, want]) => ({ q: X.question(g.init, g.acts.slice(0, k), seat), seed, want: JSON.stringify(want), at: g.init.ed + '/' + g.init.n })));
  const diff = await p.evaluate(async (rows) => { const w = new Worker('js/expert-worker.js?v=1'), d = []; for (let i = 0; i < rows.length; i++) { const a = await new Promise((f) => { w.onmessage = (e) => f(e.data); w.postMessage({ id: i, q: rows[i].q, seed: rows[i].seed, ms: 0 }); }); if (JSON.stringify(a.move) !== rows[i].want) d.push([rows[i].at, rows[i].want, JSON.stringify(a.move)]); } w.terminate(); window.__asked = window.__asked.filter((q) => q.m.ms !== 0); return d; }, rows); ok(t(`the page's worker answers as the measured look-ahead on all ${rows.length} of the fixed set, ${new Set(rows.map((x) => x.at)).size} tables`), diff.length === 0 && rows.length >= 50, diff.slice(0, 3));

  // 3. changes while it thinks (answers held back 1.5 s)
  const hold = async () => { await myTurn(); await settled(); await p.evaluate(() => { window.__slow = 1500; }); await mine(); for (let k = 0; k < 9; k++) { await myTurn(); const phase = await p.evaluate(() => SWApp.table.view().phase); await mine(); if (phase === 'pick') break; console.log('     (my own ' + phase + ' came in between)'); } await p.waitForTimeout(200); return st(); };   // my last act is a pick, not a free build or a seventh card: only then a turn is open
  let a = await hold(); ok(t('I have picked and wait: the page names who is still thinking'), /Waiting for Computer/.test(a.act), a.act); await shot('waiting');
  await p.click('#btn-undo'); await p.waitForTimeout(300); z = await st(); ok(t('undo while it thinks: my pick comes back'), z.turns === a.turns && z.mine === a.mine - 1 && await p.evaluate(() => SWApp.table.view().waiting.includes(0)), { a: a.mine, z: z.mine });
  await p.evaluate(() => SWApp.undo()); z = await st(); await p.evaluate(() => { window.__slow = 0; }); await p.waitForTimeout(1900); const z2 = await st(); ok(t('undo one turn further: the thought is dropped and no late pick lands'), z.mine === a.mine - 2 && z2.turns === z.turns && z2.mine === z.mine && z2.killed > a.killed, { before: a.mine, after: z.mine, turns: [a.turns, z.turns, z2.turns], stopped: z2.killed - a.killed });   // two of my own acts back (a free build is one too)
  await settled(); await mine(); msgs = await p.evaluate(() => window.__asked.filter((q) => q.m.q)); ok(t('after Undo its messages still hold nothing hidden'), msgs.flatMap((x) => secrets(x.m, x.st)).length === 0, msgs.length);
  a = await hold(); await tab('odds'); await until((n) => SWApp.store.game.state.log.length > n, a.turns); await tab('play'); await myTurn(); ok(t('another tab while it thinks: its picks are there on the way back'), true);
  await p.evaluate(() => { window.__slow = 0; }); a = await hold(); await p.evaluate(() => { window.__slow = 1500; }); await p.reload(); await boot(); await until((n) => SWApp.store.game.state.log.length > n, a.turns); ok(t('reload while it thinks: it thinks again and the game goes on'), (await st()).gid === a.gid);
  a = await hold(); await deal({ level: 'expert', n: 3, seed: 5 }); z = await st(); await p.waitForTimeout(1900); ok(t('a new game while it thinks: the old thought never lands in it'), z.gid !== a.gid && (await st()).turns === 0);
  // out of sight: it doesn't start, and carries on when the page is back
  await settled(); await p.evaluate(() => { window.__slow = 0; window.__hid = true; Object.defineProperty(document, 'hidden', { configurable: true, get: () => window.__hid }); }); await settled(); const n0 = (await st()).asked; await mine(); await p.waitForTimeout(500); const n1 = (await st()).asked; await p.evaluate(() => { window.__hid = false; document.dispatchEvent(new Event('visibilitychange')); }); await settled(); z = await st(); ok(t('out of sight it starts nothing new, back in sight it goes on'), n1 === n0 && z.asked > n0, { n0, n1, now: z.asked }); await p.evaluate(() => { delete document.hidden; });

  if (process.env.WONDER) { ok(t('no page errors'), !errs.length, errs.slice(0, 5)); await b.close(); continue; }

  // 3b. the other tables: whole games, every message checked
  for (const [n, ed] of [[5, 1], [6, 1], [7, 1], [3, 2], [4, 2], [7, 2]]) {
    await p.evaluate(([n, ed]) => { window.__asked = []; const s = SWApp.store.settings; s.level = 'expert'; s.n = n; s.ed = ed; SWApp.startGame({ seed: 400 + 10 * n + ed }); }, [n, ed]); let pic = false;
    for (let i = 0; i < 60; i++) { await myTurn(); const x = await st(); if (x.phase === 'over') break; if (!pic && x.turns === 7) { pic = true; if (n === 7 || (n === 4 && ed === 2)) await shot('table-' + n + '-ed' + ed); } await mine(); }
    const x = await st(), ms = await p.evaluate(() => window.__asked.filter((q) => q.m.q)), v = await p.evaluate(() => { const v = SWApp.table.view(); return { n: v.n, ed: v.ed, sides: v.players.every((p) => p.side) }; });
    ok(t(`${n} players, edition ${ed}: a whole game, nothing hidden in any message`), x.phase === 'over' && v.n === n && v.ed === ed && v.sides && ms.length >= 18 * (n - 1) && ms.flatMap((y) => secrets(y.m, y.st)).length === 0, { messages: ms.length });
  }
  await p.evaluate(() => { const s = SWApp.store.settings; s.n = 4; s.ed = 1; });

  // 4. it can't run (the kept offline copy is taken away too)
  const forget = () => p.evaluate(async () => { for (const k of await caches.keys()) { const x = await caches.open(k); for (const r of await x.keys()) if (/expert-worker/.test(r.url)) await x.delete(r); } });
  const breakIt = async (o) => { noWorker = false; await p.evaluate(() => { SWApp.startGame({ level: 'hard', n: 3, seed: 1 }); }); await deal(Object.assign({ level: 'expert', n: 3, seed: 21 }, o)); await settled(); await mine(); await settled(); await p.waitForTimeout(400); noWorker = true; await forget(); await p.evaluate(() => { SWApp.store.settings.level = 'expert'; }); await mine(); await p.reload(); await boot(); await forget(); if (await p.evaluate(() => SWApp.table.view().waiting.includes(0))) await mine(); await p.waitForSelector('[data-ex="again"]'); await forget(); };
  await breakIt(); a = await st(); await p.waitForTimeout(1200); z = await st(); ok(t('it can\'t run: the page says so and nobody plays for it'), /Expert could not load/.test(z.act) && z.acts === a.acts && z.stuck, z.act); await shot('failed');
  noWorker = false; await p.click('[data-ex="again"]'); await until((n) => SWApp.store.game.state.log.length > n, z.turns); z = await st(); ok(t('"Try again" goes on with the same game'), z.gid === a.gid && !z.stuck);
  await p.evaluate(() => { const g = SWApp.store.game; g.recorded = true; });
  const ways = {
    'Other level': async () => { await p.click('[data-ex="other"]'); await p.click('.confirm-back [data-c="yes"]'); await p.waitForSelector('[data-set="level"]'); },
    'Menu, Quit': async () => { await p.click('#btn-menu'); await p.click('[data-m="quit"]'); const say = await p.textContent('.confirm-back'); if (/loss/.test(say)) throw new Error(say); await p.click('.confirm-back [data-c="yes"]'); await p.waitForSelector('[data-set="level"]'); },
    'reload, then Quit at once': async () => { await p.reload(); await boot(); await p.evaluate(() => document.querySelector('#btn-menu').click()); await p.click('[data-m="quit"]'); await p.click('.confirm-back [data-c="yes"]'); await p.waitForSelector('[data-set="level"]'); },
    'a new game': async () => { await deal({ level: 'easy', n: 3, seed: 3 }); await p.waitForTimeout(200); },
    'Settings, Reset': async () => { await tab('settings'); await p.click('[data-reset]'); await Promise.all([p.waitForNavigation(), p.click('.confirm-back [data-c="yes"]')]); await boot(); await p.waitForTimeout(300); await p.click('#tabs button[data-tab="play"]'); },
  };
  for (const chal of [false, true]) for (const k in ways) {
    noWorker = false; await p.evaluate((c) => window.Profile.setChallenge(c), chal); await breakIt(); a = await st(); const was = await p.evaluate(() => window.Profile.isChallenge('g')); let err = ''; try { await ways[k](); } catch (e) { err = e.message.slice(0, 120); }
    z = await st(); const dlg = await p.evaluate(() => !!document.querySelector('.pf-dlg')); ok(t(`no loss by "${k}"${chal ? ' in a challenge game' : ''}`), !err && was === chal && z.losses === a.losses && z.games === a.games && !dlg && z.gid !== a.gid, err || { losses: [a.losses, z.losses], logged: [a.games, z.games] });
  }
  noWorker = false; await p.evaluate(() => window.Profile.setChallenge(false));
  await deal({ level: 'expert', n: 3, seed: 8 }); await settled(); await mine(); await settled(); a = await st(); await p.click('#btn-menu'); await p.click('[data-m="quit"]'); const say = await p.textContent('.confirm-back'); await p.click('.confirm-back [data-c="yes"]'); z = await st(); ok(t('quitting a game that works is still a loss, and it says so'), /counts as a loss/.test(say) && z.losses === a.losses + 1, [a.losses, z.losses]);

  // 5. the Daily, online rooms, a whole game without internet by a new visitor
  await p.evaluate(() => { SWApp.store.settings.level = 'expert'; SWApp.startDaily(); }); z = await st(); ok(t('the Daily stays on Hard'), z.level === 'hard' && await p.evaluate(() => SWApp.store.game.state.players.slice(1).every((x) => x.bot === 'hard')));
  await c.close(); await open(); await p.click('[data-set="level"] [data-v="expert"]'); await p.click('[data-on="open"]');
  const room = await p.evaluate(async () => { let got = null; SWApp.net.room = { createRoom: (o) => { got = o; return Promise.resolve({ ok: false, left: true }); }, on() {} }; document.querySelector('[data-on="create"]').click(); await new Promise((f) => setTimeout(f, 300)); SWApp.net.room = null; return { level: got && got.options.level, says: document.querySelector('.setup').textContent.includes('Expert doesn’t play online') }; }); ok(t('an online room gets Hard while Expert is chosen, and says so'), room.level === 'hard' && room.says, room); await shot('online');
  await p.click('[data-on="back"]'); await p.waitForTimeout(1500); down = true; await p.reload(); await boot(); await deal({ level: 'expert', n: 4, seed: 77 });
  for (let i = 0; i < 40; i++) { await myTurn(); if ((await st()).phase === 'over') break; await mine(); }
  await until(() => SWApp.store.game.finished); z = await st(); msgs = await p.evaluate(() => window.__asked.filter((q) => q.m.q)); ok(t('a whole game without internet'), z.phase === 'over' && z.turns >= 18 && z.made <= 2, { asked: z.asked }); ok(t('nothing hidden in any message of it'), msgs.flatMap((x) => secrets(x.m, x.st)).length === 0 && msgs.length >= 54, msgs.length);
  const rec = await p.evaluate(() => { const l = window.Profile.log()[0] || {}, L = window.Profile.log(); return { level: (L[L.length - 1] || l).l, n: L.length }; }); ok(t('it is kept as a game against Expert'), rec.level === 'expert' && rec.n === 1, rec);
  await p.waitForTimeout(5200); await shot('result'); await tab('study'); const rp = await p.evaluate(() => ({ there: !!document.querySelector('.replay'), frames: SWApp.ui.replay && SWApp.ui.replay.frames && SWApp.ui.replay.frames.length })); ok(t('Study replays it turn by turn'), rp.there && rp.frames >= 18, rp); await shot('study');
  down = false; ok(t('no page errors'), !errs.length, errs.slice(0, 5)); await b.close();
}
server.closeAllConnections(); server.close();
console.log(bad ? `FAILED ${bad}` : 'PASS'); process.exitCode = bad ? 1 : 0;
