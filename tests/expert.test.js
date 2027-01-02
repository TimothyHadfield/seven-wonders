// The Expert level in plain node: its fast rules are the site's rules, it is told only what its seat may know, and what
// happens when its worker fails. Run: node tests/expert.test.js
// SEARCH=<copy of js/expert-search.js> and PAGE=<copy of js/expert.js> test broken copies (tools/expert-faults.js).
'use strict';
const assert = require('assert'), path = require('path'), fs = require('fs');
let finished = false; process.on('exit', () => { if (!finished) { console.log('FAIL stopped before the end'); process.exitCode = 1; } });
const E = require('../js/engine.js'), B = require('../js/bots.js'), SP = require('../js/swprofile.js'), OG = require('../js/online-game.js');
const R = require(process.env.SEARCH ? path.resolve(process.env.SEARCH) : '../js/expert-search.js'), X = require(process.env.PAGE ? path.resolve(process.env.PAGE) : '../js/expert.js');
let pass = 0, bad = 0;
const ok = (good, what) => { if (good) pass++; else bad++; console.log((good ? 'ok   ' : 'FAIL ') + what); };
const tried = (what, f) => { try { const note = f(); ok(true, what + (note ? ': ' + note : '')); } catch (e) { ok(false, what + ': ' + String(e.message).slice(0, 400)); } };
const KIND = ['build', 'oly', 'wonder', 'sell'], near = (a, b) => Math.abs(a - b) < 1e-9;

// a whole game on the site's engine, all seats played like a person's; the record is kept as the page keeps it
const WON = ['halikarnassos', 'babylon', 'olympia', 'gizah', 'rhodos', 'ephesos', 'alexandria'];
function play(n, seed, o) {
  o = o || {}; const r = R.rng(seed * 7 + 1), init = { ed: o.ed || 1, n, seed, sides: o.sides || 'random', wonders: WON.slice(seed % 3, seed % 3 + n) }, acts = []; let st = E.newGame(init);
  const odd = (s) => { const all = []; for (const c of E.options(st, s, st.players[s].hand)) { if (c.build.ok) c.build.opts.forEach((pay) => all.push({ t: 'build', i: c.i, pay })); if (c.oly) all.push({ t: 'build', i: c.i, oly: true }); if (c.wonder.ok) c.wonder.opts.forEach((pay) => all.push({ t: 'wonder', i: c.i, pay }, { t: 'wonder', i: c.i, pay })); all.push({ t: 'sell', i: c.i }); } return all[Math.floor(r() * all.length)]; };
  while (st.phase !== 'over') {
    if (o.stop && o.stop(st)) break;
    for (const s of E.toAct(st)) {
      if (o.ask) o.ask(st, init, acts, s);
      const a = st.phase !== 'discard' && r() < (o.odd || 0) ? odd(s) : B.decide(st, s, st.phase, 'hard'); acts.push(Object.assign({ s }, a)); st = E.apply(st, s, a);
    }
  }
  return { st, init, acts };
}

// ---- 1. the same rules and the same Hard
tried('read from the question, the table is the site\'s: points, prices, Hard\'s value of every choice', () => {
  let asked = 0, compared = 0, phases = {};
  for (let k = 0; k < 14; k++) play(k < 10 ? 3 + k % 2 : k - 7, 60 + k, { ed: k % 4 === 3 ? 2 : 1, odd: k % 3 * 0.4, sides: k % 2 ? 'B' : 'random', ask: (st, init, acts, s) => {
    const q = R.read(X.question(init, acts, s)), S = q.S; asked++; phases[st.phase] = (phases[st.phase] || 0) + 1;
    st.players.forEach((p, i) => assert.deepStrictEqual([S.coins[i], S.stages[i], S.sh[i], S.score(i)], [p.coins, p.stages, E.shields(st, p), E.scoreOne(st, i).total], 'city ' + i));
    if (st.phase === 'discard') { const l = []; R.hardDiscard(S, s, R.HARD, l); assert.strictEqual(S.T.id[R.hardDiscard(S, s)], B.decide(st, s, 'discard', 'hard').id); return; }
    const list = [], hand = st.players[s].hand; R.hard(S, s, new R.Acts(), R.HARD, list); const rank = B.rank(E.view(st, s), s, hand); assert.strictEqual(rank.length, list.length, 'the same choices');
    for (const x of rank) { const y = list.find((z) => KIND[z.k] === x.kind && z.i === x.a.i); assert(y && near(x.v, y.v) && x.pay.L === y.L && x.pay.R === y.R, 'value of ' + x.kind + ' ' + x.id); compared++; }
  } });
  assert(phases.discard > 5 && phases.seventh > 3); return `${asked} questions, ${compared} choices`;
});
tried('the fast rules play a whole game to the same end as the site', () => {
  for (let k = 0; k < 40; k++) {
    const n = 3 + k % 2, o = { ed: 1, n, seed: 300 + k, sides: 'random' }, site = E.newGame(Object.assign({ bots: Array(n).fill('hard') }, o)), st = E.newGame(o), T = R.tables(1), S = new R.State(T, n);
    S.setup(st.players.map((p) => [p.wonder, p.side])); st.players.forEach((p, i) => { S.hand.set(p.hand.map((id) => T.idx[id]), i * 7); S.hn[i] = 7; }); for (const a of [2, 3]) S.deck.set(st.decks[a].map((id) => T.idx[id]), a * 49);
    R.playout(S); assert.deepStrictEqual(st.players.map((_, i) => S.score(i)), site.result.scores.map((x) => x.total), 'game ' + k);
  }
  return '40 games';
});

// ---- 2. what it is told
const mix = (st, s) => {     // the same game with every card this seat can't know exchanged, and everything else that is secret
  const a = E.clone(st); a.seed = 12345; for (const g of [2, 3]) if (a.decks[g]) a.decks[g] = a.decks[g].map(() => 'Altar|1');
  a.players.forEach((p, i) => { if (i !== s) { p.hand = p.hand.map(() => 'Altar|1'); if (st.phase === 'pick' && p.pick) p.pick = { t: 'sell', i: 0, id: 'Altar|1' }; } });
  if (!(st.phase === 'discard' && st.pendingDiscard === s)) a.discard = a.discard.map(() => 'Altar|1');
  return a;
};
tried('the view a question is made from holds no secret: every hidden card exchanged, the same view', () => {
  let n = 0; play(4, 71, { odd: 0.4, ask: (st, init, acts, s) => { assert.strictEqual(JSON.stringify(E.view(mix(st, s), s)), JSON.stringify(E.view(st, s))); n++; } }); return n + ' views';
});
tried('a question holds these things and nothing else, and a sold or tucked card has no name', () => {
  const keys = ['age', 'ed', 'hand', 'log', 'memory', 'phase', 'pile', 'players', 'seat', 'turn'], pk = ['city', 'coins', 'mil', 'olyAge', 'side', 'stages', 'wonder']; let hid = 0, n = 0;
  play(4, 72, { odd: 0.5, ask: (st, init, acts, s) => {
    const q = X.question(init, acts, s); n++; assert.deepStrictEqual(Object.keys(q).sort(), keys); q.players.forEach((p) => assert.deepStrictEqual(Object.keys(p).sort(), pk)); assert.deepStrictEqual(Object.keys(q.memory).sort(), ['hands', 'mine', 'pile']);
    for (const e of q.log) for (const m of e.moves) { assert(Object.keys(m).every((k) => ['s', 't', 'id', 'free'].includes(k))); if (m.t !== 'build') { assert(!('id' in m)); hid++; } }
    assert.deepStrictEqual(q.hand, st.players[s].hand); assert(st.phase === 'discard' ? q.pile.length : q.pile === null);
  } }); assert(hid > 100); return `${n} questions, ${hid} nameless cards`;
});
tried('its memory is its own: hands it held, its own cards, a pile it was shown', () => {
  let n = 0, piles = 0; const held = {}, pile = {};
  play(4, 75, { odd: 0.5, sides: 'B', ask: (st, init, acts, s) => {
    const key = [st.age, st.turn].join(); if (st.phase === 'pick') (held[s] = held[s] || []).push([key, st.players[s].hand.join()]);
    if (st.phase === 'discard') { pile[s] = E.discardChoices(st, s).join(); piles++; }
    const q = X.question(init, acts, s), did = acts.filter((a) => a.s === s && ['build', 'wonder', 'sell'].includes(a.t)); n++;
    assert.deepStrictEqual(q.memory.hands.map((h) => [[h.age, h.turn].join(), h.hand.join()]), held[s]); assert.strictEqual(q.memory.mine.length, did.length); assert.strictEqual(q.memory.pile ? q.memory.pile.ids.join() : undefined, pile[s]);
    for (const m of q.memory.mine) if (m.turn < 7) assert(held[s].find((h) => h[0] === [m.age, m.turn].join())[1].split(',').includes(m.id));
  } }); assert(piles > 0); return `${n} questions`;
});
tried('it is not told that you have picked, nor what: the same question before and after your pick', () => {
  let n = 0; for (let k = 0; k < 6; k++) { const g = play(4, 80 + k, { odd: 0.3, stop: (st) => st.age === 1 + k % 3 && st.turn === 4 && st.phase === 'pick' }); for (const s of [1, 2, 3]) { const q = JSON.stringify(X.question(g.init, g.acts, s)); for (let i = 0; i < 3; i++) { assert.strictEqual(JSON.stringify(X.question(g.init, g.acts.concat([{ t: 'sell', i }]), s)), q); n++; } } } return n + ' pairs';
});
tried('Undo: after going back it remembers nothing of the turns taken back', () => {
  const g = play(4, 90, { stop: (st) => st.age === 2 && st.turn === 3 }), h = play(4, 90, { stop: (st) => st.age === 2 && st.turn === 5 });
  for (const s of [1, 2, 3]) assert.strictEqual(JSON.stringify(X.question(h.init, h.acts.slice(0, g.acts.length), s)), JSON.stringify(X.question(g.init, g.acts, s)));
});
tried('made-up worlds fit: the real hands are always possible, sizes are right', () => {
  let n = 0; const inside = (few, many) => { const m = Array.from(many); return Array.from(few).every((c) => { const i = m.indexOf(c); if (i < 0) return false; m.splice(i, 1); return true; }); };
  for (let k = 0; k < 8; k++) play(3 + k % 2, 100 + k, { odd: 0.5, sides: 'B', ask: (st, init, acts, s) => {
    const q = R.read(X.question(init, acts, s)), P = q.info.prepare(q.age, q.done, q.ended), np = st.n, all = P.main.cards.concat(P.gs), W = R.fill(q.S.clone(), P, R.rng(n++));
    assert.strictEqual(W.dn, st.discard.length, 'pile'); for (let i = 0; i < np; i++) { const h = W.org(i), real = st.players[i].hand.map((id) => W.T.idx[id]), g = P.groups.find((x) => x.slots.some((y) => y.k === 'H' && y.h === h)); assert.strictEqual(W.hn[h], real.length, 'hand size'); assert(inside(real, g ? g.cards : all), 'the real hand must be possible'); }
  } }); assert.strictEqual(R.fill.misfits, 0); return n + ' questions';
});

// ---- 3. its moves
tried('without a clock it answers as the measured look-ahead does: a fixed set, 3-7 players, both editions', () => {
  const set = JSON.parse(fs.readFileSync(path.join(__dirname, 'expert-moves.json'), 'utf8')); let n = 0; const sizes = new Set();
  for (const g of set) for (const [k, s, seed, want] of g.ask) { assert.deepStrictEqual(R.think(X.question(g.init, g.acts.slice(0, k), s), seed, 0).move, want, 'edition ' + g.init.ed + ', ' + g.init.n + ' players, pick ' + k); n++; sizes.add(g.init.ed + '/' + g.init.n); }
  assert(sizes.size === 10 && n >= 50); return n + ' answers, ' + sizes.size + ' tables';
});
const mid = (n, seed, age, turn) => { const g = play(n, seed, { odd: 0.2, stop: (st) => st.age === age && st.turn === turn && st.phase === 'pick' }); return Object.assign(g, { q: (s) => X.question(g.init, g.acts, s || 1) }); };
tried('whole games: every answer is legal, the same seed gives the same answer, with and without the clock', () => {
  let n = 0, same = 0; for (let k = 0; k < 4; k++) play([3, 4, 7, 4][k], 120 + k, { ed: k === 3 ? 2 : 1, sides: k % 2 ? 'B' : 'A', ask: (st, init, acts, s) => { if ((n + k) % 5) { n++; return; } n++; const q = X.question(init, acts, s), a = R.think(q, n, 0); E.check(st, s, a.move); assert.deepStrictEqual(R.think(q, n, 0), a); assert.deepStrictEqual(R.think(q, n, 1e6), a); same++; } }); return same + ' questions';
});
tried('a full think is this much work', () => {
  const games = [[1, 1], [1, 4], [2, 2], [3, 1]].map(([a, t]) => R.think(mid(4, 130, a, t).q(), 1, 0).played); assert(games[0] > 180 && games[0] < 260 && games[2] > 300 && games[2] < 420 && games[3] > 340, String(games)); return games.join(', ') + ' games';
});
tried('it takes the best card when only one turn is left and nothing is hidden that matters', () => {
  let n = 0; for (let k = 0; k < 8; k++) { const g = mid(3, 140 + k, 3, 6), me = 1, others = [0, 2].map((s) => [s, B.decide(g.st, s, 'pick', 'hard')]), end = (a) => { let st = g.st; for (const [s, b] of others) st = E.apply(st, s, b); st = E.apply(st, me, a); while (st.phase !== 'over') { const s = E.toAct(st)[0]; st = E.apply(st, s, B.decide(st, s, st.phase, 'hard')); } const p = st.result.scores.map((x) => x.total); return p[me] - Math.max(p[0], p[2]); };
    const all = B.rank(E.view(g.st, me), me, g.st.players[me].hand), top = Math.max(...all.map((x) => end(x.a))); if (end(R.think(g.q(), 3, 0).move) >= top - 2) n++; } assert(n >= 6, n + ' of 8'); return n + ' of 8';
});
{ // the clock
  const g = mid(4, 150, 1, 1), t0 = performance.now(), a = R.think(g.q(), 3, 15), took = performance.now() - t0; ok(a.played < 180 && took < 500, `the clock stops it (${a.played} games, ${took.toFixed(0)} ms for a limit of 15)`); E.check(g.st, 1, a.move);
  // a device that gets 30 times slower in the middle of a move (time = tables copied, one or two a game): at most one game late
  const real = performance.now, copy = R.State.prototype.copy; let t = 0; R.State.prototype.copy = function (s) { t += t > 60 ? 30 : 1; return copy.call(this, s); }; performance.now = () => t;
  try { const m = R.think(g.q(), 3, 500); ok(t > 60 && t <= 570, `slowed in the middle of a move: stopped at ${t} of 500, one game is 30`); E.check(g.st, 1, m.move); } finally { performance.now = real; R.State.prototype.copy = copy; }
  // the time runs out in the middle of the second made-up world: it doesn't count, wherever it was cut (each world starts with a copy of the same table)
  let odd = 0; for (let k = 0; k < 6; k++) { const q = mid(4, 170 + k, 2, 2).q(), cut = (at) => { let first = null, world = 0, n = 0, u = 0; R.State.prototype.copy = function (x) { first = first || x; if (x === first) { world++; n = 0; } if (world === 2 && n++ === at) u += 1e6; return copy.call(this, x); }; performance.now = () => u; try { return JSON.stringify(R.think(q, 9, 1000).move); } finally { performance.now = real; R.State.prototype.copy = copy; } }; if (new Set([0, 2, 4, 5].map(cut)).size > 1) odd++; }
  ok(odd === 0, 'a made-up world cut off by the clock does not count' + (odd ? ': ' + odd + ' of 6 differ' : ''));
  let late = 0; performance.now = () => (late += 50); try { const m = R.think(g.q(), 3, 1), h = B.decide(g.st, 1, 'pick', 'hard'); ok(m.played === 0 && m.move.t === h.t && m.move.i === h.i, 'no time at all: Hard\'s favourite, not a broken move'); } finally { performance.now = real; }
}
// ---- 4. which games it plays, and who never plays under its name
{
  ok([1, 2].every((ed) => [3, 4, 5, 6, 7].every((n) => X.can({ ed, leaders: false }, n) && X.can({ ed: '' + ed }, '' + n))), 'open for 3-7 players, both editions');
  ok(X.note() === 'Expert doesn’t play with Leaders.', 'the page says: ' + X.note());
  { const was = [X.OPEN[1], X.OPEN[2]]; X.OPEN[1] = [3, 4, 5, 7]; X.OPEN[2] = [4]; ok(X.can({ ed: 1 }, 7) && X.can({ ed: 2 }, 4) && !X.can({ ed: 2 }, 3) && !X.can({ ed: 1 }, 6) && !X.can({ ed: 2, leaders: true }, 4) && X.note() === 'Expert: 1st edition 3–5, 7 players, 2nd edition 4 players, no Leaders.', 'the one list opens and closes tables'); X.OPEN[1] = [3, 4]; X.OPEN[2] = []; ok(X.note() === 'Expert: 3–4 players, 1st edition, no Leaders.' && !X.can({ ed: 2 }, 4), 'and its line says which'); [X.OPEN[1], X.OPEN[2]] = was; }
  for (const [o, n] of [[{ ed: 1, leaders: true }, 4], [{ ed: 2, leaders: true }, 7], [{ ed: 1 }, 2], [{ ed: 1 }, 8], [{ ed: 3 }, 4]]) ok(!X.can(o, n), 'not with ' + JSON.stringify(o) + ', ' + n + ' players');
  const st = OG.game.setup(4, { level: 'expert', ed: 1 }, () => 0.3, [{ kind: 'human' }]); ok(st.level === 'hard' && st.players[1].bot === 'hard', 'an online room that asks for the Expert gets Hard, not Medium');
  ok(SP.RANK.expert === 3 && SP.LEVELS.some((l) => l.id === 'expert' && l.rating > 1750) && SP.DAILY.level === 'hard', 'My stats knows the level; the Daily stays on Hard');
}
// ---- 5. the worker: the real file, and pretend ones that answer, fail, keep silent
(async () => {
  const g = mid(4, 160, 2, 2), q = g.q(), good = R.think(q, 1, 0), fails = async (p) => { try { await p; return ''; } catch (e) { return e.message; } }, wait = (ms) => new Promise((f) => setTimeout(f, ms));
  const pretend = (fn) => { const log = []; return { log, start() { log.push('made'); const w = { terminate() { log.push('stopped'); }, postMessage(m) { log.push(m); const a = fn(m); if (a) setTimeout(() => w.onmessage({ data: Object.assign({ id: m.id }, a) })); } }; return w; } }; }, made = (p) => p.log.filter((m) => m === 'made').length, go = (x, ...a) => x.choose(g.st, 1, q, ...a);
  let p = pretend((m) => (m.load ? {} : good)), x = X.create(p.start); ok(JSON.stringify(await go(x)) === JSON.stringify(good.move), 'its answer becomes the move');
  const asked = p.log.filter((m) => m.id && !m.load); ok(asked.length === 1 && Object.keys(asked[0]).sort().join() === 'id,ms,q,seed,sent' && asked[0].ms === 1100, 'one message: the question, seed, clock');
  p = pretend((m) => (m.load ? {} : good)); await go(X.create(p.start), () => 333); ok(p.log.find((m) => m.q).ms === 333, 'a person who is waiting already: a shorter clock');
  p = pretend((m) => (m.load ? {} : { move: { t: 'build', i: 9 } })); ok(/not legal/.test(await fails(go(X.create(p.start)))) && p.log[p.log.length - 1] === 'stopped', 'an illegal answer is an error and stops the worker');
  let broken = true; p = pretend((m) => (broken ? { error: 'no file' } : m.load ? {} : good)); x = X.create(p.start); ok(/no file/.test(await fails(go(x))) && !x.ready && made(p) === 2, 'a worker that fails twice is an error'); broken = false; ok((await go(x)).t && made(p) === 3, 'and the next try starts a new one');
  let n = 0; p = pretend((m) => (m.load ? {} : n++ ? good : { error: 'hiccup' })); ok((await go(X.create(p.start))).t && made(p) === 2, 'one failure is tried again quietly');
  p = pretend(() => null); ok(/no answer/.test(await fails(go(X.create(p.start, 40)))), 'silence is an error');
  let away = true, over = false; p = pretend((m) => (m.load ? {} : null)); x = X.create(p.start, 60, () => away); const far = fails(go(x)).then((e) => { over = true; return e; }); await wait(1000); ok(!over && made(p) === 1, 'out of sight for long: not a failure'); away = false; ok(/no answer/.test(await far), 'back in sight the time runs again');
  p = pretend((m) => (m.load ? {} : null)); x = X.create(p.start); const s = fails(go(x)); await wait(20); x.stop(); ok(/stopped/.test(await s) && p.log[p.log.length - 1] === 'stopped' && made(p) === 1, 'a move nobody waits for is stopped');
  // the worker file: late questions have less time
  const src = fs.readFileSync(path.join(__dirname, '../js/expert-worker.js'), 'utf8'), ms = [], self = { postMessage() {}, SWExpertSearch: { think: (a, b, m) => { ms.push(m); return {}; } } }; new Function('self', 'importScripts', src)(self, () => {});
  for (const late of [0, 300, 60000, -9000]) self.onmessage({ data: { id: 1, q: {}, seed: 1, ms: 1100, sent: Date.now() - late } }); self.onmessage({ data: { id: 1, q: {}, seed: 1, ms: 0 } });
  ok(ms[0] > 1050 && Math.abs(ms[1] - 800) < 50 && ms[2] === 600 && ms[3] === 1100 && ms[4] === 0, `a late question has less time (${ms})`);
  finished = true; console.log(`${pass} passed, ${bad} failed`); process.exitCode = bad ? 1 : 0;
})();
