// The look-ahead's ms a move inside a headless Chrome page held to 1/rate of the processor (default 4).
//   node tools/strong/phone.mjs [rate=4] [moves=12] [first=16] [players=3,4,5,6,7]
// The page's main thread is used because Chrome's brake does not reach workers; the site itself must use a worker.
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
const pw = createRequire(join(homedir(), '.claude', 'tools', 'package.json'))('playwright');
const [rate = 4, moves = 12, first = 16, sizes = '3,4,5,6,7'] = process.argv.slice(2);
const root = new URL('../../', import.meta.url), mods = {};
for (const f of ['js/cards.js', 'js/leaders.js', 'js/engine.js', 'js/bots.js', 'tools/strong/fast.js', 'tools/strong/info.js', 'tools/strong/search.js', 'tools/strong/arena.js']) mods[f.split('/').pop()] = readFileSync(new URL(f, root), 'utf8');
const b = await pw.chromium.launch({ channel: 'chrome' }).catch(() => pw.chromium.launch()), page = await b.newPage();
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
await page.evaluate((src) => { const done = {}; window.req = (p) => { const k = p.split('/').pop(); if (!done[k]) { const m = { exports: {} }; done[k] = m; new Function('module', 'exports', 'require', src[k])(m, m.exports, window.req); } return done[k].exports; }; window.req('arena.js'); }, mods);
const cdp = await page.context().newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: +rate });
for (const n of sizes.split(',').map(Number)) {
  const r = await page.evaluate(([n, mv, fi]) => {
    const A = window.req('arena.js'), p = window.req('search.js').halving(mv, fi, 'soft', true, 0.5), all = [];   // the site's form: the same work at every turn, shaky rivals
    const timed = (q, rand) => { const t = performance.now(), m = p(q, rand); all.push([performance.now() - t, q.age, q.done + 1]); return m; };
    for (const seed of [77, 78]) A.game([timed, ...Array(n - 1).fill(A.hardPlayer)], seed);
    const top = all.slice().sort((a, b) => b[0] - a[0])[0]; return { mean: all.reduce((s, x) => s + x[0], 0) / all.length, max: top[0], at: `age ${top[1]} turn ${top[2]}` };
  }, [n, +moves, +first]);
  console.log(`${n} players, 1/${rate} speed, halving-${moves}x${first}: ${r.mean.toFixed(0)} ms a move, slowest ${r.max.toFixed(0)} (${r.at})`);
}
if (errors.length) console.log('page errors', errors); await b.close();
