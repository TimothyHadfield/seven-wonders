/* Breaks the Expert's files in one place at a time and checks that tests/expert.test.js notices each one.
   Run: node tools/expert-faults.js [part/parts]     (broken copies go to a temp folder; nothing in the repo is changed) */
'use strict';
const fs = require('fs'), path = require('path'), cp = require('child_process');
const js = path.join(__dirname, '../js'), test = path.join(__dirname, '../tests/expert.test.js'), S = 'expert-search.js', P = 'expert.js';
const FAULTS = [
  [S, 'selling pays 2', 'gain[s] += 3; }', 'gain[s] += 2; }'],
  [S, 'hands pass the wrong way in Age II', '(this.age === 2 ? seat + t', '(this.age === 3 ? seat + t'],
  [S, 'Age III battles pay 3', 'const WIN = [0, 1, 3, 5]', 'const WIN = [0, 1, 3, 3]'],
  [S, 'chains are not free', 'if (S.name[N + k.from[i]]) return true;', 'if (S.name[N + k.from[i]]) return false;'],
  [S, 'the seventh card is forgotten', 'if (this.flag[s] & F_SEVENTH &&', 'if (false &&'],
  [S, 'a copied guild scores nothing', 'v += best;', ''],
  [S, 'a trading post works on the wrong side', 'if (k.trade.L) this.prL[p] = 1; if (k.trade.R) this.prR[p] = 1;', 'if (k.trade.L) this.prR[p] = 1; if (k.trade.R) this.prL[p] = 1;'],
  [S, 'Hard\'s spoiling is left out', 'if (W.hate && hn > 1)', 'if (false)'],
  [S, 'the 2nd edition\'s first free card is paid', 'if (f & F_FIRST && S.turn === 1', 'if (f & F_FIRST && S.turn === 9'],
  [S, 'made-up hands ignore what it saw', 'if (!have) { now.forEach(take); main.slots.push(...slots); }', 'if (true) { now.forEach(take); main.slots.push(...slots); }'],
  [S, 'the shown pile is forgotten', 'for (const c of this.pile) if (T.card[c].age === age)', 'for (const c of []) if (T.card[c].age === age)'],
  [S, 'it picks the worst move', 'b.sum / b.num - a.sum / a.num', 'a.sum / a.num - b.sum / b.num'],
  [S, 'it plays for its neighbour', 'return worth(S, me);', 'return worth(S, S.left(me));'],
  [S, 'the rivals have no shaky hand', 'SHAKY = 0.5', 'SHAKY = 0'],
  [S, 'half the thinking', 'WORLDS = 8', 'WORLDS = 4'],
  [S, 'the clock is not looked at', 'if (ms && now() - t0 > ms) { late = true; break; }', ''],
  [S, 'a world cut off by the clock counts', 'if (!late) on.forEach', 'on.forEach'],
  [S, 'the seed is ignored', 'r = rng(seed), now', 'r = Math.random, now'],
  [P, 'it is told another seat\'s hand', 'hand: v.hand, pile', 'hand: st.players[(seat + 1) % st.n].hand, pile'],
  [P, 'it is told that you have picked', 'olyAge: p.olyAge }))', 'olyAge: p.olyAge, picked: p.picked }))'],
  [P, 'the undealt ages go along', 'memory,\n      players', 'memory, decks: st.decks,\n      players'],
  [P, 'it remembers what the others sold', "if (seatOf(a) === seat && (a.t === 'build'", "if ((a.t === 'build'"],
  [P, 'it remembers only the last hand', 'memory.hands.push({ age', 'memory.hands.length = 0, memory.hands.push({ age'],
  [P, 'it forgets the pile it was shown', 'if (v.discardPile) memory.pile', 'if (false) memory.pile'],
  [P, 'it says yes to Leaders', '!o.leaders && ', ''],
  [P, 'an illegal answer is let through', 'E.check(st, seat, a.move);', ''],
  [P, 'after a failure it never tries again', 'w = null; loading = null; ready = false; waiting.clear();', 'w = null; ready = false; waiting.clear();'],
  [P, 'a silent worker is waited for', "end(new Error('expert: no answer'))", 'undefined'],
  [P, 'time in another app counts', '!hidden() && ', ''],
  [P, 'no second try', 'throw e; return once(st, seat, q, ms, seed);', 'throw e; throw e;'],
  [P, 'a stopped move is tried again', 'if (/stopped/.test(e.message)) throw e; ', ''],
  [P, 'stop does nothing', 'if (waiting.size) end(', 'if (false) end('],
  [P, 'a waiting person gets no shorter think', 'ms: ms ? ms() : THINK_MS', 'ms: THINK_MS'],
];
const [part, parts] = (process.argv[2] || '0/1').split('/').map(Number), tmp = fs.mkdtempSync(path.join(js, '../tests/.faults-'));
let missed = 0, n = 0;
process.on('exit', () => fs.rmSync(tmp, { recursive: true, force: true }));
FAULTS.forEach(([file, what, from, to], i) => {
  if (i % parts !== part) return; n++;
  const src = fs.readFileSync(path.join(js, file), 'utf8').replace(/\r\n/g, '\n'); if (src.split(from).length !== 2) { console.log('FAIL not found exactly once: ' + what); missed++; return; }
  const f = path.join(tmp, 'broken.js'); fs.writeFileSync(f, src.replace(from, () => to).replace(/require\('\.\//g, "require('../../js/"));
  const r = cp.spawnSync(process.execPath, [test], { env: { ...process.env, [file === S ? 'SEARCH' : 'PAGE']: f }, encoding: 'utf8', timeout: 120000 }), seen = r.status !== 0; if (!seen) missed++; console.log((seen ? 'ok   noticed: ' : 'FAIL missed: ') + what);
});
console.log(missed ? `FAILED ${missed}` : `PASS: ${n} faults, all noticed`); process.exitCode = missed ? 1 : 0;
