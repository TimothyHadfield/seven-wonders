// End of a game (Tim, 2026-12-09): "Once a game finishes, the user wants to be able to see how everything
// went ... or just have a picture of the board". A real finished 4-player game (tools/edge-states.js, the real
// engine and medium bots), then: the score sheet shows; "See the board" swaps it for the table as it ended
// (your city, both neighbours, the far seats) with nothing on top; a "Game over" bar with "Show result" is on
// screen; "Show result" brings the score sheet back (New game, Study). Phone 393x659 (WebKit), laptop 1280x800.
//   node tests/endview-ui.mjs [url] [--shots dir]      (no url: serves this folder itself)
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { join, extname, dirname } from 'node:path';
import { mkdirSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
const pw = createRequire(join(homedir(), '.claude/tools/') + 'x.js')('playwright');
const S = createRequire(import.meta.url)('../tools/edge-states.js')();

const args = process.argv.slice(2);
const shots = args.includes('--shots') ? args[args.indexOf('--shots') + 1] : null;
if (shots) mkdirSync(shots, { recursive: true });
let url = args.find((a) => a.startsWith('http')), server = null;
if (!url) {
  const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
  const T = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
  server = createServer(async (rq, rs) => {
    let p = decodeURIComponent(rq.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
    try { const d = await readFile(join(ROOT, p)); rs.writeHead(200, { 'Content-Type': T[extname(p)] || 'application/octet-stream' }); rs.end(d); } catch { rs.writeHead(404); rs.end(); }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  url = `http://127.0.0.1:${server.address().port}/`;
}
let failed = 0;
const check = (ok, msg) => { console.log((ok ? 'PASS ' : 'FAIL ') + msg); if (!ok) failed++; };
check(JSON.parse(S.over4).game.state.phase === 'over', 'fixture: a finished game');

const LOOK = () => {
  const parts = [...document.querySelectorAll('#game .seat, #game .me')].filter((e) => e.getBoundingClientRect().height > 0);
  const covered = parts.filter((e) => { const b = e.getBoundingClientRect(); const x = b.left + b.width / 2, y = b.top + Math.min(b.height / 2, 24); const hit = document.elementFromPoint(x, y); return !hit || !e.contains(hit); }).length;
  const bar = document.querySelector('#game .endbar');
  const bb = bar && bar.getBoundingClientRect();
  const nav = document.querySelector('nav');
  const nb = nav && nav.getBoundingClientRect();
  const limit = nb && nb.top > innerHeight / 2 ? nb.top : innerHeight;
  return { sheet: !!document.querySelector('[data-end="new"]'), parts: parts.length, covered, bar: bar ? bar.textContent : '', barOn: !!bb && bb.height > 0 && bb.top >= 0 && bb.bottom <= limit + 1, scrollW: document.scrollingElement.scrollWidth - innerWidth };
};

for (const [label, engine, vp] of [['phone 393x659', 'webkit', { width: 393, height: 659 }], ['laptop 1280x800', 'chromium', { width: 1280, height: 800 }]]) {
  const browser = await pw[engine].launch();
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 2 });
  await ctx.addInitScript((v) => { try { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('sevenwonders:v1', v); sessionStorage.setItem('seeded', '1'); } localStorage.setItem('coach-offer:seven-wonders-first-game', 'true'); localStorage.setItem('fx:seven-wonders', JSON.stringify({ animations: false })); } catch (e) {} }, S.over4);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(url + '#play', { waitUntil: 'load' });
  await page.waitForTimeout(1500);
  const a = await page.evaluate(LOOK);
  check(a.sheet && a.parts === 0, `${label}: score sheet shows (the table is gone behind it)`);
  if (shots) await page.screenshot({ path: join(shots, `${vp.width}-1-result.png`) });
  const see = page.locator('[data-end="seeboard"]');
  check(await see.count() === 1, `${label}: "See the board" on the score sheet`);
  if (await see.count()) {
    await see.click(); await page.waitForTimeout(500);
    const b = await page.evaluate(LOOK);
    check(!b.sheet && b.parts >= 4 && b.covered === 0, `${label}: table in view (${b.covered}/${b.parts} seats covered, sheet ${b.sheet})`);
    check(/Game over/.test(b.bar) && /Show result/.test(b.bar) && b.barOn, `${label}: Game over bar on screen ("${b.bar}")`);
    check(b.scrollW <= 0, `${label}: no sideways scroll`);
    if (shots) await page.screenshot({ path: join(shots, `${vp.width}-2-board.png`) });
    await page.locator('#game .endbar [data-end="showresult"]').click(); await page.waitForTimeout(500);
    const c = await page.evaluate(LOOK);
    check(c.sheet && await page.locator('[data-end="study"]').count() === 1, `${label}: Show result brings the score sheet back (New game, Study)`);
  }
  check(!errors.length, `${label}: no console errors ${errors.join(' | ')}`);
  await browser.close();
}
if (server) server.close();
console.log(failed ? `${failed} FAILED` : 'ALL PASS');
process.exit(failed ? 1 : 0);
