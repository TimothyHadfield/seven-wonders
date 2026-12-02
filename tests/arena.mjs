// Arena: one NEW Hard (js/bots.js) among (n-1) frozen OLD Hards (tests/baseline-ai.js), seats rotated,
// random wonders and sides, seeded and repeatable. Prints the new computer's pairwise share (fraction of old
// computers it finished ahead of; ties on points broken by coins) with a 95% interval, its win share and points.
// Old vs old must come out at 50%: run with `old` as 3rd argument to check the arena is fair.
// Usage: node tests/arena.mjs [games=300] [players=3,4,5,7] [new|old] [edition=1,2]
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const E = require('../js/engine.js');
const NEW = require('../js/bots.js');
const OLD = require('./baseline-ai.js');
const games = Number(process.argv[2]) || 300;
const counts = (process.argv[3] || '3,4,5,7').split(',').map(Number);
const A = process.argv[4] === 'old' ? OLD : NEW;
const eds = (process.argv[5] || '1,2').split(',').map(Number);
E.setBot((st, seat, kind) => (st.players[seat].bot === 'A' ? A : OLD).decide(st, seat, kind, 'hard'));
let allP = [], allW = 0, allN = 0;
for (const ed of eds) for (const n of counts) {
  const ps = []; let win = 0, pa = 0, pb = 0;
  for (let k = 0; k < games; k++) {
    const seat = k % n;
    const bots = Array.from({ length: n }, (_, i) => (i === seat ? 'A' : 'B'));
    const st = E.newGame({ ed, n, bots, seed: 7349 * k + 101 * n + 17 * ed + 3, sides: 'random' });
    const S = st.result.scores, w = st.result.winners, mine = S[seat].total, c = st.players[seat].coins;
    if (w.indexOf(seat) >= 0) win += 1 / w.length;
    let pair = 0;
    S.forEach((s, i) => { if (i === seat) return; const oc = st.players[i].coins;
      pair += s.total < mine || (s.total === mine && oc < c) ? 1 : s.total === mine && oc === c ? 0.5 : 0; pb += s.total / (n - 1); });
    pa += mine; ps.push(pair / (n - 1));
  }
  const m = ps.reduce((a, b) => a + b, 0) / games, sd = Math.sqrt(ps.reduce((a, b) => a + (b - m) ** 2, 0) / (games - 1));
  console.log(`ed${ed} ${n}p`, 'ahead of', (100 * m).toFixed(1) + '% ±' + (196 * sd / Math.sqrt(games)).toFixed(1),
    'wins', (100 * win / games).toFixed(1) + '% (fair ' + (100 / n).toFixed(1) + '%)', 'pts', (pa / games).toFixed(1), 'vs', (pb / games).toFixed(1));
  allP = allP.concat(ps); allW += win - games / n; allN += games;
}
const m = allP.reduce((a, b) => a + b, 0) / allP.length, sd = Math.sqrt(allP.reduce((a, b) => a + (b - m) ** 2, 0) / (allP.length - 1));
console.log('ALL', allN, 'games: ahead of', (100 * m).toFixed(1) + '% ±' + (196 * sd / Math.sqrt(allP.length)).toFixed(1), '(even = 50%)');
