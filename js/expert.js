/* The "Expert" level, page side. The thinking is js/expert-search.js and always runs in js/expert-worker.js, never here.
 *   SWExpert.can({ed, leaders}, n)        does it play this table? (the list is OPEN, below)
 *   SWExpert.question(init, acts, seat)   what that seat may know now, and nothing else
 *   SWExpert.choose(st, seat, q, ms)      -> Promise of an action, checked by js/engine.js
 *   SWExpert.stop()                       forget the move being thought about
 * The worker never gets the game state: a question is made from E.view(state, seat) alone, the same view a person in that
 * seat has. Its memory (hands it held, cards it sold or tucked, a pile it was shown) is rebuilt from those views each time
 * by playing the game's own record again, so Undo, a reload or a second tab can't leave it knowing too much or too little.
 * It never falls back to another level: a failure is an error the page shows.
 */
(function () {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const E = node ? require('./engine.js') : self.SWEngine;
  const WORKER = 'js/expert-worker.js?v=1';
  const THINK_MS = 1100;     // the clock for slow devices; a fast one is done long before
  const ANSWER_MS = 15000;   // no answer after this long, with the page in sight = broken
  // THE list of tables it is open for: edition -> numbers of players. Everything else (setup, Settings, the note under the
  // levels) follows it. What was measured: docs/expert-level.md.
  const OPEN = { 1: [3, 4, 5, 6, 7], 2: [3, 4, 5, 6, 7] };

  const can = (o, n) => !o.leaders && (OPEN[+o.ed] || []).includes(+n);
  const span = (a) => { const out = []; for (const n of a) { const l = out[out.length - 1]; if (l && l[1] === n - 1) l[1] = n; else out.push([n, n]); } return out.map(([x, y]) => (x === y ? '' + x : x + '–' + y)).join(', ') + ' players'; };
  /** one line for the page: which tables it plays */
  function note() {
    if (OPEN[1].length === 5 && OPEN[2].length === 5) return 'Expert doesn’t play with Leaders.';
    const a = span(OPEN[1]), b = span(OPEN[2]);
    return 'Expert: ' + (!OPEN[2].length ? a + ', 1st edition' : a === b ? a : '1st edition ' + a + ', 2nd edition ' + b) + ', no Leaders.';
  }

  // acts: every pick of the game so far, in order; `s` = the seat (none = the person in seat 0)
  const seatOf = (a) => (a.s === undefined ? 0 : a.s);
  function question(init, acts, seat) {
    let st = E.newGame(JSON.parse(JSON.stringify(init)));
    const memory = { hands: [], mine: [], pile: null };
    let v;
    const look = () => {     // what this seat sees at this moment
      v = E.view(st, seat);
      const last = memory.hands[memory.hands.length - 1];
      if (v.phase === 'pick' && !(last && last.age === v.age && last.turn === v.turn)) memory.hands.push({ age: v.age, turn: v.turn, hand: v.hand.slice() });
      if (v.discardPile) memory.pile = { age: v.age, turn: v.turn, ids: v.discardPile.slice() };
    };
    look();
    for (const a of acts) {
      if (seatOf(a) === seat && (a.t === 'build' || a.t === 'wonder' || a.t === 'sell')) memory.mine.push({ age: v.age, turn: v.phase === 'seventh' ? 7 : v.turn, t: a.t, id: v.hand[a.i] });
      st = E.apply(st, seatOf(a), a); look();
    }
    return { ed: v.ed, seat, age: v.age, turn: v.turn, phase: v.phase, hand: v.hand, pile: v.discardPile, memory,
      players: v.players.map((p) => ({ wonder: p.wonder, side: p.side, stages: p.stages, city: p.city, coins: p.coins, mil: p.mil, olyAge: p.olyAge })),
      // a sold or tucked card stays "a card": the log has no name for it
      log: v.log.map((e) => ({ age: e.age, turn: e.turn, moves: e.moves.map((m) => Object.assign({ s: m.s, t: m.t }, m.t === 'build' ? { id: m.id } : null, m.free === 'discard' ? { free: 1 } : null)) })) };
  }

  const outOfSight = () => typeof document !== 'undefined' && document.hidden;
  /** start() makes the worker, hidden() says if the page is out of sight (the tests hand in pretend ones). */
  function create(start, answerMs, hidden) {
    hidden = hidden || outOfSight;
    let w = null, loading = null, ready = false, seq = 0;
    const waiting = new Map();
    function end(err) {   // everything waiting fails; the next move starts a new worker
      const all = [...waiting.values()];
      if (w) w.terminate();
      w = null; loading = null; ready = false; waiting.clear();
      for (const q of all) { clearInterval(q.timer); q.rej(err); }
    }
    function ask(msg) {
      return new Promise((res, rej) => {
        const id = ++seq;
        // Small steps, not one long timer: a phone stops the worker while you are in another app, and a page that was
        // asleep gets one late step, not the whole time it slept.
        let left = 20;
        const timer = setInterval(() => { if (!hidden() && --left <= 0) end(new Error('expert: no answer')); }, (answerMs || ANSWER_MS) / 20);
        waiting.set(id, { res, rej, timer });
        w.postMessage(Object.assign({ id }, msg));
      });
    }
    function load() {
      if (loading) return loading;
      try {
        const mine = w = start();
        w.onmessage = (e) => {
          const d = e.data || {}, q = waiting.get(d.id);
          if (w !== mine) return;
          if (d.error) { end(new Error(d.error)); return; }
          if (q) { waiting.delete(d.id); clearInterval(q.timer); q.res(d); }
        };
        w.onerror = (e) => { if (e && e.preventDefault) e.preventDefault(); if (w === mine) end(new Error('expert: ' + ((e && e.message) || 'worker'))); };
      } catch (e) { w = null; return Promise.reject(e); }
      loading = ask({ load: question({ ed: 1, n: 3, sides: 'A', seed: 1 }, [], 1) }).then(() => { ready = true; });
      return loading;
    }
    // One failure is tried again quietly, with a new worker; the second is an error.
    // ms() is asked when the question leaves: a person who is already waiting gets a shorter think.
    async function choose(st, seat, q, ms, seed) {
      try { return await once(st, seat, q, ms, seed); } catch (e) { if (/stopped/.test(e.message)) throw e; return once(st, seat, q, ms, seed); }
    }
    async function once(st, seat, q, ms, seed) {
      await load();
      const a = await ask({ q, seed: seed == null ? (Math.random() * 2 ** 32) >>> 0 : seed, ms: ms ? ms() : THINK_MS, sent: Date.now() });
      try { E.check(st, seat, a.move); } catch (e) { const err = new Error('expert: its move is not legal here'); end(err); throw err; }
      return a.move;
    }
    // A move nobody waits for any more: stop it, or the next one would have to wait its turn.
    function stop() { if (waiting.size) end(new Error('expert: stopped')); }
    return { load, choose, stop, get ready() { return ready; } };
  }

  const page = node ? null : create(() => new Worker(WORKER));
  const api = { can, note, OPEN, THINK_MS, question, create, choose: (st, seat, q, ms) => page.choose(st, seat, q, ms), stop: () => page.stop() };
  if (node) module.exports = api; else self.SWExpert = api;
})();
