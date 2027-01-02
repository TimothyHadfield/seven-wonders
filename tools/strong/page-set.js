// The fixed set the page's worker is checked against: what the measured look-ahead, halving(12, 8, 'soft', true, 0.5), answers
// without a clock. One game for every table (3-7 players, both editions), five questions or more from each.
//   node tools/strong/page-set.js <file>      -> <the page's repo>/tests/expert-moves.json
// A game is its deal and its picks; `ask` = [number of picks made, seat, seed, answer].
'use strict';
const fs = require('fs'), E = require('../../js/engine.js'), B = require('../../js/bots.js'), F = require('./fast.js'), { infoFromView } = require('./info.js'), A = require('./arena.js'), S = require('./search.js');
const player = S.halving(12, 8, 'soft', true, 0.5), WON = ['halikarnassos', 'babylon', 'olympia', 'gizah', 'rhodos', 'ephesos', 'alexandria'], out = [], seen = {};
for (const ed of [1, 2]) for (let n = 3; n <= 7; n++) {
  const init = { ed, n, seed: 64000 + 10 * ed + n, sides: 'B', wonders: WON.slice(0, n) }, acts = [], ask = [], r = F.rng(init.seed), T = F.tables(ed); let st = E.newGame(init), k = 0;
  const mem = st.players.map(() => ({ hands: [], mine: [], pile: null }));
  while (st.phase !== 'over') {
    const { age, turn, phase } = st; if (phase === 'pick') st.players.forEach((p, s) => mem[s].hands.push({ age, turn, hand: p.hand.slice() }));
    for (const s of E.toAct(st)) {
      const v = E.view(st, s); if (phase === 'discard') mem[s].pile = { age, turn, ids: v.discardPile };
      if (phase !== 'pick' ? ask.filter((x) => x[4] === phase).length < 2 : k++ % (4 * n + 1) === 2) {
        const q = A.ask(F.fromSite(st), s, phase, infoFromView(v, s, mem[s]), phase === 'pick' ? turn - 1 : phase === 'seventh' ? 6 : turn, phase === 'discard' && turn === 6), seed = 7000 + acts.length, m = player(q, F.rng(seed));
        const a = phase === 'discard' ? { t: 'discard', id: m < 0 ? null : T.id[m] } : m.k === F.SELL ? { t: 'sell', i: m.i } : m.k === F.OLY ? { t: 'build', i: m.i, oly: true } : { t: m.k === F.WONDER ? 'wonder' : 'build', i: m.i, pay: { L: m.L, R: m.R } };
        ask.push([acts.length, s, seed, a, phase]); seen[phase] = (seen[phase] || 0) + 1;
      }
      let a = B.decide(st, s, phase, 'hard'); const o = E.options(st, s, st.players[s].hand); if (phase === 'pick' && r() < 0.3) { const w = o.filter((x) => x.wonder.ok); a = w.length ? { t: 'wonder', i: w[0].i, pay: w[0].wonder.opts[0] } : { t: 'sell', i: 0 }; }
      if (phase !== 'discard') mem[s].mine.push({ age, turn: phase === 'seventh' ? 7 : turn, t: a.t, id: st.players[s].hand[a.i] });
      acts.push(Object.assign({ s }, a)); st = E.apply(st, s, a);
    }
  }
  out.push({ init, acts, ask: ask.map((x) => x.slice(0, 4)) });
}
fs.writeFileSync(process.argv[2], JSON.stringify(out).replace(/\{"init"/g, '\n{"init"') + '\n'); console.log(out.length, 'games,', out.reduce((s, g) => s + g.ask.length, 0), 'answers', seen, fs.statSync(process.argv[2]).size, 'bytes');
