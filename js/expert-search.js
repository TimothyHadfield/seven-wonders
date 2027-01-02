/* The Expert's thinking. Runs in js/expert-worker.js and in tests, never in the page.
 *   SWExpertSearch.think(question, seed, ms)  -> the move, as js/engine.js wants it, plus `played` (games looked at)
 * The question comes from js/expert.js and holds only what that seat may know.
 *
 * 1. the base game's rules and Hard once more on flat arrays (about 40 times faster than js/engine.js + js/bots.js).
 *    tests/expert.test.js replays whole games through both.
 * 2. what one seat may know (Info), and made-up hands, pile and later ages that fit it (fill).
 * 3. the look-ahead: its 12 best moves by Hard's numbers, each played to the end of the game in the same made-up worlds,
 *    everybody on Hard with a shaky hand; the weaker half drops out until one is left.
 * Measured on branch strong-computer (tools/strong, docs/strong-computer-plan.md) as halving(12, 8, 'soft', true, 0.5). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./cards.js'), require('./bots.js'));
  else root.SWExpertSearch = factory(root.SWCards, root.SWBots);
})(typeof self !== 'undefined' ? self : this, function (Cards, Bots) {
'use strict';
const HARD = Bots.HARD;

// ================================================================== the rules and Hard
const RES = 'CGLOPSW';                       // alphabetical: the site's payment search goes through a cost in this order
const RAWM = bits('COSW'), MANM = bits('GLP');
const COL = ['brown', 'grey', 'blue', 'yellow', 'red', 'green', 'purple'];
const SCI = ['compass', 'gear', 'tablet'];
const PICK = 0, SEVENTH = 1, DISCARD = 2, OVER = 3;
const BUILD = 0, OLY = 1, WONDER = 2, SELL = 3;
const F_AGE = 1, F_COLOR = 2, F_FIRST = 4, F_LAST = 8, F_COPY = 16, F_SEVENTH = 32, F_DISCARD = 64;
const WIN = [0, 1, 3, 5];
function bits(s) { let m = 0; for (const r of s) m |= 1 << RES.indexOf(r); return m; }
const POP = new Uint8Array(128); for (let i = 1; i < 128; i++) POP[i] = POP[i >> 1] + (i & 1);
const LOW = new Uint8Array(128); for (let i = 1; i < 128; i++) { let k = 0; while (!(i >> k & 1)) k++; LOW[i] = k; }

function rng(seed) { let s = seed >>> 0; return () => { let t = (s = (s + 0x6D2B79F5) >>> 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// best science score with w free symbols
const SB = new Uint16Array(7 * 7 * 7 * 5);
for (let a = 0; a < 7; a++) for (let b = 0; b < 7; b++) for (let c = 0; c < 7; c++) for (let w = 0; w < 5; w++) {
  let m = 0;
  for (let x = 0; x <= w; x++) for (let y = 0; x + y <= w; y++) { const A = a + x, B = b + y, C = c + w - x - y; m = Math.max(m, A * A + B * B + C * C + 7 * Math.min(A, B, C)); }
  SB[((a * 7 + b) * 7 + c) * 5 + w] = m;
}

function costOf(res) { const need = new Uint8Array(7); for (const r of res) need[RES.indexOf(r)]++; const ls = [0, 1, 2, 3, 4, 5, 6].filter((q) => need[q]); return { ls: Uint8Array.from(ls), ct: Uint8Array.from(ls, (q) => need[q]), mask: bits(res) }; }
const cache = {};
// static tables of one edition
function tables(ed) {
  if (cache[ed]) return cache[ed];
  const D = Cards.EDITIONS[ed], L = D.list, names = [...new Set(L.map((c) => c.name))];
  const T = { ed, D, C: L.length, N: names.length, id: L.map((c) => c.id), idx: {}, card: [] };
  L.forEach((c, i) => { T.idx[c.id] = i; });
  T.card = L.map((c, i) => {
    const e = c.e;
    const units = !e.prod ? [] : e.prod.includes('/') ? [bits(e.prod.replace(/\//g, ''))] : e.prod.split('').map(bits);
    return { i, name: names.indexOf(c.name), age: c.age, col: COL.indexOf(c.color), coin: c.coin, ...costOf(c.res), from: c.from.map((n) => names.indexOf(n)), to: c.to.length,
      units, trad: c.color === 'brown' || c.color === 'grey', vp: e.vp || 0, sh: e.sh || 0, sci: e.sci ? SCI.indexOf(e.sci) : -1, wild: e.wild ? 1 : 0, coins: e.coins || 0,
      trade: e.trade ? { L: e.trade.raw ? e.trade.raw.includes('L') : e.trade.man.includes('L'), R: e.trade.raw ? e.trade.raw.includes('R') : e.trade.man.includes('R'), raw: !!e.trade.raw } : null,
      per: e.per ? e.per.map((p) => ({ of: p.of === 'stage' ? 7 : p.of === 'defeat' ? 8 : COL.indexOf(p.of), S: p.who.includes('S'), N: p.who.includes('N'), coin: p.coin || 0, vp: p.vp || 0 })) : null,
      deco: e.deco || 0, perVp: !!(c.color === 'yellow' && e.per && e.per.some((p) => p.vp)) };
  });
  const stage = ([res, e]) => ({ ...costOf(res), vp: e.vp || 0, sh: e.sh || 0, coins: e.coins || 0, any: e.any === 'raw' ? RAWM : e.any === 'man' ? MANM : 0, wild: e.wild ? 1 : 0, tradeRaw: !!e.tradeRaw,
    free: e.free || '', discard: !!e.discard, seventh: !!e.seventh, copy: !!e.copy,
    flag: (e.free === 'age' ? F_AGE : e.free === 'color' ? F_COLOR : e.free === 'first' ? F_FIRST : e.free === 'last' ? F_LAST : 0) | (e.copy ? F_COPY : 0) | (e.seventh ? F_SEVENTH : 0) | (e.discard ? F_DISCARD : 0) });
  T.wonder = {};
  for (const w of Cards.WONDER_IDS) T.wonder[w] = { res: bits(D.wonders[w].res), A: D.wonders[w].A.map(stage), B: D.wonders[w].B.map(stage) };
  T.guilds = Cards.guilds(ed).map((id) => T.idx[id]);
  T.deck = []; for (let n = 3; n <= 7; n++) T.deck[n] = [null, 1, 2, 3].map((a) => (a ? Cards.ageDeck(ed, a, n).map((id) => T.idx[id]) : null));
  return (cache[ed] = T);
}

const NAMES = 84, OWNF = 8, TRF = 8;
// one block of memory, so copying a position is one call
const LAY = [['ownFr', Float64Array, 49], ['coins', Int16Array, 7], ['mil', Int16Array, 7], ['vp', Int16Array, 7],
  ['stages', Uint8Array, 7], ['oly', Uint8Array, 7], ['sh', Uint8Array, 7], ['def', Uint8Array, 7], ['wild', Uint8Array, 7], ['flag', Uint8Array, 7], ['prL', Uint8Array, 7], ['prR', Uint8Array, 7], ['prM', Uint8Array, 7],
  ['sci', Uint8Array, 21], ['col', Uint8Array, 49], ['name', Uint8Array, 7 * NAMES],
  ['ownFix', Uint8Array, 49], ['ownCnt', Uint8Array, 49], ['ownN', Uint8Array, 7], ['ownFlex', Uint8Array, 7 * OWNF], ['trFix', Uint8Array, 49], ['trCnt', Uint8Array, 49], ['trN', Uint8Array, 7], ['trFlex', Uint8Array, 7 * TRF],
  ['yN', Uint8Array, 7], ['y', Uint8Array, 42], ['gN', Uint8Array, 7], ['g', Uint8Array, 70],
  ['hn', Uint8Array, 7], ['hand', Uint8Array, 49], ['disc', Uint8Array, 160], ['deck', Uint8Array, 4 * 49]];
const SIZE = LAY.reduce((s, [, T, n]) => s + T.BYTES_PER_ELEMENT * n, 0);

class State {
  constructor(T, n) {
    const buf = new ArrayBuffer(SIZE); this.all = new Uint8Array(buf); let o = 0;
    for (const [k, A, len] of LAY) { this[k] = new A(buf, o, len); o += A.BYTES_PER_ELEMENT * len; }
    this.T = T; this.n = n; this.W = null; this.age = 1; this.turn = 1; this.phase = PICK; this.who = -1; this.dn = 0; this.after = -1;
  }
  copy(o) { this.all.set(o.all); this.T = o.T; this.n = o.n; this.W = o.W; this.age = o.age; this.turn = o.turn; this.phase = o.phase; this.who = o.who; this.dn = o.dn; this.after = o.after; return this; }
  clone() { return new State(this.T, this.n).copy(this); }
  // what everybody at the table sees: no hands, no decks, nothing of the discard pile but its size
  hideAll() { this.hand.fill(0); this.deck.fill(0); this.disc.fill(0); return this; }
  left(i) { return i + 1 === this.n ? 0 : i + 1; }
  right(i) { return i === 0 ? this.n - 1 : i - 1; }
  org(seat) { const t = (this.turn - 1) % this.n; return (this.age === 2 ? seat + t : seat - t + this.n) % this.n; }
  setup(wonders) {   // [[id, side], ...]
    const T = this.T; this.W = wonders.map(([w, s]) => T.wonder[w][s]);
    this.coins.fill(3, 0, this.n); this.prL.fill(2); this.prR.fill(2); this.prM.fill(2);
    wonders.forEach(([w], i) => { this.slot(i, T.wonder[w].res, true); });
  }
  slot(p, m, trad) {
    const k = POP[m];
    if (k === 1) this.ownFix[p * 7 + LOW[m]]++; else this.ownFlex[p * OWNF + this.ownN[p]++] = m;
    if (trad) { if (k === 1) this.trFix[p * 7 + LOW[m]]++; else this.trFlex[p * TRF + this.trN[p]++] = m; }
    for (let r = 0; r < 7; r++) if (m >> r & 1) { this.ownCnt[p * 7 + r]++; this.ownFr[p * 7 + r] += 1 / k; if (trad) this.trCnt[p * 7 + r]++; }
  }
  place(p, c) {      // card c into city p (no coins)
    const k = this.T.card[c];
    this.name[p * NAMES + k.name] = 1; this.col[p * 7 + k.col]++; this.sh[p] += k.sh; this.wild[p] += k.wild; this.vp[p] += k.vp;
    if (k.sci >= 0) this.sci[p * 3 + k.sci]++;
    for (let i = 0; i < k.units.length; i++) this.slot(p, k.units[i], k.trad);
    if (k.trade) { if (k.trade.raw) { if (k.trade.L) this.prL[p] = 1; if (k.trade.R) this.prR[p] = 1; } else this.prM[p] = 1; }
    if (k.perVp) this.y[p * 6 + this.yN[p]++] = c;
    if (k.col === 6) this.g[p * 10 + this.gN[p]++] = c;
  }
  stage(p) {         // the next wonder stage goes up (no coins); returns it
    const s = this.W[p][this.stages[p]++];
    this.vp[p] += s.vp; this.sh[p] += s.sh; this.wild[p] += s.wild; this.flag[p] |= s.flag;
    if (s.any) this.slot(p, s.any, false);
    if (s.tradeRaw) { this.prL[p] = 1; this.prR[p] = 1; }
    return s;
  }
  count(p, pe) {
    let n = 0; const of = pe.of, a = of === 7 ? this.stages : of === 8 ? this.def : null;
    if (a) { if (pe.S) n += a[p]; if (pe.N) n += a[this.left(p)] + a[this.right(p)]; } else { if (pe.S) n += this.col[p * 7 + of]; if (pe.N) n += this.col[this.left(p) * 7 + of] + this.col[this.right(p) * 7 + of]; }
    return n;
  }
  coinsFrom(p, c) { const k = this.T.card[c]; let g = k.coins; if (k.col === 3 && k.per) for (const pe of k.per) if (pe.coin) g += pe.coin * this.count(p, pe); return g; }
  sb(p, extra) { return SB[((this.sci[p * 3] * 7 + this.sci[p * 3 + 1]) * 7 + this.sci[p * 3 + 2]) * 5 + this.wild[p] + extra]; }
  guildPts(p, c) { const k = this.T.card[c]; let v = 0; if (k.per) for (const pe of k.per) if (pe.vp) v += pe.vp * this.count(p, pe); if (k.deco && this.stages[p] >= this.W[p].length) v += k.deco; return v; }
  // everything but military
  points(p) {
    let v = Math.floor(this.coins[p] / 3) + this.vp[p]; const base = this.sb(p, 0); v += base;
    for (let i = 0; i < this.yN[p]; i++) for (const pe of this.T.card[this.y[p * 6 + i]].per) if (pe.vp) v += pe.vp * this.count(p, pe);
    for (let i = 0; i < this.gN[p]; i++) v += this.guildPts(p, this.g[p * 10 + i]);
    if (this.flag[p] & F_COPY) {
      let best = 0;
      for (const q of [this.left(p), this.right(p)]) for (let i = 0; i < this.gN[q]; i++) {
        const c = this.g[q * 10 + i], k = this.T.card[c]; if (this.name[p * NAMES + k.name]) continue;
        const gain = k.wild ? this.sb(p, 1) - base : this.guildPts(p, c); if (gain > best) best = gain;
      }
      v += best;
    }
    return v;
  }
  score(p) { return this.points(p) + this.mil[p]; }

  // ---- moves: everybody's choice of the turn at once
  play(A, one) {      // A = Acts; one >= 0: only that seat (Babylon's seventh card)
    const n = this.n, gain = GAIN; gain.fill(0); let halik = -1;
    const from = one >= 0 ? one : 0, to = one >= 0 ? one + 1 : n;
    for (let s = from; s < to; s++) {
      const k = A.k[s]; if (k === SELL) continue;
      this.coins[s] -= A.coin[s] + A.L[s] + A.R[s]; gain[this.left(s)] += A.L[s]; gain[this.right(s)] += A.R[s];
    }
    for (let s = from; s < to; s++) {
      const o = this.org(s) * 7, h = this.hand, i = A.i[s], c = h[o + i], m = --this.hn[o / 7];
      for (let j = i; j < m; j++) h[o + j] = h[o + j + 1];
      A.c[s] = c; const k = A.k[s];
      if (k === SELL) { this.disc[this.dn++] = c; gain[s] += 3; } else if (k === WONDER) { const st = this.stage(s); gain[s] += st.coins; if (st.discard && halik < 0) halik = s; } else { this.place(s, c); if (k === OLY) this.oly[s] = this.age; }
    }
    for (let s = from; s < to; s++) if (A.k[s] === BUILD || A.k[s] === OLY) gain[s] += this.coinsFrom(s, A.c[s]);
    for (let s = 0; s < n; s++) this.coins[s] += gain[s];
    if (one >= 0) return this.finishAge();
    if (this.turn < 6) { if (halik >= 0 && this.anyDiscard(halik)) { this.phase = DISCARD; this.who = halik; } else this.turn++; return; }
    this.after = halik;
    for (let s = 0; s < n; s++) if (this.flag[s] & F_SEVENTH && this.hn[this.org(s)] === 1) { this.phase = SEVENTH; this.who = s; return; }
    this.finishAge();
  }
  anyDiscard(p) { for (let i = 0; i < this.dn; i++) if (!this.name[p * NAMES + this.T.card[this.disc[i]].name]) return true; return false; }
  finishAge() {
    for (let s = 0; s < this.n; s++) { const o = this.org(s); while (this.hn[o]) this.disc[this.dn++] = this.hand[o * 7 + --this.hn[o]]; }
    const h = this.after; this.after = -1;
    if (h >= 0 && this.anyDiscard(h)) { this.phase = DISCARD; this.who = h; return; }
    this.endAge();
  }
  takeDiscard(c) {    // the free build; c < 0 = nothing
    const p = this.who;
    if (c >= 0) for (let i = 0; i < this.dn; i++) if (this.disc[i] === c) { this.dn--; for (let j = i; j < this.dn; j++) this.disc[j] = this.disc[j + 1]; this.place(p, c); this.coins[p] += this.coinsFrom(p, c); break; }
    this.phase = PICK; this.who = -1;
    if (this.hn[this.org(0)] > 0) this.turn++; else this.endAge();
  }
  endAge() {
    for (let i = 0; i < this.n; i++) for (const j of [this.left(i), this.right(i)]) if (this.sh[i] > this.sh[j]) this.mil[i] += WIN[this.age]; else if (this.sh[i] < this.sh[j]) { this.mil[i]--; this.def[i]++; }
    if (this.age === 3) { this.phase = OVER; this.who = -1; return; }
    this.age++; this.turn = 1; this.phase = PICK; this.who = -1; this.deal();
  }
  deal() { const n = this.n; this.hand.set(this.deck.subarray(this.age * 49, this.age * 49 + n * 7)); this.hn.fill(7, 0, n); }
}
const GAIN = new Int16Array(7);
class Acts { constructor() { this.k = new Uint8Array(7); this.i = new Uint8Array(7); this.c = new Uint8Array(7); this.L = new Uint8Array(7); this.R = new Uint8Array(7); this.coin = new Uint8Array(7); } }

// ------------------------------------------------------------------ the cheapest payment, the site's first choice
let PL = 0, PR = 0, bT = 0, bD = 0, gn = 0, nn = 0, curL = 0, curR = 0, curM = 0;
const gm = new Uint8Array(40), gc = new Uint8Array(40), go = new Uint8Array(40), NEED = new Uint8Array(16), fl = new Uint8Array(7);
function dfs(i, minG, l, r) {
  const t = l + r; if (t > bT) return; const d = l > r ? l - r : r - l; if (t === bT && d >= bD) return;
  if (i === nn) { bT = t; bD = d; PL = l; PR = r; return; }
  const q = NEED[i], b = 1 << q, raw = RAWM & b;
  for (let k = i > 0 && NEED[i - 1] === q ? minG : 0; k < gn; k++) {
    if (!gc[k] || !(gm[k] & b)) continue;
    gc[k]--;
    const o = go[k]; if (o === 0) dfs(i + 1, k, l, r); else if (o === 1) dfs(i + 1, k, l + (raw ? curL : curM), r); else dfs(i + 1, k, l, r + (raw ? curR : curM));
    gc[k]++;
  }
}
function group(m, o, from) { for (let k = from; k < gn; k++) if (gm[k] === m && go[k] === o) { gc[k]++; return; } gm[gn] = m; gc[gn] = 1; go[gn++] = o; }
// can seat p cover this cost (a card or a stage) with at most `money` coins for the neighbours? Leaves the coins in PL, PR.
function pay(S, p, k, money) {
  PL = 0; PR = 0; const ls = k.ls, ct = k.ct, N = ls.length, P7 = p * 7, l = S.left(p), r = S.right(p), L7 = l * 7, R7 = r * 7; let miss = 0;
  for (let i = 0; i < N; i++) { // most questions end here: everything at home, or not to be had at all
    const q = ls[i], x = ct[i] - S.ownFix[P7 + q];
    if (x > 0) { if (x > S.ownCnt[P7 + q] - S.ownFix[P7 + q] + S.trCnt[L7 + q] + S.trCnt[R7 + q]) return false; miss += x; }
  }
  if (!miss) return true;
  const fn = S.ownN[p], mask = k.mask; if (miss - fn > money) return false;
  let flex = 0; fl.fill(0); miss = 0;
  for (let i = 0; i < fn; i++) { const m = S.ownFlex[p * OWNF + i] & mask; if (m) { if (POP[m] === 1) fl[LOW[m]]++; else flex++; } }
  nn = 0;
  for (let i = 0; i < N; i++) { const q = ls[i]; for (let x = ct[i] - S.ownFix[P7 + q] - fl[q]; x > 0; x--) NEED[nn++] = q; }
  if (!nn) return true;
  if (nn - flex > money) return false;
  gn = 0;
  if (flex) for (let len = 2; len <= 4; len++) for (let i = 0; i < fn; i++) { const m = S.ownFlex[p * OWNF + i] & mask; if (m && POP[m] === len) group(m, 0, 0); }
  const g0 = gn;
  for (let side = 1; side <= 2; side++) {
    const j = side === 1 ? l : r, J7 = j * 7;
    for (let i = 0; i < N; i++) { const q = ls[i]; if (!S.trFix[J7 + q]) continue; gm[gn] = 1 << q; gc[gn] = S.trFix[J7 + q]; go[gn++] = side; }
    for (let i = 0; i < S.trN[j]; i++) { const m = S.trFlex[j * TRF + i] & mask; if (m && POP[m] === 1) group(m, side, g0); }
  }
  for (let side = 1; side <= 2; side++) { const j = side === 1 ? l : r; for (let i = 0; i < S.trN[j]; i++) { const m = S.trFlex[j * TRF + i] & mask; if (POP[m] === 2) group(m, side, g0); } }
  curL = S.prL[p]; curR = S.prR[p]; curM = S.prM[p];
  bT = money; bD = 99; PL = -1; dfs(0, 0, 0, 0);
  return PL >= 0;
}
let BC = 0;   // coins to the bank of the last successful buildCost
function buildCost(S, p, c) {
  const k = S.T.card[c], N = p * NAMES; BC = 0; PL = 0; PR = 0;
  if (S.name[N + k.name]) return false;
  for (let i = 0; i < k.from.length; i++) if (S.name[N + k.from[i]]) return true;
  const f = S.flag[p];
  if (f & (F_COLOR | F_FIRST | F_LAST)) { if (f & F_COLOR && !S.col[p * 7 + k.col]) return true; if (f & F_FIRST && S.turn === 1 && S.phase === PICK) return true; if (f & F_LAST && S.turn === 6 && S.phase === PICK) return true; }
  if (k.coin > S.coins[p] || !pay(S, p, k, S.coins[p] - k.coin)) return false;
  BC = k.coin; return true;
}
function stageCost(S, p) { const s = S.W[p][S.stages[p]]; return !!s && pay(S, p, s, S.coins[p]); }

// ------------------------------------------------------------------ Hard (js/bots.js), same numbers
function prodValue(S, p, k, W) {
  const near1 = S.left(p) * 7, near2 = S.right(p) * 7; let v = 0;
  for (let i = 0; i < k.length; i++) {
    const m = k[i]; let best = 0;
    for (let r = 0; r < 7; r++) if (m >> r & 1) {
      const raw = RAWM >> r & 1, base = S.age === 1 ? (raw ? W.raw1 : W.man1) : S.age === 2 ? (raw ? W.raw2 : W.man2) : 0.15;
      const x = base / (1 + S.ownFr[p * 7 + r] * W.dim) * (S.trCnt[near1 + r] + S.trCnt[near2 + r] > 0 ? W.near : 1); if (x > best) best = x;
    }
    v += best * (POP[m] > 1 ? 1.15 : 1);
  }
  return v;
}
function milDelta(S, p, add, W) {
  if (!add) return 0;
  const mine = S.sh[p], conf = 0.45 + 0.09 * S.turn; let v = 0;
  for (let s = 0; s < 2; s++) {
    const th = S.sh[s ? S.right(p) : S.left(p)];
    for (let a = S.age; a <= 3; a++) { const d = (mine + add > th ? WIN[a] : mine + add < th ? -1 : 0) - (mine > th ? WIN[a] : mine < th ? -1 : 0); v += d * (a === S.age ? W.milNow * conf : W.milLater); }
  }
  return v;
}
function sciDelta(S, p, sym, wild, W) {
  const now = S.sb(p, 0); if (sym >= 0) S.sci[p * 3 + sym]++; const after = S.sb(p, wild); if (sym >= 0) S.sci[p * 3 + sym]--;
  return (after - now) * (S.age === 3 ? 1 : W.sciMul) + (S.age === 1 ? W.sci1 : S.age === 2 ? W.sci2 : 0);
}
const coinValue = (S, p, W) => W.coin + (S.coins[p] < 4 && S.age < 3 ? W.low : 0);
function countWith(S, p, pe, k) { return S.count(p, pe) + (pe.S && pe.of === k.col ? 1 : 0); }
function cardValue(S, p, c, W) {
  const k = S.T.card[c]; let v = 0;
  if (k.vp) v += k.vp * W.vpMul;
  if (k.units.length) v += prodValue(S, p, k.units, W) * (k.trad ? 1.05 : 1);
  if (k.sh) v += milDelta(S, p, k.sh, W);
  if (k.sci >= 0 || k.wild) v += sciDelta(S, p, k.sci, k.wild, W);
  if (k.coins) v += k.coins * coinValue(S, p, W);
  if (k.trade) {
    let use = 0; const m = k.trade.raw ? RAWM : MANM;
    for (let s = 0; s < 2; s++) if (s ? k.trade.R : k.trade.L) { const j = (s ? S.right(p) : S.left(p)) * 7; for (let r = 0; r < 7; r++) if (m >> r & 1 && S.ownCnt[j + r] && !S.ownCnt[p * 7 + r]) use += 0.5; }
    v += Math.min(3, use) * W.trade * (S.age === 1 ? 1 : 0.6);
  }
  if (k.per) for (const pe of k.per) { const n = countWith(S, p, pe, k); if (pe.coin) v += pe.coin * n * coinValue(S, p, W); if (pe.vp) v += pe.vp * n * (S.age === 3 ? 1 : W.perMul) + (pe.N ? 0.6 : 0.3); }
  if (k.deco) { const t = S.W[p].length; v += S.stages[p] >= t ? k.deco : k.deco * Math.max(0, 1 - (t - S.stages[p]) * 0.3); }
  if (k.to && S.age < 3) v += k.to * (S.age === 1 ? W.chain1 : W.chain2);
  return v;
}
function stageValue(S, p, W) {
  const s = S.W[p][S.stages[p]], L = 4 - S.age; let v = W.stageBias;
  if (s.vp) v += s.vp * W.vpMul;
  if (s.coins) v += s.coins * coinValue(S, p, W);
  if (s.sh) v += milDelta(S, p, s.sh, W);
  if (s.any) { ANY[0] = s.any; v += prodValue(S, p, ANY, W) * 1.2; }
  if (s.wild) v += sciDelta(S, p, -1, 1, W);
  if (s.free === 'age') v += 2.5 * L; else if (s.free) v += 1.8 * L;
  if (s.discard) v += 3.5;
  if (s.seventh) v += 2 * L;
  if (s.tradeRaw) v += S.age < 3 ? 2.2 : 0.5;
  if (s.copy) v += S.age === 3 ? 5 : 4;
  return v;
}
const ANY = [0];
// points (without military) the card / the next stage would add right now
function exactCard(S, p, c, base) {
  const k = S.T.card[c], N = p * NAMES + k.name, old = S.name[N];
  S.name[N] = 1; S.col[p * 7 + k.col]++; S.vp[p] += k.vp; S.wild[p] += k.wild; if (k.sci >= 0) S.sci[p * 3 + k.sci]++;
  if (k.perVp) S.y[p * 6 + S.yN[p]++] = c; if (k.col === 6) S.g[p * 10 + S.gN[p]++] = c;
  const v = S.points(p) - base;
  S.name[N] = old; S.col[p * 7 + k.col]--; S.vp[p] -= k.vp; S.wild[p] -= k.wild; if (k.sci >= 0) S.sci[p * 3 + k.sci]--;
  if (k.perVp) S.yN[p]--; if (k.col === 6) S.gN[p]--;
  return v;
}
function exactStage(S, p, base) {
  const s = S.W[p][S.stages[p]], f = S.flag[p];
  S.stages[p]++; S.vp[p] += s.vp; S.wild[p] += s.wild; S.flag[p] |= s.flag;
  const v = S.points(p) - base;
  S.stages[p]--; S.vp[p] -= s.vp; S.wild[p] -= s.wild; S.flag[p] = f;
  return v;
}
function coinsNow(S, p, c) { const k = S.T.card[c]; let n = k.coins; if (k.col === 3 && k.per) for (const pe of k.per) if (pe.coin) n += pe.coin * countWith(S, p, pe, k); return n; }
function cardNow(S, p, c, base, W) { return W.exact3 && S.age === 3 && !S.T.card[c].sh ? exactCard(S, p, c, base) + coinsNow(S, p, c) / 3 : cardValue(S, p, c, W); }

// Hard's move for a seat, written into A. list (optional) collects every choice: {k, i, c, L, R, coin, v}
function hard(S, p, A, W = HARD, list) {
  const o = S.org(p) * 7, hn = S.hn[o / 7], cv = coinValue(S, p, W), ex = W.exact3 && S.age === 3, base = ex ? S.points(p) : 0;
  const nxt = S.age === 2 ? S.right(p) : S.left(p), L3 = S.age;
  let bv = -1e9, stV = 0, stOk = stageCost(S, p), stL = PL, stR = PR;
  if (stOk) { const s = S.W[p][S.stages[p]]; stV = ex && !s.sh && !s.discard ? exactStage(S, p, base) + s.coins / 3 + W.stageBias : stageValue(S, p, W); stV -= (stL + stR) * cv + (stL + stR) * W.pay; }
  const sellV = 3 * cv - W.sellPen, olyOk = S.flag[p] & F_AGE && S.oly[p] !== S.age;
  const put = (k, i, c, L, R, coin, v) => { if (W.noise) v += (W.rand() - 0.5) * 2 * W.noise; if (list) list.push({ k, i, c, L, R, coin, v }); if (v > bv) { bv = v; A.k[p] = k; A.i[p] = i; A.c[p] = c; A.L[p] = L; A.R[p] = R; A.coin[p] = coin; } };
  for (let i = 0; i < hn; i++) {
    const c = S.hand[o + i]; let hate = 0;
    if (W.hate && hn > 1) { if (buildCost(S, nxt, c)) { const cost = BC + PL + PR; hate = W.hate * Math.max(0, cardValue(S, nxt, c, W) - cost * 0.33); } }
    const like = W.like ? W.like[S.T.card[c].col] : 0;   // a style: extra points for a colour it is fond of
    if (buildCost(S, p, c)) { const L = PL, R = PR, coin = BC; put(BUILD, i, c, L, R, coin, cardNow(S, p, c, base, W) + like - ((coin + L + R) * cv + (L + R) * W.pay) + hate); } else if (olyOk && !S.name[p * NAMES + S.T.card[c].name]) put(OLY, i, c, 0, 0, 0, cardNow(S, p, c, base, W) + like - 1.2 * (4 - L3) / 3 + hate);
    if (stOk) put(WONDER, i, c, stL, stR, 0, stV + hate);
    put(SELL, i, c, 0, 0, 0, sellV + hate);
  }
}
// Hard's free card from the discard pile (-1 = none). list collects {c, v}
function hardDiscard(S, p, W = HARD, list) {
  const base = S.age === 3 ? S.points(p) : 0; let best = -1, bv = -1e9; SEEN.fill(0);
  for (let i = 0; i < S.dn; i++) { const c = S.disc[i], nm = S.T.card[c].name; if (S.name[p * NAMES + nm] || SEEN[nm]) continue; SEEN[nm] = 1; const v = cardNow(S, p, c, base, W); if (list) list.push({ c, v }); if (v > bv) { bv = v; best = c; } }
  return best;
}
const SEEN = new Uint8Array(NAMES);

// everybody on W to the end of the game (seat me on mine, if given)
const RA = new Acts();
function playout(S, W = HARD, me = -1, mine = W) {
  while (S.phase !== OVER) {
    if (S.phase === PICK) { for (let s = 0; s < S.n; s++) hard(S, s, RA, s === me ? mine : W); S.play(RA, -1); } else if (S.phase === SEVENTH) { hard(S, S.who, RA, S.who === me ? mine : W); S.play(RA, S.who); } else S.takeDiscard(hardDiscard(S, S.who, S.who === me ? mine : W));
  }
}

// ================================================================== what one seat may know
const BUILT = 0, TUCK = 2, SOLD = 3;

class Info {
  constructor(T, n, seat) { this.T = T; this.n = n; this.seat = seat; this.hands = [null, [], [], []]; this.acts = [null, [], [], []]; this.mine = [null, [], [], []]; this.taken = []; this.pile = []; }
  // my hand at the start of a turn (1-6)
  see(age, turn, hand) { this.hands[age][turn] = Array.from(hand); }
  // what I did myself: kind 0 build, 2 tuck, 3 sell
  did(age, turn, kind, card) { this.mine[age][turn] = { kind, card }; }
  // what the table saw: per seat {kind, card}; card = -1 when it was sold or tucked. turn 7 = Babylon's extra card
  saw(age, turn, rows) { this.acts[age][turn] = rows; }
  // somebody built a card from the discard pile (public)
  freeBuild(age, turn, card, seat) { this.taken.push({ age, turn, card }); if (seat === this.seat) this.pile = this.pile.filter((c) => c !== card); }
  // I was shown the pile (Halikarnassos). Only I can take from it, so what I saw stays there until I take it.
  seePile(age, turn, cards) { this.pile = Array.from(new Set(cards)); this.pileAt = { age, turn }; }

  // Everything that doesn't change between two made-up worlds. done = finished turns of this age, ended = hands already thrown away
  prepare(age, done, ended) {
    const { T, n, seat } = this, P = { age, done, ended, groups: [], known: [], need: [], past: [], gone: [] };
    const hold = (h, t) => { const k = (Math.min(t, 6) - 1) % n; return (age === 2 ? h - k + n : h + k) % n; };
    const pool = new Uint8Array(T.C); T.deck[n][age].forEach((c) => pool[c]++);
    const gs = new Set(age === 3 ? T.guilds : []); let gLeft = age === 3 ? n + 2 : 0;
    const take = (c) => { if (T.card[c].col === 6) { if (!gs.delete(c)) throw new Error('guild seen twice'); gLeft--; } else if (!pool[c]--) throw new Error('a card too many: ' + T.id[c]); };
    const main = { cards: null, slots: [] };   // everything never seen
    P.main = main;
    const act = (h, t) => { const row = this.acts[age][t], s = hold(h, t), a = row && row[s]; return a ? (s === seat ? { ...this.mine[age][t], me: true } : a) : null; };
    const last = done === 6 && this.acts[age][7] ? 7 : done;
    for (let h = 0; h < n; h++) {
      let have = null, slots = [];      // have = what I know is in this hand (null: never seen)
      const settle = () => { if (slots.length) P.groups.push({ cards: have, slots }); slots = []; };
      for (let t = 1; t <= Math.max(last, Math.min(6, done + 1)); t++) {
        if (t <= 6 && hold(h, t) === seat && this.hands[age][t]) {
          const now = this.hands[age][t];
          if (!have) { now.forEach(take); main.slots.push(...slots); } else {   // it came round again: what is missing was sold or tucked
            const miss = have.slice(); now.forEach((c) => miss.splice(miss.indexOf(c), 1)); have = miss; if (miss.length !== slots.length) throw new Error('a hand came back wrong'); settle();
          }
          slots = []; have = now.slice();
        }
        if (t > last) break;
        const a = act(h, t); if (!a) continue;
        if (a.kind === BUILT || a.me) {
          if (have) { const i = have.indexOf(a.card); if (i < 0) throw new Error('built a card that was not there'); have.splice(i, 1); } else take(a.card);
          if (a.me && a.kind === SOLD) P.known.push(a.card);
        } else slots.push({ k: a.kind === SOLD ? 'D' : 'T', t });
      }
      const left = last === 7 ? (act(h, 7) ? 0 : 1) : 7 - last;
      for (let i = 0; i < left; i++) slots.push(ended ? { k: 'D', t: 7 } : { k: 'H', h });
      if (have && have.length !== slots.length) throw new Error('a seen hand does not add up');
      if (have) settle(); else main.slots.push(...slots);
    }
    // cards known to have been in the discard pile
    const want = this.taken.filter((x) => T.card[x.card].age === age).map((x) => ({ c: x.card, t: x.turn })), at = this.pileAt;
    for (const c of this.pile) if (T.card[c].age === age) want.push({ c, t: at && at.age === age ? at.turn + (ended ? 1 : 0) : 7 });
    const own = P.known.slice();
    for (const w of want) { const i = own.indexOf(w.c); if (i >= 0) own.splice(i, 1); else { P.need.push(w); if (gs.delete(w.c)) { gLeft--; pool[w.c]++; } } }
    this.taken.forEach((x) => { if (T.card[x.card].age === age) P.gone.push(x.card); });
    main.cards = []; for (let c = 0; c < T.C; c++) for (let k = 0; k < pool[c]; k++) main.cards.push(c);
    P.gs = [...gs]; P.gLeft = gLeft;
    if (main.cards.length + gLeft !== main.slots.length) throw new Error(`cards ${main.cards.length}+${gLeft}, places ${main.slots.length}`);
    // earlier ages: what was not built is in the pile, except the tucked ones
    for (let b = 1; b < age; b++) {
      const cnt = new Int8Array(T.C); T.deck[n][b].forEach((c) => cnt[c]++); let tucked = 0; const sure = [];
      for (let t = 1; t <= 7; t++) (this.acts[b][t] || []).forEach((a, s) => { if (!a) return; if (a.kind === BUILT) cnt[a.card]--; else if (s === seat) { const m = this.mine[b][t]; if (m.kind === TUCK) cnt[m.card]--; else sure.push(m.card); } else if (a.kind === TUCK) tucked++; });
      this.taken.forEach((x) => { if (T.card[x.card].age === b) { cnt[x.card]--; const i = sure.indexOf(x.card); if (i >= 0) sure.splice(i, 1); } });
      this.pile.forEach((c) => { if (T.card[c].age === b && !sure.includes(c)) sure.push(c); });
      const open = []; sure.forEach((c) => cnt[c]--); for (let c = 0; c < T.C; c++) for (let k = 0; k < cnt[c]; k++) open.push(c);
      P.past.push({ sure, open, tucked });
    }
    return P;
  }
}
function shuffle(a, r) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)), x = a[i]; a[i] = a[j]; a[j] = x; } return a; }

// Writes one made-up world that fits P into S (a copy of the public table): hands, discard pile, the ages to come.
function fill(S, P, r) {
  const T = S.T, n = S.n; S.dn = 0; S.hn.fill(0);
  const put = (c) => { S.disc[S.dn++] = c; };
  for (const b of P.past) { b.sure.forEach(put); const o = shuffle(b.open.slice(), r); for (let i = b.tucked; i < o.length; i++) put(o[i]); }
  P.known.forEach(put);
  let all;
  for (let go = 0; ; go++) {       // cards that must be in the pile can block each other's places: then start again
    all = [{ cards: shuffle(P.main.cards.concat(P.gLeft ? shuffle(P.gs.slice(), r).slice(0, P.gLeft) : []), r), slots: P.main.slots }];
    for (const g of P.groups) all.push({ cards: shuffle(g.cards.slice(), r), slots: g.slots });
    if (!P.need.length) break;
    const used = new Set(); let fits = true;     // `g:i` places that already hold a card that must be there
    for (const w of shuffle(P.need.slice(), r)) {
      const from = [];
      all.forEach((g, x) => { const i = g.cards.findIndex((c, j) => c === w.c && !used.has(x + ':' + j)); if (i < 0) return; g.slots.forEach((s, j) => { if (s.k === 'D' && s.t <= w.t && !used.has(x + ':' + j)) from.push([x, i, j]); }); });
      if (!from.length) { fits = false; if (go < 200) break; fill.misfits++; continue; }
      const [x, i, j] = from[Math.floor(r() * from.length)], g = all[x], c = g.cards[i]; g.cards[i] = g.cards[j]; g.cards[j] = c; used.add(x + ':' + j);
    }
    if (fits || go >= 200) break;
  }
  for (const g of all) for (let i = 0; i < g.slots.length; i++) { const s = g.slots[i], c = g.cards[i]; if (s.k === 'H') S.hand[s.h * 7 + S.hn[s.h]++] = c; else if (s.k === 'D') put(c); }
  for (const c of P.gone) { for (let i = 0; i < S.dn; i++) if (S.disc[i] === c) { S.disc[i] = S.disc[--S.dn]; break; } }
  for (let a = P.age + 1; a <= 3; a++) { const d = T.deck[n][a].slice(); if (a === 3) d.push(...shuffle(T.guilds.slice(), r).slice(0, n + 2)); S.deck.set(shuffle(d, r), a * 49); }
  return S;
}
fill.misfits = 0;


// ================================================================== the question -> what the look-ahead works on
const KIND = { build: BUILT, wonder: TUCK, sell: SOLD };
function read(m) {
  const T = tables(m.ed), n = m.players.length, S = new State(T, n), ix = (id) => T.idx[id], seat = m.seat;
  S.setup(m.players.map((p) => [p.wonder, p.side])); S.age = m.age; S.turn = m.turn;
  m.players.forEach((p, i) => {
    p.city.forEach((id) => S.place(i, ix(id))); while (S.stages[i] < p.stages) S.stage(i);
    S.coins[i] = p.coins; S.oly[i] = p.olyAge; S.mil[i] = p.mil.reduce((a, b) => a + b, 0); S.def[i] = p.mil.filter((x) => x < 0).length;
  });
  const done = m.phase === 'pick' ? m.turn - 1 : m.phase === 'seventh' ? 6 : m.turn, ended = m.phase === 'discard' && m.turn === 6;
  const q = { S, n, age: m.age, seat, kind: m.phase, done, ended, hand: m.hand.map(ix), pile: m.pile && m.pile.map(ix) };
  if (q.kind === 'discard') { S.disc.set(q.pile); S.dn = q.pile.length; } else { const o = S.org(seat); S.hand.set(q.hand, o * 7); S.hn.fill(q.hand.length, 0, n); }
  // what it may know, from the log and from its own memory
  const I = q.info = new Info(T, n, seat), mem = m.memory;
  for (const h of mem.hands) I.see(h.age, h.turn, h.hand.map(ix));
  for (const a of mem.mine) I.did(a.age, a.turn, KIND[a.t], ix(a.id));
  const took = new Set();
  for (const e of m.log) {
    const rows = [];
    for (const v of e.moves) if (!v.free) rows[v.s] = { kind: KIND[v.t], card: v.t === 'build' ? ix(v.id) : -1 };
    I.saw(e.age, e.turn, rows);
    for (const v of e.moves) if (v.free) { I.freeBuild(e.age, Math.min(e.turn, 6), ix(v.id), v.s); if (v.s === seat) took.add(v.id); }
  }
  if (mem.pile) I.seePile(mem.pile.age, mem.pile.turn, mem.pile.ids.filter((id) => !took.has(id)).map(ix));
  return q;
}

// ================================================================== the look-ahead
const MOVES = 12, WORLDS = 8, SHAKY = 0.5;
const roomW = [], roomS = [], ACTS = new Acts(), MINE = new Acts();
const room = (k, S) => (k[S.n] ? k[S.n].copy(S) : (k[S.n] = S.clone()));
// a smooth chance of winning, from the lead over the best of the others
function worth(S, p) { let b = -1e9; for (let i = 0; i < S.n; i++) if (i !== p) b = Math.max(b, S.score(i) + S.coins[i] * 0.01); return 1 / (1 + Math.exp(-(S.score(p) + S.coins[p] * 0.01 - b) / 6)); }
function candidates(q) {
  const list = [];
  if (q.kind === 'discard') { hardDiscard(q.S, q.seat, HARD, list); if (!list.length) return [{ c: -1, v: 0 }]; } else hard(q.S, q.seat, new Acts(), HARD, list);
  const seen = new Set(), out = [];
  for (const x of list.sort((a, b) => b.v - a.v)) { const k = (x.k === undefined ? 9 : x.k) + ':' + x.c; if (!seen.has(k)) { seen.add(k); out.push(x); } }
  return out.slice(0, MOVES);
}
// one made-up world: hands, pile, later ages, and what the others pick at the same time as me
function world(q, P, r, rival) {
  const W = fill(room(roomW, q.S), P, r);
  if (q.kind === 'discard') { W.phase = DISCARD; W.who = q.seat; return W; }
  W.hand.set(q.hand, W.org(q.seat) * 7);
  if (q.kind === 'pick') for (let s = 0; s < W.n; s++) if (s !== q.seat) hard(W, s, ACTS, rival);
  return W;
}
function playOut(q, W, x, rival) {
  const S = room(roomS, W), me = q.seat;
  if (q.kind === 'discard') S.takeDiscard(x.c); else {
    for (const k of ['k', 'i', 'L', 'R', 'coin']) MINE[k].set(ACTS[k]);
    MINE.k[me] = x.k; MINE.i[me] = x.i; MINE.L[me] = x.L; MINE.R[me] = x.R; MINE.coin[me] = x.coin; S.play(MINE, q.kind === 'seventh' ? me : -1);
  }
  playout(S, rival); return worth(S, me);
}
/** seed makes it repeatable. ms (0 = none) is a clock for slow devices: it sees how long a game takes, shares the time left
 *  among the rounds and looks at the clock before every game. A world that was not played for all moves doesn't count.
 *  If not even one world is finished in time, Hard's own order decides. */
function think(m, seed, ms) {
  const q = read(m), r = rng(seed), now = () => performance.now(), t0 = now(), rival = Object.assign({}, HARD, { noise: SHAKY, rand: r });
  let on = candidates(q), played = 0, late = false;
  if (on.length > 1) {
    const P = q.info.prepare(q.age, q.done, q.ended), first = WORLDS * Math.min(1, 9 / (18 - (q.age - 1) * 6 - Math.min(q.done, 5))) * Math.min(1, 4 / q.n);
    on.forEach((x) => { x.sum = 0; x.num = 0; });
    let rounds = 0; for (let s = on.length; s > 1; s = Math.ceil(s / 2)) rounds++;
    for (let size = on.length; size > 1 && !late; size = Math.ceil(size / 2), rounds--) {
      on = on.slice(0, size);
      const want = Math.max(1, Math.round(MOVES * first / size)), began = now() - t0, share = ms ? (ms - began) / rounds : 0;
      for (let w = 0; w < want && !late; w++) {
        if (ms && w && now() - t0 - began > share) break;       // this round has had its part of the time
        const W = world(q, P, r, rival), got = [];
        for (const x of on) { if (ms && now() - t0 > ms) { late = true; break; } got.push(playOut(q, W, x, rival)); played++; }
        if (!late) on.forEach((x, i) => { x.sum += got[i]; x.num++; });
      }
      if (on[0].num) on.sort((a, b) => b.sum / b.num - a.sum / a.num);
    }
  }
  const b = on[0]; let a;
  if (q.kind === 'discard') a = { t: 'discard', id: b.c < 0 ? null : q.S.T.id[b.c] };
  else if (b.k === SELL) a = { t: 'sell', i: b.i };
  else if (b.k === OLY) a = { t: 'build', i: b.i, oly: true };
  else a = { t: b.k === WONDER ? 'wonder' : 'build', i: b.i, pay: { L: b.L, R: b.R } };
  return { move: a, played };
}
return { think, read, tables, State, Acts, Info, fill, rng, hard, hardDiscard, playout, HARD, PICK, SEVENTH, DISCARD, OVER };
});
