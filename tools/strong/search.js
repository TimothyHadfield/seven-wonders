// Look-ahead players. Each makes up worlds that fit what its seat knows (info.js), plays every candidate move in the SAME
// worlds to the end of the game with everybody on Hard, and keeps the best on average.
'use strict';
const F = require('./fast.js'), { fill } = require('./info.js');
const A = new F.Acts(), cache = [];
const room = (S, k) => cache[k] && cache[k].n === S.n ? cache[k].copy(S) : (cache[k] = S.clone());

// how good an end is for seat p: 'soft' = a smooth chance of winning, 'win' = won or not, 'points' = the margin
const WORTH = { soft: (d) => 1 / (1 + Math.exp(-d / 6)), win: (d) => (d > 0 ? 1 : d < 0 ? 0 : 0.5), points: (d) => d };
function margin(S, p) { let b = -1e9; for (let i = 0; i < S.n; i++) if (i !== p) b = Math.max(b, S.score(i) + S.coins[i] * 0.01); return S.score(p) + S.coins[p] * 0.01 - b; }

// every choice worth a look, best first by Hard's own numbers
function candidates(q, most) {
  const list = [];
  if (q.kind === 'discard') { F.hardDiscard(q.S, q.seat, F.HARD, list); if (!list.length) return [{ c: -1, v: 0 }]; } else F.hard(q.S, q.seat, new F.Acts(), F.HARD, list);
  const seen = new Set(), out = [];
  for (const x of list.sort((a, b) => b.v - a.v)) { const k = (x.k === undefined ? 9 : x.k) + ':' + x.c; if (!seen.has(k)) { seen.add(k); out.push(x); } }
  return out.slice(0, most);
}
// Runs `worlds` new worlds for the moves `on`, adds to x.sum and x.num
function look(q, P, on, worlds, r, worth, rival, mine) {
  const me = q.seat;
  for (let w = 0; w < worlds; w++) {
    const W = fill(room(q.S, 0), P, r);
    if (q.kind === 'discard') { W.phase = F.DISCARD; W.who = me; } else {
      W.hand.set(q.hand, W.org(me) * 7);
      if (q.kind === 'pick') for (let s = 0; s < W.n; s++) if (s !== me) F.hard(W, s, A, rival);   // the others choose at the same time, without knowing my pick
    }
    for (const x of on) {
      const S = room(W, 1);
      if (q.kind === 'discard') S.takeDiscard(x.c); else {
        const B = Object.assign(OWN, {}); for (const k of ['k', 'i', 'L', 'R', 'coin']) B[k].set(A[k]);
        B.k[me] = x.k; B.i[me] = x.i; B.L[me] = x.L; B.R[me] = x.R; B.coin[me] = x.coin; S.play(B, q.kind === 'seventh' ? me : -1);
      }
      F.playout(S, rival, me, mine); x.sum += worth(margin(S, me)); x.num++;
    }
  }
}
const OWN = new F.Acts();
// moves = how many candidates, first = worlds in the first round; then the weaker half is dropped and the worlds doubled until one is left
// even = true: fewer worlds early in the game and at big tables, where one game to the end takes longest, so no move is much slower than the rest
function halving(moves, full, worthName = 'soft', even = false, noise = 0, as = null) {   // noise: imagine everybody as Hard with a shaky hand; as: {rivals, me} = other weights to imagine
  const worth = WORTH[worthName];
  return (q, r) => {
    const rival = noise ? { ...(as ? as.rivals : F.HARD), noise, rand: r } : as ? as.rivals : F.HARD, mine = as ? as.me : rival;
    const first = even ? full * Math.min(1, 9 / (18 - (q.age - 1) * 6 - Math.min(q.done, 5))) * Math.min(1, 4 / q.n) : full;
    let on = candidates(q, moves);
    if (on.length > 1) {
      const P = q.info.prepare(q.age, q.done, q.ended); on.forEach((x) => { x.sum = 0; x.num = 0; });
      // the same work whatever the number of choices: moves x first looks a round
      for (let size = on.length; size > 1; size = Math.ceil(size / 2)) { on = on.slice(0, size); look(q, P, on, Math.max(1, Math.round(moves * first / size)), r, worth, rival, mine); on.sort((a, b) => b.sum / b.num - a.sum / a.num); }
    }
    const b = on[0]; return q.kind === 'discard' ? b.c : { k: b.k, i: b.i, L: b.L, R: b.R, coin: b.coin };
  };
}
module.exports = { halving, candidates, look, margin, WORTH };
