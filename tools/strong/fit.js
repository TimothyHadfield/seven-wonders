// Pilot, first step: Hard's weights fitted to the look-ahead's own picks (docs/strong-computer-plan.md).
//   data(seed0, slot, slots, games)   plays games and keeps each look-ahead pick, as a game can be replayed from its seed and picks
//   node tools/strong/fit.js <folder with fitdata-*.json> <out.json>    fits on most games, checks on the others
//   node tools/strong/fit.js planted   the fit itself is tested: picks made by other, known weights must be found again
// The model: a pick's chance = softmax of Hard's own value of each choice, divided by a temperature. All of Hard's numbers, a
// bonus per card colour and the temperature are free, held loosely at Hard's. Discard picks are not used.
'use strict';
const fs = require('fs'), path = require('path'), F = require('./fast.js'), A = require('./arena.js'), S = require('./search.js');
const SITE = S.halving(12, 8, 'soft', true, 0.5);
const RIVALS = [SITE, SITE, A.noisyPlayer(0.5), ...['medium', 'science', 'military', 'civilian'].map((k) => A.weighted(A.STYLES[k]))];   // mixed company, so the picks are not only answers to itself
const KEYS = Object.keys(F.HARD).filter((k) => typeof F.HARD[k] === 'number' && k !== 'noise' && k !== 'hp');
const START = [...KEYS.map((k) => F.HARD[k]), 0, 0, 0, 0, 0, 0, 0, 0], DIM = START.length;   // ..., 7 colours, log of the temperature
const weights = (w) => ({ ...F.HARD, ...Object.fromEntries(KEYS.map((k, i) => [k, w[i]])), like: w.slice(KEYS.length, KEYS.length + 7) });

// seats: two look-aheads at least; the others are drawn. Same seed, same table.
function company(seed) { const r = A.stream(seed, 90), p = Array.from({ length: 4 }, (_, i) => (i < 2 ? 0 : Math.floor(r() * RIVALS.length))); for (let i = 3; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; } return p; }
function data(seed0, slot, slots, games, minutes) {
  const t0 = Date.now(), out = [];
  for (let g = slot; g < games && Date.now() - t0 < minutes * 60000; g += slots) {
    const who = company(seed0 + g), log = [], keep = (pl) => (q, r, t) => { const m = pl(q, r, t); log.push(q.kind === 'discard' ? m : [m.k, m.i, m.L, m.R, m.coin]); return m; };
    A.game(who.map((k) => keep(RIVALS[k])), seed0 + g); out.push([seed0 + g, log]);
  }
  return out;
}
const list = (P, seat, W) => { const l = [], seen = new Set(), out = []; F.hard(P, seat, new F.Acts(), W, l); for (const x of l) { const k = x.k + ':' + x.c; if (!seen.has(k)) { seen.add(k); out.push(x); } } return out; };   // the order doesn't depend on the weights
// plays the kept games again and returns every look-ahead question with the choice it made
function questions(games, isLooker = (k) => RIVALS[k] === SITE) {
  const out = [];
  for (const [seed, log] of games) {
    let n = 0; const again = (looks) => (q) => {
      const a = log[n++]; if (q.kind === 'discard') return a; const m = { k: a[0], i: a[1], L: a[2], R: a[3], coin: a[4] };
      if (looks) { const l = list(q.S, q.seat, F.HARD), c = q.hand[m.i], y = l.findIndex((x) => x.k === m.k && x.c === c); if (y < 0) throw new Error('pick not found'); if (l.length > 1) out.push({ S: q.S, seat: q.seat, y }); }
      return m;
    };
    A.game(company(seed).map((k) => again(isLooker(k))), seed); if (n !== log.length) throw new Error('replay differs, seed ' + seed);
  }
  return out;
}
const vals = (q, w) => list(q.S, q.seat, weights(w)).map((x) => x.v);
function chances(v, T) { const m = Math.max(...v), e = v.map((x) => Math.exp((x - m) / T)), s = e.reduce((a, b) => a + b, 0); return e.map((x) => x / s); }
function judge(qs, w) { const T = Math.exp(w[DIM - 1]); let loss = 0, hit = 0; for (const q of qs) { const v = vals(q, w); loss -= Math.log(Math.max(1e-12, chances(v, T)[q.y])); if (v.indexOf(Math.max(...v)) === q.y) hit++; } return { loss: loss / qs.length, same: hit / qs.length }; }
function solve(M, b) { const n = b.length, a = M.map((r, i) => [...r, b[i]]); for (let i = 0; i < n; i++) { let p = i; for (let j = i + 1; j < n; j++) if (Math.abs(a[j][i]) > Math.abs(a[p][i])) p = j; [a[i], a[p]] = [a[p], a[i]]; for (let j = i + 1; j < n; j++) { const f = a[j][i] / a[i][i]; if (f) for (let k = i; k <= n; k++) a[j][k] -= f * a[i][k]; } } const x = Array(n); for (let i = n - 1; i >= 0; i--) { let s = a[i][n]; for (let k = i + 1; k < n; k++) s -= a[i][k] * x[k]; x[i] = s / a[i][i]; } return x; }
// damped Newton steps on the average log loss, with a loose hold at Hard's own numbers
const HOLD = 20, SIZE = START.map((x) => Math.max(0.5, Math.abs(x)));
const held = (qs, w) => judge(qs, w).loss + HOLD / qs.length / 2 * w.reduce((s, x, i) => s + ((x - START[i]) / SIZE[i]) ** 2, 0);
function fit(qs, free = Array(DIM).fill(true), steps = 8, say = () => {}) {
  let w = START.slice(), best = held(qs, w), damp = 1e-3;
  for (let it = 0; it < steps; it++) {
    const G = Array(DIM).fill(0), H = G.map(() => Array(DIM).fill(0)), T = Math.exp(w[DIM - 1]), use = START.map((_, i) => i).filter((i) => free[i]);
    for (const q of qs) {
      const v = vals(q, w), p = chances(v, T), J = START.map((_, d) => { if (!free[d]) return null; if (d === DIM - 1) return v.map((x) => -x / T); const h = 0.01 * SIZE[d], u = w.slice(); u[d] += h; return vals(q, u).map((x, j) => (x - v[j]) / h / T); });
      const mean = J.map((c) => (c ? c.reduce((s, x, j) => s + p[j] * x, 0) : 0));
      for (const a of use) { G[a] += mean[a] - J[a][q.y]; for (const b of use) if (b <= a) { let s = 0; for (let j = 0; j < p.length; j++) s += p[j] * J[a][j] * J[b][j]; H[a][b] += s - mean[a] * mean[b]; } }
    }
    const N = qs.length, M = use.map((a, i) => use.map((b) => (a >= b ? H[a][b] : H[b][a]) / N + (a === b ? HOLD / N / SIZE[a] ** 2 : 0))), g = use.map((a) => G[a] / N + HOLD / N * (w[a] - START[a]) / SIZE[a] ** 2);
    let good = false; for (let k = 0; k < 8 && !good; k++) { const s = solve(M.map((r, i) => r.map((x, j) => (i === j ? x * (1 + damp) + 1e-9 : x))), g), u = w.slice(); use.forEach((a, i) => { u[a] -= s[i]; }); const l = held(qs, u); if (l < best - 1e-6) { w = u; say(`step ${it + 1}: ${best.toFixed(4)} -> ${l.toFixed(4)}`); best = l; damp /= 5; good = true; } else damp = Math.max(damp, 1e-3) * 10; }
    if (!good) break;
  }
  return w;
}
// every 4th game is only looked at afterwards. Hard gets its own best temperature, so the comparison is about the weights
function learn(games, say) {
  const A1 = questions(games.filter((g) => g[0] % 4)), B1 = questions(games.filter((g) => g[0] % 4 === 0)), hard = fit(A1, START.map((_, i) => i === DIM - 1), 8), w = fit(A1, undefined, 8, say);
  return { games: games.length, fitOn: A1.length, checkOn: B1.length, hard: judge(B1, hard), fitted: judge(B1, w), fittedOnItsOwn: judge(A1, w), temperature: [Math.exp(hard[DIM - 1]), Math.exp(w[DIM - 1])], weights: weights(w), w };
}
module.exports = { data, learn, questions, KEYS, weights, START, fit, judge, company, list };
if (require.main === module) {
  if (process.argv[2] === 'planted') { // look-aheads are replaced by a Hard with other weights and a shaky hand
    const other = { ...F.HARD, like: [0, 0, 1.5, 0, -1, 0, 0], hate: F.HARD.hate * 3, coin: F.HARD.coin * 1.6 }, r = F.rng(5), games = [];
    const pl = (q) => { if (q.kind === 'discard') return F.hardDiscard(q.S, q.seat); const l = list(q.S, q.seat, other), p = chances(l.map((x) => x.v), 0.5); let u = r(), i = 0; while (i < p.length - 1 && (u -= p[i]) > 0) i++; return l[i]; };
    for (let g = 0; g < 120; g++) { const log = [], seed = 50900000 + g; A.game(company(seed).map((k) => (q) => { const m = RIVALS[k] === SITE ? pl(q) : A.hardPlayer(q); log.push(q.kind === 'discard' ? m : [m.k, m.i, m.L, m.R, m.coin]); return m; }), seed); games.push([seed, log]); }
    const o = learn(games, console.log), W = o.weights; console.log(JSON.stringify({ fitOn: o.fitOn, checkOn: o.checkOn, hard: o.hard, fitted: o.fitted, temperature: o.temperature }), '\nblue', W.like[2].toFixed(2), '(1.5) red', W.like[4].toFixed(2), '(-1) hate', W.hate.toFixed(2), `(${other.hate.toFixed(2)}) coin`, W.coin.toFixed(2), `(${other.coin.toFixed(2)})`);
  } else {
    const games = [], walk = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach((e) => { const f = path.join(d, e.name); if (e.isDirectory()) walk(f); else if (/^fitdata-\d+\.json$/.test(e.name)) games.push(...JSON.parse(fs.readFileSync(f, 'utf8')).games); });
    walk(process.argv[2]); games.sort((a, b) => a[0] - b[0]); const o = learn(games, console.log); fs.writeFileSync(process.argv[3], JSON.stringify(o, null, 1)); console.log(JSON.stringify(o));
  }
}
