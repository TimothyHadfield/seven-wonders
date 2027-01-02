// Honesty check for computers, and planted cheats that must be caught.
// honest(player): at every question of some games the hidden cards (other hands, pile, later ages) are swapped for another world
// that fits what the seat knows. An honest player gets the same question, so it must give the same answer.
'use strict';
const F = require('./fast.js'), A = require('./arena.js'), { fill } = require('./info.js'), X = require('./search.js');
const key = A.text;

// told = how often the question itself (its text, rebuilt by `build` from the swapped world) was not the same: a leak in the match hall
function honest(player, { games = 2, n = 4, ed = 1, others = A.hardPlayer, every = 1, build = A.ask } = {}) {
  let asked = 0, changed = 0, leaks = 0, told = 0;
  for (let g = 0; g < games; g++) {
    let k = 0; const ps = Array(n).fill(others); ps[g % n] = player;
    A.game(ps, 31000 + g, { ed, watch: (q, S) => {
      if (q.seat !== g % n || k++ % every) return;
      for (const rows of q.info.acts.slice(1).flat()) for (const a of rows || []) if (a && a.kind >= 2 && a.card !== -1) leaks++;   // a sold or tucked card of anybody must stay "a card"
      const say = (truth) => JSON.stringify(player({ ...q, S: q.S.clone() }, A.stream(g, 900 + k), truth)), before = key(q), first = say(S); asked++; let diff = false;
      for (let t = 0; t < 3; t++) {
        const S2 = fill(S.clone(), q.info.prepare(q.age, q.done, q.ended), A.stream(7000 + k, t)); if (q.hand) S2.hand.set(q.hand, S2.org(q.seat) * 7); S2.phase = S.phase; S2.who = S.who;
        if (say(S2) !== first) diff = true;
        if (q.kind !== 'discard' && key(build(S2, q.seat, q.kind, q.info, q.done, q.ended)) !== key(build(S, q.seat, q.kind, q.info, q.done, q.ended))) told++;   // (the pile a seat is shown is its to know)
      }
      if (key(q) !== before) throw new Error('the player changed its question'); if (diff) changed++;
    } });
  }
  return { asked, changed, leaks, told };
}
// --- the cheats
const withTruth = (edit) => { const f = (q, r, truth) => { // plain look-ahead in worlds that `edit` corrects with the truth
  const on = X.candidates(q, 6); if (q.kind !== 'pick') return A.hardPlayer(q); on.forEach((x) => { x.sum = 0; });
  const P = q.info.prepare(q.age, q.done, q.ended), T = new F.Acts();
  for (let w = 0; w < 12; w++) { const W = fill(q.S.clone(), P, r); W.hand.set(q.hand, W.org(q.seat) * 7); edit(W, truth, q);
    for (let s = 0; s < W.n; s++) if (s !== q.seat) F.hard(W, s, T);
    for (const x of on) { const S = W.clone(); T.k[q.seat] = x.k; T.i[q.seat] = x.i; T.L[q.seat] = x.L; T.R[q.seat] = x.R; T.coin[q.seat] = x.coin; const C = Object.assign(new F.Acts(), { k: T.k.slice(), i: T.i.slice(), L: T.L.slice(), R: T.R.slice(), coin: T.coin.slice() }); S.play(C, -1); F.playout(S); x.sum += X.margin(S, q.seat); } }
  on.sort((a, b) => b.sum - a.sum); const b = on[0]; return { k: b.k, i: b.i, L: b.L, R: b.R, coin: b.coin }; }; f.peeks = true; return f; };
const cheats = {
  'sees the other hands': withTruth((W, truth) => W.hand.set(truth.hand)),
  'knows the ages to come': withTruth((W, truth) => W.deck.set(truth.deck)),
  'keeps the cards the next player wants': Object.assign((q, r, truth) => { const m = A.hardPlayer(q); if (q.kind !== 'pick') return m; const nx = truth.age === 2 ? truth.right(q.seat) : truth.left(q.seat), o = truth.org(nx) * 7, low = truth.hand[o]; return low % 2 ? m : { k: F.SELL, i: 0, L: 0, R: 0, coin: 0 }; }, { peeks: true }),
};
module.exports = { honest, cheats };
