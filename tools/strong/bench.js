// Speed. node tools/strong/bench.js site [games]  = today's Hard on the site's engine: ms a game and a move, same seed = same game
//        node tools/strong/bench.js fast          = the fast copy's Hard games a second, and the look-ahead's ms a move
'use strict';
const E = require('../../js/engine.js'), B = require('../../js/bots.js'), F = require('./fast.js'), A = require('./arena.js'), S = require('./search.js');
const [, , what, games] = process.argv;
if (what === 'site') {
  for (let n = 3; n <= 7; n++) {
    let ms = 0, moves = 0, think = 0, max = 0, same = 0; const N = +games || 20;
    for (let k = 0; k < N; k++) {
      const o = { ed: 1, n, seed: 900 + k, sides: 'random', bots: Array(n).fill('hard') }, t0 = performance.now(), st = E.newGame(o); ms += performance.now() - t0;
      if (k < 5) same += JSON.stringify(E.newGame(o)) === JSON.stringify(st) ? 1 : 0;
      let g = E.newGame({ ...o, bots: null }); // the same game, asked move by move
      while (g.phase !== 'over') for (const s of E.toAct(g)) { const t = performance.now(), m = B.decide(g, s, g.phase, 'hard'); const d = performance.now() - t; think += d; moves++; max = Math.max(max, d); g = E.apply(g, s, m); }
    }
    console.log(`${n} players: ${(ms / N).toFixed(1)} ms a game, ${(think / moves).toFixed(2)} ms a move (slowest ${max.toFixed(1)}), ${(moves / N).toFixed(0)} moves, same seed same game ${same} of ${Math.min(5, N)}`);
  }
} else {
  for (let n = 3; n <= 7; n++) {
    const base = F.fromSite(E.newGame({ ed: 1, n, seed: 5, sides: 'random' })), W = base.clone(), t0 = performance.now(); let k = 0;
    while (performance.now() - t0 < 1500) { W.copy(base); F.playout(W); k++; }
    const t = { ms: 0, n: 0, max: 0 }, p = S.halving(12, 16); A.game([p, ...Array(n - 1).fill(A.hardPlayer)], 77, { time: [t, ...Array(n - 1).fill({ ms: 0, n: 0, max: 0 })] });
    console.log(`${n} players: one Hard game ${(1500 / k).toFixed(3)} ms, halving-12x16 ${(t.ms / t.n).toFixed(0)} ms a move (slowest ${t.max.toFixed(0)})`);
  }
}
