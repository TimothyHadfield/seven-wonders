/* How long the Expert takes in Safari's engine and in Chrome, asked as the page asks it, clock included, at every table it
   is open for (3-7 players, both editions).
     node tests/expert-time.mjs [chromium|webkit]
   Chrome's own slow-down does not reach workers, so GitHub runs this twice: as it is, and with the whole browser held to
   a quarter of one processor (expert-check.yml). */
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { dirname, extname, join } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
const pw = createRequire(join(homedir(), '.claude/tools/package.json'))('playwright'), require = createRequire(import.meta.url), ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const E = require('../js/engine.js'), B = require('../js/bots.js'), X = require('../js/expert.js'), TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const server = createServer(async (q, r) => { let p = q.url.split('?')[0]; if (p === '/') p = '/index.html'; try { const d = await readFile(join(ROOT, p)); r.writeHead(200, { 'Content-Type': TYPES[extname(p)] || 'application/octet-stream' }); r.end(d); } catch (e) { r.writeHead(404); r.end(); } });
await new Promise((r) => server.listen(0, '127.0.0.1', r));
// every pick of one seat in one game per table; the first turns, where a think is longest, for two seats
const rows = [];
for (const ed of [1, 2]) for (const n of X.OPEN[ed]) {
  const init = { ed, n, seed: 50 + 10 * ed + n, sides: 'random' }, acts = []; let st = E.newGame(init);
  while (st.phase !== 'over') for (const s of E.toAct(st)) { if (s === 1 || (s === 2 && st.turn < 3)) rows.push({ init, acts: acts.slice(), seat: s, st, at: `edition ${ed}, ${n} players`, when: `age ${st.age} turn ${st.turn}` }); const a = B.decide(st, s, st.phase, 'hard'); acts.push({ ...a, s }); st = E.apply(st, s, a); }
}
for (const engine of process.argv[2] ? [process.argv[2]] : ['webkit', 'chromium']) {
  const b = await pw[engine].launch({ timeout: 120000 }), c = await b.newContext({ viewport: { width: 393, height: 659 }, serviceWorkers: 'block' }), p = await c.newPage();
  p.setDefaultTimeout(900000); await p.goto(`http://localhost:${server.address().port}/`, { timeout: 120000 }); await p.waitForFunction(() => window.SWExpert && window.SWApp); await p.waitForTimeout(3000);
  const t = await p.evaluate(async (rows) => {
    const played = [], x = SWExpert.create(() => { const w = new Worker('js/expert-worker.js?v=1'); return { terminate: () => w.terminate(), postMessage: (m) => w.postMessage(m), set onmessage(f) { w.onmessage = (e) => { if (e.data.move) played.push(e.data.played); f(e); }; }, set onerror(f) { w.onerror = f; } }; });
    const t0 = performance.now(); await x.load(); const load = Math.round(performance.now() - t0), ms = [], make = [];
    for (const r of rows) { const a = performance.now(), q = SWExpert.question(r.init, r.acts, r.seat); make.push(performance.now() - a); await x.choose(r.st, r.seat, q, null, 7); ms.push(performance.now() - a); }   // the question is part of the wait
    return { load, ms, make, played };
  }, rows);
  const R = Math.round, by = {}; rows.forEach((r, i) => { const g = by[r.at] = by[r.at] || { ms: [], played: 0, top: '' }; if (t.ms[i] > Math.max(0, ...g.ms)) g.top = r.when; g.ms.push(t.ms[i]); g.played += t.played[i]; });
  console.log(`${engine}: loading ${t.load} ms, making a question up to ${R(Math.max(...t.make))} ms`);
  for (const k in by) { const g = by[k], s = g.ms.slice().sort((a, b) => a - b), good = s[s.length - 1] < 2000; console.log(`${good ? 'ok   ' : 'FAIL '}${engine}, ${k}: middle ${R(s[s.length >> 1])} ms, longest ${R(s[s.length - 1])} (${g.top}), ${R(g.played / g.ms.length)} games a pick, ${g.ms.length} picks`); if (!good) process.exitCode = 1; }
  await b.close();
}
server.closeAllConnections(); server.close();
