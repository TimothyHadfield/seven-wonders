// What ONE seat may know, and hidden cards made up to fit it. The rule (docs/strong-computer-plan.md):
//   may use:  the public table and log (a sold or tucked card shows as "a card", never which one), the printed card lists,
//             every hand this seat held itself, what it did with its own cards, a discard pile it was allowed to look through.
//   may not:  other hands, the undealt ages, which guilds are in, other seats' picks of this turn, sold or tucked cards of others,
//             the deal's seed.
// An Info is fed only such facts, so nothing else can get in. tests/strong.test.js plants peeks to prove the check works.
'use strict';
const F = require('./fast.js');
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

// The same Info from the site: v = E.view(st, seat), memory = {hands: [{age, turn, hand}], mine: [{age, turn, t, id}], pile: {age, turn, ids}} kept by the page for that seat.
function infoFromView(v, seat, memory) {
  const T = F.tables(v.ed), I = new Info(T, v.n, seat), KIND = { build: BUILT, wonder: TUCK, sell: SOLD };
  for (const h of memory.hands) I.see(h.age, h.turn, h.hand.map((id) => T.idx[id]));
  for (const m of memory.mine) I.did(m.age, m.turn, KIND[m.t], T.idx[m.id]);
  for (const e of v.log) {
    const rows = []; for (const m of e.moves) if (m.free !== 'discard') rows[m.s] = { kind: KIND[m.t], card: m.t === 'build' ? T.idx[m.id] : -1 };
    I.saw(e.age, e.turn, rows);
    for (const m of e.moves) if (m.free === 'discard') I.freeBuild(e.age, Math.min(e.turn, 6), T.idx[m.id], m.s);
  }
  if (memory.pile) { // what I saw there and have not taken since
    const took = new Set(v.log.flatMap((e) => e.moves.filter((m) => m.free === 'discard' && m.s === seat).map((m) => m.id))), p = memory.pile;
    I.seePile(p.age, p.turn, p.ids.filter((id) => !took.has(id)).map((id) => T.idx[id]));
  }
  return I;
}
module.exports = { Info, fill, infoFromView, shuffle };
