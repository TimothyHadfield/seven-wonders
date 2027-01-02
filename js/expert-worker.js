/* Runs the Expert's thinking (js/expert-search.js) away from the page. js/expert.js sends {id, load} once, then
 * {id, q, seed, ms, sent}; the answer is {id, move, played} or {id, error}. Bump the ?v= here with the files. */
importScripts('cards.js?v=1', 'leaders.js?v=1', 'engine.js?v=2', 'bots.js?v=3', 'expert-search.js?v=1');
self.onmessage = (e) => {
  const d = e.data;
  try {
    if (d.load) { self.SWExpertSearch.think(d.load, 1, 250); self.postMessage({ id: d.id }); return; }   // one short think, so the first real move isn't slower
    // on a slow device the question itself can arrive late: that comes off the clock (half a second at most, the device may have slept)
    const wait = Math.max(0, Math.min(500, Date.now() - d.sent)) || 0;
    self.postMessage(Object.assign({ id: d.id }, self.SWExpertSearch.think(d.q, d.seed, d.ms && Math.max(100, d.ms - wait))));
  } catch (err) { self.postMessage({ id: d.id, error: String((err && err.message) || err) }); }
};
