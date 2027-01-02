// One game between computers, dealt by the site's own engine. Every player is asked with a "seat view" only:
//   q = {S: the public table + its own hand, info: what it may know, kind: 'pick'|'seventh'|'discard', seat, done, ended, pile}
// The hidden cards stay in here. The ages to come have no order until they are dealt (a separate random stream), so
// there is nothing to peek at but the other hands. `truth` goes only to a player marked .peeks (the planted cheats).
'use strict';
const E = require('../../js/engine.js'), F = require('./fast.js'), { Info, shuffle, fill } = require('./info.js');
const stream = (seed, k) => F.rng((Math.imul(seed ^ 0x5bd1e995, 0x9E3779B1) ^ Math.imul(k + 77, 0x85EBCA6B)) >>> 0);

const hardPlayer = (q) => { if (q.kind === 'discard') return F.hardDiscard(q.S, q.seat); const A = new F.Acts(); F.hard(q.S, q.seat, A); return pickOf(A, q.seat); };
// Hard with a shaky hand: the site's own noise formula. About as strong as Hard, but nobody can know its next pick.
const noisyPlayer = (noise) => (q, r) => { if (q.kind === 'discard') return F.hardDiscard(q.S, q.seat); const A = new F.Acts(); F.hard(q.S, q.seat, A, { ...F.HARD, noise, rand: r }); return pickOf(A, q.seat); };
// Any weights as a player. STYLES: the site's Medium, and Hards in love with one colour (brown, grey, blue, yellow, red, green, purple).
const weighted = (W) => (q, r) => { const X = W.noise ? { ...W, rand: r } : W; if (q.kind === 'discard') return F.hardDiscard(q.S, q.seat, X); const A = new F.Acts(); F.hard(q.S, q.seat, A, X); return pickOf(A, q.seat); };
const fond = (col, pts) => ({ ...F.HARD, like: [0, 1, 2, 3, 4, 5, 6].map((c) => (c === col ? pts : 0)) });
const STYLES = { medium: require('../../js/bots.js').BASE, science: fond(5, 4), military: fond(4, 4), civilian: fond(2, 4) };
const pickOf = (A, s) => ({ k: A.k[s], i: A.i[s], L: A.L[s], R: A.R[s], coin: A.coin[s] });

// what one seat is shown
function ask(S, seat, kind, info, done, ended) {
  const P = S.clone().hideAll(), q = { S: P, info, kind, seat, done, ended, n: S.n, age: S.age };
  if (kind === 'discard') {
    const seen = new Set(); q.pile = [];
    for (let i = 0; i < S.dn; i++) { const c = S.disc[i], nm = S.T.card[c].name; if (S.name[seat * F.NAMES + nm] || seen.has(nm)) continue; seen.add(nm); q.pile.push(c); }
    info.seePile(S.age, S.turn, q.pile); q.table = S.dn; P.disc.set(q.pile); P.dn = q.pile.length;
  } else { const o = S.org(seat) * 7; q.hand = Array.from(S.hand.subarray(o, o + S.hn[o / 7])); P.hand.set(q.hand, o); }
  return q;
}
function legal(q, m) {
  if (q.kind === 'discard') return m === -1 || q.pile.includes(m);
  const list = []; F.hard(q.S, q.seat, new F.Acts(), F.HARD, list); return list.some((x) => x.k === m.k && x.i === m.i && x.L === m.L && x.R === m.R && x.coin === m.coin);
}
// players[seat] = function(q, rand). Returns {score, coins, share} (share = each seat's part of the win). watch(q, truth) sees every question (tests).
function game(players, seed, o = {}) {
  const n = players.length, S = F.fromSite(E.newGame({ ed: o.ed || 1, n, seed, sides: o.sides || 'random' })), T = S.T, later = stream(seed, 50), A = new F.Acts();
  const rs = players.map((_, i) => stream(seed, i)), info = players.map((_, i) => new Info(T, n, i)), time = o.time;
  const put = (seat, kind, done, ended) => {
    const q = ask(S, seat, kind, info[seat], done, ended); if (o.watch) o.watch(q, S);
    const t0 = time ? performance.now() : 0, m = players[seat](q, rs[seat], players[seat].peeks ? S : null);
    if (time) { const d = performance.now() - t0, t = time[seat]; t.ms += d; t.n++; if (d > t.max) t.max = d; }
    if (players[seat] !== hardPlayer && !legal(q, m)) throw new Error(`illegal move from seat ${seat}, seed ${seed}: ${JSON.stringify(m)}`);
    return m;
  };
  const set = (s, m) => { A.k[s] = m.k; A.i[s] = m.i; A.L[s] = m.L; A.R[s] = m.R; A.coin[s] = m.coin; };
  const shown = (s) => ({ kind: A.k[s] === F.SELL ? 3 : A.k[s] === F.WONDER ? 2 : 0, card: A.k[s] >= F.WONDER ? -1 : A.c[s] });
  let age = 1;
  while (S.phase !== F.OVER) {
    const a = S.age, t = S.turn;
    if (S.phase === F.PICK) {
      for (let s = 0; s < n; s++) { const h = S.org(s); info[s].see(a, t, S.hand.subarray(h * 7, h * 7 + S.hn[h])); }
      const m = [], z = o.late;
      if (z !== undefined) { // seat z has chosen: NOW draw again everything it can't know, so a peek before this is worth nothing (only among players without a memory)
        m[z] = put(z, 'pick', t - 1, false); const h = S.org(z) * 7, own = S.hand.slice(h, h + 7), dn = S.dn; fill(S, info[z].prepare(a, t - 1, false), later); S.hand.set(own, h); if (S.dn !== dn) throw new Error('pile size changed');
        for (let s = 0; s < n; s++) { const g = S.org(s); info[s].see(a, t, S.hand.subarray(g * 7, g * 7 + S.hn[g])); }
      }
      for (let s = 0; s < n; s++) if (s !== z) m[s] = put(s, 'pick', t - 1, false); m.forEach((x, s) => set(s, x)); S.play(A, -1);
      const rows = m.map((_, s) => shown(s)); for (let s = 0; s < n; s++) { info[s].saw(a, t, rows); info[s].did(a, t, rows[s].kind, A.c[s]); }
    } else if (S.phase === F.SEVENTH) {
      const s = S.who; set(s, put(s, 'seventh', 6, false)); S.play(A, s);
      const rows = []; rows[s] = shown(s); for (let j = 0; j < n; j++) info[j].saw(a, 7, rows); info[s].did(a, 7, rows[s].kind, A.c[s]);
    } else {
      const s = S.who, ended = S.hn[S.org(0)] === 0, c = put(s, 'discard', t, ended); S.takeDiscard(c);
      if (c >= 0) for (let j = 0; j < n; j++) info[j].freeBuild(a, t, c, s);
    }
    if (S.age !== age) { // a new age was dealt: shuffle it now, from a stream nobody's computer can reach
      age = S.age; const d = T.deck[n][age].slice(); if (age === 3) d.push(...shuffle(T.guilds.slice(), later).slice(0, n + 2));
      S.hand.set(shuffle(d, later)); S.hn.fill(7, 0, n);
    }
  }
  const score = Array.from({ length: n }, (_, s) => S.score(s)), best = Math.max(...score), top = score.map((x, s) => (x === best ? S.coins[s] : -1)), mc = Math.max(...top), w = top.filter((x) => x === mc).length;
  return { score, coins: Array.from(S.coins.subarray(0, n)), share: top.map((x) => (x === mc ? 1 / w : 0)) };
}
// One seed, n games: `one` sits once in every seat among copies of `field`. Returns [win share of `one`, its points minus the field's average, share of rivals it finished ahead of].
function table(one, field, n, seed, o = {}) {
  let w = 0, d = 0, ahead = 0;
  for (let s = 0; s < n; s++) {
    const players = Array(n).fill(field); players[s] = one; const time = o.time && players.map((_, i) => (i === s ? o.time : o.timeField));
    const g = game(players, seed, { ...o, late: o.late ? s : undefined, time }); w += g.share[s]; d += g.score[s] - (g.score.reduce((a, b) => a + b, 0) - g.score[s]) / (n - 1);
    for (let j = 0; j < n; j++) if (j !== s) ahead += (g.score[s] > g.score[j] || (g.score[s] === g.score[j] && g.coins[s] > g.coins[j]) ? 1 : g.score[s] === g.score[j] && g.coins[s] === g.coins[j] ? 0.5 : 0) / (n - 1);
  }
  return [w / n, d / n, ahead / n];
}
// 95% interval over seeds, not games
function summary(rows, n) {
  const N = rows.length, st = (k) => { const m = rows.reduce((s, r) => s + r[k], 0) / N, v = rows.reduce((s, r) => s + (r[k] - m) ** 2, 0) / Math.max(1, N - 1); return [m, 1.96 * Math.sqrt(v / N)]; };
  const [w, wi] = st(0), [d, di] = st(1), [a] = st(2), f = (x) => +(100 * x).toFixed(1);
  return { games: N * n, win: f(w), lo: f(w - wi), hi: f(w + wi), points: +d.toFixed(2), pointsCi: +di.toFixed(2), ahead: f(a) };
}
// A player in total isolation: its own copy of the code, one line of text in, one line of text out, random numbers that have
// nothing to do with the game's seed. Whatever it knows is in that text.
function isolated(make) {
  const own = {}, Module = require('module'), path = require('path');
  for (const k of Object.keys(require.cache)) if (path.dirname(k) === __dirname) { own[k] = require.cache[k]; delete require.cache[k]; }
  const X = require('./search.js'), I = require('./info.js'), G = require('./fast.js');
  for (const k of Object.keys(require.cache)) if (path.dirname(k) === __dirname) delete require.cache[k]; Object.assign(require.cache, own); void Module;
  const player = make(X), r = G.rng(require('crypto').randomBytes(4).readUInt32LE());
  const inside = (text) => { const m = JSON.parse(text), T = G.tables(m.ed), S = new G.State(T, m.n); S.all.set(m.all); S.W = m.wonders.map(([w, s]) => T.wonder[w][s]); Object.assign(S, m.at); const info = Object.assign(new I.Info(T, m.n, m.seat), m.info); return JSON.stringify(player({ S, info, kind: m.kind, seat: m.seat, done: m.done, ended: m.ended, n: m.n, age: m.at.age, hand: m.hand, pile: m.pile }, r)); };
  return (q) => JSON.parse(inside(text(q)));
}
// a question as text: everything a player is told
function text(q) {
  const { S, info } = q, T = S.T, name = (w) => { for (const k in T.wonder) for (const s of ['A', 'B']) if (T.wonder[k][s] === w) return [k, s]; };
  return JSON.stringify({ ed: T.ed, n: S.n, all: Array.from(S.all), wonders: S.W.map(name), at: { age: S.age, turn: S.turn, phase: S.phase, who: S.who, dn: S.dn, after: S.after }, kind: q.kind, seat: q.seat, done: q.done, ended: q.ended, hand: q.hand, pile: q.pile, info: { hands: info.hands, acts: info.acts, mine: info.mine, taken: info.taken, pile: info.pile, pileAt: info.pileAt } });
}
module.exports = { ask, text, isolated, game, table, summary, stream, hardPlayer, noisyPlayer, weighted, STYLES, pickOf };
