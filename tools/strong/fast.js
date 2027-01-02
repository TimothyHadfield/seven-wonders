// A fast copy of the base game's rules (js/engine.js) and of Hard (js/bots.js) on flat number arrays, both editions,
// 3-7 players, no Leaders. tests/strong.test.js replays whole site games through both and compares everything.
// Hands are stored by the seat they were DEALT to ("origin"); S.org(seat) says which one a seat holds now.
'use strict';
const Cards = require('../../js/cards.js');
const HARD = require('../../js/bots.js').HARD;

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

// a site state (js/engine.js, sides chosen, no Leaders) at the start of a turn -> State, hidden cards included. For tests and for dealing.
function fromSite(st) {
  if (st.lead) return null;
  const T = tables(st.ed), S = new State(T, st.n), ix = (id) => T.idx[id];
  S.setup(st.players.map((p) => [p.wonder, p.side])); S.age = st.age; S.turn = st.turn;
  st.players.forEach((p, i) => { p.city.forEach((id) => S.place(i, ix(id))); while (S.stages[i] < p.stages) S.stage(i); S.coins[i] = p.coins; S.oly[i] = p.olyAge; S.mil[i] = p.mil.reduce((a, b) => a + b, 0); S.def[i] = p.mil.filter((x) => x < 0).length; });
  st.players.forEach((p, i) => { const o = S.org(i); S.hn[o] = Array.isArray(p.hand) ? p.hand.length : 0; if (S.hn[o]) S.hand.set(p.hand.map(ix), o * 7); });
  st.discard.forEach((id) => { S.disc[S.dn++] = ix(id); });
  for (const a of [2, 3]) if (st.decks[a]) S.deck.set(st.decks[a].map(ix), a * 49);
  S.phase = { pick: PICK, seventh: SEVENTH, discard: DISCARD, over: OVER }[st.phase]; S.who = st.phase === 'seventh' ? st.seventh : st.phase === 'discard' ? st.pendingDiscard : -1;
  return S;
}
module.exports = { tables, State, Acts, rng, fromSite, hard, hardDiscard, playout, buildCost, stageCost, lastPay: () => [PL, PR, BC], HARD, NAMES, PICK, SEVENTH, DISCARD, OVER, BUILD, OLY, WONDER, SELL };
