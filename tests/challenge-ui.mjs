// Challenge games + game log, headless: node tests/challenge-ui.mjs <url> [shotDir]
import { check } from '../../_profile/tools/challenge-check.mjs';
// from the first screen to the setup
const card = async (p) => { const c = p.locator('[data-st-card="base"]'); if (await c.isVisible().catch(() => false)) { await c.click(); await p.waitForTimeout(200); } };
// one pick of my own (true when the game is over)
const pick = (p) => p.evaluate(() => {
  const g = SWApp.store.game; if (!g || g.finished) return true;
  const v = SWApp.table.view();
  if (v.phase === 'over') return true;
  if (v.phase === 'side') SWApp.act({ t: 'side', side: 'A' });
  else if (v.phase === 'discard') SWApp.act({ t: 'discard', id: null });
  else { document.querySelector('#game [data-pick]').click(); document.querySelector('#game [data-do="sell"]').click(); }
  return false;
});
await check({
  game: 'seven-wonders', url: process.argv[2], out: process.argv[3],
  init: () => { try { if (!localStorage.getItem('sevenwonders:v1')) localStorage.setItem('sevenwonders:v1', JSON.stringify({ v: 1, settings: { level: 'easy', n: 4, values: true } })); } catch (e) {} },
  ready: async (p) => { await p.waitForTimeout(800); const no = p.getByText('No thanks', { exact: true }); if (await no.isVisible().catch(() => false)) await no.click(); },
  setup: async (p) => { await card(p); await p.click('[data-set="n"] [data-v="3"]'); },
  start: async (p) => { await card(p); await p.click('[data-start]'); await p.waitForTimeout(400); },
  off: (p) => p.evaluate(() => !document.querySelector('#btn-undo, #btn-hint, .val, #game .odds')),
  move: async (p) => { await pick(p); await p.waitForTimeout(500); },
  leave: async (p) => { await p.click('#btn-menu'); await p.waitForTimeout(300); await p.click('[data-m="quit"]'); },
  lost: () => { const s = JSON.parse(localStorage['sevenwonders:v1']); s.game = null; localStorage['sevenwonders:v1'] = JSON.stringify(s); },
  finish: async (p) => { for (let i = 0; i < 60; i++) { if (await pick(p)) return; await p.waitForTimeout(60); } },
  finishMs: 6000, need: ['n', 'l', 'v', 'o', 'sc', 'os'], x: ['place', 'mil', 'sci', 'stages', 'coins', 'lost', 'best'],
});