// Plays one whole game on the site's engine (Hard, with odd random moves mixed in) and walks the fast copy along.
// Throws at the first difference: legal choices, prices, Hard's value of every choice, cities, coins, hands, discard, scores.
'use strict';
const E = require('../../js/engine.js'), B = require('../../js/bots.js'), F = require('./fast.js');
const KIND = { build: 0, oly: 1, wonder: 2, sell: 3 }, near = (a, b) => Math.abs(a - b) < 1e-9;
const bad = (what, a, b) => { throw new Error(what + '\n site ' + JSON.stringify(a) + '\n fast ' + JSON.stringify(b)); };

function same(st, S, T, tag) {
  const site = [], fast = [];
  st.players.forEach((p, i) => {
    site.push([p.coins, p.stages, E.shields(st, p), p.mil.reduce((a, b) => a + b, 0), E.scoreOne(st, i).total, p.hand, p.city.length]);
    const o = S.org(i); let city = 0; for (let k = 0; k < 7; k++) city += S.col[i * 7 + k];
    fast.push([S.coins[i], S.stages[i], S.sh[i], S.mil[i], S.score(i), st.phase === 'over' ? [] : Array.from(S.hand.subarray(o * 7, o * 7 + S.hn[o])).map((c) => T.id[c]), city]);
  });
  site.push(st.age, st.discard); fast.push(S.age, Array.from(S.disc.subarray(0, S.dn)).map((c) => T.id[c]));
  if (JSON.stringify(site) !== JSON.stringify(fast)) bad(tag + ' positions differ', site, fast);
}
// odd = share of moves picked at random among ALL legal choices, any payment. Returns how much was compared.
function replay(ed, n, seed, odd, seen = {}) {
  const r = F.rng(seed * 31 + 7), T = F.tables(ed); let st = E.newGame({ ed, n, seed, sides: ed === 2 ? (r() < 0.5 ? 'A' : 'B') : 'random' });
  const S = F.fromSite(st), A = new F.Acts(); let compared = 0;
  const choose = (seat, kind) => {
    const list = []; F.hard(S, seat, A, F.HARD, list);
    const hand = st.players[seat].hand, rank = B.rank(E.view(st, seat), seat, hand);
    if (rank.length !== list.length) bad('choices of seat ' + seat, rank.map((x) => x.kind + x.a.i), list.map((x) => x.k + ':' + x.i));
    for (const x of rank) { const y = list.find((q) => q.k === KIND[x.kind] && q.i === x.a.i); if (!y || !near(x.v, y.v) || x.pay.L !== y.L || x.pay.R !== y.R) bad('value of ' + x.kind + ' ' + x.id + ' seed ' + seed, x, y); compared++; }
    const a = B.decide(st, seat, kind, 'hard'); if (KIND[a.oly ? 'oly' : a.t] !== A.k[seat] || a.i !== A.i[seat]) bad('Hard picks', a, [A.k[seat], A.i[seat]]);
    if (r() >= odd) return a;
    const all = []; for (const o of E.options(st, seat, hand)) { if (o.build.ok) o.build.opts.forEach((pay) => all.push({ t: 'build', i: o.i, pay })); if (o.oly) all.push({ t: 'build', i: o.i, oly: true }); if (o.wonder.ok) o.wonder.opts.forEach((pay) => all.push({ t: 'wonder', i: o.i, pay })); all.push({ t: 'sell', i: o.i }); }
    const good = r() < 0.7 ? all.filter((x) => x.t !== 'sell') : all, x = (good.length ? good : all)[Math.floor(r() * (good.length || all.length))];
    A.k[seat] = x.t === 'sell' ? 3 : x.t === 'wonder' ? 2 : x.oly ? 1 : 0; A.i[seat] = x.i; A.L[seat] = x.pay ? x.pay.L : 0; A.R[seat] = x.pay ? x.pay.R : 0;
    const c = T.card[T.idx[hand[x.i]]]; A.coin[seat] = x.t === 'build' && !x.oly && !E.buildCost(st, seat, hand[x.i], false).free ? c.coin : 0;
    return x;
  };
  for (let guard = 0; st.phase !== 'over'; guard++) {
    same(st, S, T, `ed ${ed}, ${n} players, seed ${seed}, age ${st.age} turn ${st.turn} ${st.phase}:`); seen[st.phase] = (seen[st.phase] || 0) + 1;
    if (st.phase === 'pick') { const acts = []; for (let s = 0; s < n; s++) acts.push(choose(s, 'pick')); acts.forEach((a, s) => { st = E.apply(st, s, a); }); S.play(A, -1); } else if (st.phase === 'seventh') { const s = st.seventh, a = choose(s, 'seventh'); st = E.apply(st, s, a); S.play(A, s); } else {
      const s = st.pendingDiscard, a = B.decide(st, s, 'discard', 'hard'), c = F.hardDiscard(S, s); if (S.who !== s || a.id !== T.id[c]) bad('free build', a, [S.who, T.id[c]]);
      st = E.apply(st, s, a); S.takeDiscard(c);
    }
  }
  if (S.phase !== F.OVER) bad('the end', 'over', S.phase); same(st, S, T, 'end, seed ' + seed);
  return compared;
}
module.exports = { replay };
if (require.main === module) {
  let c = 0, g = 0; const seen = {}, per = +process.argv[2] || 6, t0 = Date.now();
  for (const ed of [1, 2]) for (let n = 3; n <= 7; n++) for (let k = 0; k < per; k++) { c += replay(ed, n, 1000 * n + k + 1, [0, 0.3, 0.8][k % 3], seen); g++; }
  console.log(`${g} whole games identical, ${c} choices compared`, seen, (Date.now() - t0) / 1000 + ' s');
}
