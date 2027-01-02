// The strong computer's tools (docs/strong-computer-plan.md): fast rules = site rules, made-up hands fit what was seen,
// nobody peeks, and planted peeks are caught. Run: node tests/strong.test.js
'use strict';
const assert = require('assert');
const E = require('../js/engine.js'), F = require('../tools/strong/fast.js'), A = require('../tools/strong/arena.js'), S = require('../tools/strong/search.js');
const { Info, fill, infoFromView } = require('../tools/strong/info.js'), { replay } = require('../tools/strong/replay.js'), { honest, cheats } = require('../tools/strong/faults.js');
let n = 0, bad = 0;
const test = (name, f) => { const t0 = Date.now(); try { const note = f(); n++; console.log(`ok   ${name}${note ? ' - ' + note : ''} (${((Date.now() - t0) / 1000).toFixed(1)} s)`); } catch (e) { bad++; console.log('FAIL ' + name + '\n' + e.stack); } };

// one site game with plenty of odd moves (Halikarnassos and Babylon always in); calls see(st, seat, done, ended, fed, site) at every question
function walk(ed, np, seed, see) {
  const r = F.rng(seed), T = F.tables(ed), wonders = ['halikarnassos', 'babylon', 'gizah', 'olympia', 'rhodos', 'ephesos', 'alexandria'].slice(0, np);
  let st = E.newGame({ ed, n: np, seed, wonders, sides: 'B' });
  const mem = st.players.map(() => ({ hands: [], mine: [], pile: null })), fed = st.players.map((_, i) => new Info(T, np, i)), ix = (id) => T.idx[id];
  const kind = (a) => (a.t === 'build' ? 0 : a.t === 'wonder' ? 2 : 3);
  const ask = (s, done, ended) => see(st, s, done, ended, fed[s], infoFromView(E.view(st, s), s, mem[s]));
  const move = (s) => { const o = E.options(st, s, st.players[s].hand), b = o.filter((x) => x.build.ok), w = o.filter((x) => x.wonder.ok), x = r(), pick = (l) => l[Math.floor(r() * l.length)]; if (w.length && x < 0.35) { const c = pick(w); return { t: 'wonder', i: c.i, pay: c.wonder.opts[0] }; } if (b.length && x < 0.8) { const c = pick(b); return { t: 'build', i: c.i, pay: c.build.opts[0] }; } return { t: 'sell', i: pick(o).i }; };
  while (st.phase !== 'over') {
    const { age, turn } = st;
    if (st.phase === 'pick') {
      st.players.forEach((p, s) => { mem[s].hands.push({ age, turn, hand: p.hand.slice() }); fed[s].see(age, turn, p.hand.map(ix)); });
      st.players.forEach((_, s) => ask(s, turn - 1, false));
      const m = st.players.map((_, s) => move(s)), ids = m.map((a, s) => st.players[s].hand[a.i]);
      m.forEach((a, s) => { mem[s].mine.push({ age, turn, t: a.t, id: ids[s] }); st = E.apply(st, s, a); });
      const rows = m.map((a, s) => ({ kind: kind(a), card: a.t === 'build' ? ix(ids[s]) : -1 })); fed.forEach((f, s) => { f.saw(age, turn, rows); f.did(age, turn, rows[s].kind, ix(ids[s])); });
    } else if (st.phase === 'seventh') {
      const s = st.seventh; ask(s, 6, false); const a = move(s), id = st.players[s].hand[0]; mem[s].mine.push({ age, turn: 7, t: a.t, id }); st = E.apply(st, s, a);
      const rows = []; rows[s] = { kind: kind(a), card: a.t === 'build' ? ix(id) : -1 }; fed.forEach((f) => f.saw(age, 7, rows)); fed[s].did(age, 7, rows[s].kind, ix(id));
    } else {
      const s = st.pendingDiscard, ids = E.view(st, s).discardPile; mem[s].pile = { age, turn, ids }; fed[s].seePile(age, turn, ids.map(ix));
      ask(s, turn, st.players[0].hand.length === 0); const id = ids[Math.floor(r() * ids.length)]; st = E.apply(st, s, { t: 'discard', id }); fed.forEach((f) => f.freeBuild(age, turn, ix(id), s));
    }
  }
}
const bag = (a) => Array.from(a).sort((x, y) => x - y).join(), inside = (few, many) => { const m = Array.from(many); return Array.from(few).every((c) => { const i = m.indexOf(c); if (i < 0) return false; m.splice(i, 1); return true; }); };

test('whole site games replay the same through the fast rules', () => {
  let c = 0, g = 0; const seen = {};
  for (const ed of [1, 2]) for (let np = 3; np <= 7; np++) for (let k = 0; k < 9; k++) { c += replay(ed, np, 1000 * np + k + 1, [0, 0.3, 0.8][k % 3], seen); g++; }
  assert(seen.seventh > 10 && seen.discard > 30); return `${g} games, ${c} choices with the same price and value`;
});
test('the replay notices a wrong rule', () => {
  const T = F.tables(1), c = T.card[T.idx['Vineyard|2']], old = c.per[0].coin; c.per[0].coin = 2; let caught = 0;
  for (let k = 0; k < 6; k++) try { replay(1, 4, 500 + k, 0.3); } catch (e) { caught++; } c.per[0].coin = old; assert(caught > 3); return `${caught} of 6 games`;
});
test('made-up worlds fit what the seat knows, at every question', () => {
  let q = 0, sure = 0, worlds = 0; fill.misfits = 0; const r = F.rng(5);
  for (const ed of [1, 2]) for (let np = 3; np <= 7; np++) for (let k = 0; k < 4; k++) walk(ed, np, 77 + 13 * k + np, (st, s, done, ended, fed, site) => {
    q++; assert.deepStrictEqual(JSON.stringify({ ...site, T: 0 }), JSON.stringify({ ...fed, T: 0 }), 'the page and the match hall know the same');
    const R = F.fromSite(st), T = R.T, P = site.prepare(st.age, done, ended); let all = P.main.cards.concat(P.gs);
    for (let h = 0; h < np; h++) { const real = R.hand.subarray(h * 7, h * 7 + R.hn[h]), g = P.groups.find((x) => x.slots.some((y) => y.k === 'H' && y.h === h)); assert(inside(real, g ? g.cards : all), 'the real hand must be possible'); if (g && g.cards.length === real.length) sure++; }
    for (let w = 0; w < 2; w++) {
      const W = fill(R.clone().hideAll(), P, r); worlds++;
      assert.strictEqual(bag(W.hn.subarray(0, np)), bag(R.hn.subarray(0, np))); assert.strictEqual(W.dn, R.dn, 'pile size');
      if (!ended) { const o = R.org(s); assert.strictEqual(bag(W.hand.subarray(o * 7, o * 7 + W.hn[o])), bag(R.hand.subarray(o * 7, o * 7 + R.hn[o])), 'my own hand'); }
      for (const c of site.pile) assert(W.disc.subarray(0, W.dn).includes(c), 'a card I saw in the pile');
      const use = new Int8Array(T.C); st.players.forEach((p) => p.city.forEach((id) => use[T.idx[id]]++)); for (let h = 0; h < np; h++) for (let i = 0; i < W.hn[h]; i++) use[W.hand[h * 7 + i]]++; for (let i = 0; i < W.dn; i++) use[W.disc[i]]++;
      const have = new Int8Array(T.C); for (let a = 1; a <= st.age; a++) T.deck[np][a].forEach((c) => have[c]++); if (st.age === 3) T.guilds.forEach((c) => have[c]++); use.forEach((x, c) => assert(x <= have[c], 'more copies than were printed'));
    }
  });
  assert.strictEqual(fill.misfits, 0); return `${q} questions, ${worlds} worlds, ${sure} hands known for certain`;
});
test('the page\'s view does not change when hidden cards do', () => {
  let q = 0; walk(1, 5, 9, (st, s) => { const a = E.clone(st); a.seed = 1; a.decks = { 1: [], 2: ['x'], 3: [] }; a.discard.reverse(); a.players.forEach((p, i) => { if (i !== s) { p.hand = p.hand.map(() => 'Altar|1'); } }); if (st.phase === 'pick') { a.players[(s + 1) % 5].pick = { t: 'sell', i: 0, id: 'Altar|1' }; const b = E.clone(st); b.players[(s + 1) % 5].pick = { t: 'build', i: 3, id: 'Baths|1' }; assert.strictEqual(JSON.stringify(E.view(a, s)), JSON.stringify(E.view(b, s))); q++; } });
  const leak = (st, s) => ({ ...E.view(st, s), other: st.players[(s + 1) % 5].hand }); let caught = 0; walk(1, 5, 9, (st, s) => { const a = E.clone(st); a.players.forEach((p, i) => { if (i !== s) p.hand = p.hand.map(() => 'Altar|1'); }); if (JSON.stringify(leak(a, s)) !== JSON.stringify(leak(st, s))) caught++; }); assert(caught > 50);
  return `${q} views; a planted leak is caught ${caught} times`;
});
test('Hard and the look-ahead never use hidden cards', () => {
  const out = []; for (const [nm, p, o] of [['Hard', A.hardPlayer, { games: 8 }], ['look-ahead', S.halving(6, 2), { games: 8 }], ['look-ahead, 7 players, 2nd edition', S.halving(6, 2), { games: 7, n: 7, ed: 2 }]]) { const h = honest(p, o); assert(h.asked > 100 && h.changed === 0 && h.leaks === 0 && h.told === 0, nm + JSON.stringify(h)); out.push(`${nm} 0 of ${h.asked}`); } return out.join(', ');
});
test('planted cheats are caught', () => {
  const out = []; for (const k in cheats) { const h = honest(cheats[k], { games: 4 }); assert(h.changed > 5, k + JSON.stringify(h)); out.push(`${k}: ${h.changed} of ${h.asked}`); }
  const real = Info.prototype.saw; Info.prototype.saw = function (a, t, rows) { real.call(this, a, t, rows.map((x) => x && (x.kind >= 2 ? { ...x, card: 3 } : x))); }; let h; try { h = honest(A.hardPlayer, { games: 4 }); } finally { Info.prototype.saw = real; } assert(h.leaks > 0); out.push(`tells which card was sold: ${h.leaks}`);
  for (const k of ['disc', 'deck', 'hand']) { const sloppy = (S, ...a) => { const q = A.ask(S, ...a); q.S[k].set(S[k]); return q; }, x = honest(A.hardPlayer, { games: 4, build: sloppy }); assert(x.told > 5, k + JSON.stringify(x)); out.push(`forgets to hide ${k}: ${x.told}`); }
  return out.join(', ');
});
test('the same seed gives the same game', () => { const p = S.halving(6, 2), g = () => JSON.stringify(A.game([p, A.hardPlayer, p, A.hardPlayer], 11)); assert.strictEqual(g(), g()); });
test('alone in its box, with text only, the look-ahead still plays and gives the same kind of answers', () => { const p = A.isolated((X) => X.halving(6, 2)); let q = 0; A.game([p, A.hardPlayer, A.hardPlayer, A.hardPlayer], 12, { watch: (x) => { if (!x.seat) q++; } }); assert(q >= 18); return q + ' questions'; });
console.log(`${n} passed, ${bad} failed`); if (bad) process.exitCode = 1;
