// Is "draw the hidden cards again after seat z has chosen" (arena.js, late) fair to seat z by itself?
// Hard sits in seat z among Hards. It has no memory and looks at nothing hidden, so whatever it loses is the redraw's own doing.
//   node tools/strong/redraw.js [seeds=3000]
'use strict';
const A = require('./arena.js'), N = +process.argv[2] || 3000;
for (const n of [3, 4]) for (const late of [false, true]) {
  const rows = []; for (let i = 0; i < N; i++) rows.push(A.table(A.hardPlayer, A.hardPlayer, n, 70000000 + i, { late }));
  const s = A.summary(rows, n); console.log(`${n} players, ${late ? 'redrawn for its seat' : 'normal             '}: Hard wins ${s.win}% (${s.lo} to ${s.hi}), points over the others ${s.points} ± ${s.pointsCi}`);
}
