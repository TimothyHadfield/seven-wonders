# Computer strength (ai-strength pass, 2026-12-01)

Stopped early: the session had about 15 minutes before a usage reset. What exists so far:

## 1) What "perfect" means
7 Wonders is a 3-7 player simultaneous drafting game with hidden hands; it is not solved and has no exact
solution at phone speed. "Perfect" in practice = the best expected placing against strong opponents. Known strong
approaches (to be researched with sources next pass): determinized / information-set MCTS over the draft, using
only the hands this seat has seen pass by (from the second lap of each age it knows exactly which cards the
neighbours hold, minus what they played), plus a tuned evaluation for rollouts.

## 2) Method so far
- `tests/baseline-ai.js` = frozen copy of today's `js/bots.js` (Hard = tuned weights, exact Age III points, hate drafting). Never edit.
- `tests/arena.mjs` = one new Hard among (n-1) old Hards, seats rotated, random wonders/sides, 1st and 2nd edition, seeded.
  `node tests/arena.mjs [games=300] [players=3,4,5,7] [new|old] [edition=1,2]`. Measure = share of old computers finished ahead of, with 95% interval.
- Fairness check measured: old vs old, 600 games (100 per cell, ed 1+2, 3/5/7 players): 50.6% ±2.9. ~95 s per 600 games on the loaded laptop.

## 4) Results
- Tried: Age III red cards scored with exact non-military points + military delta. 600 games: 50.5% ±2.9, no gain. Not shipped.

## 5) Next step
1. Seen-hands belief tracking: record every hand that passed through the seat; in lap 2+ the neighbours' hands are known exactly.
2. Determinized MCTS / flat Monte Carlo per pick: sample unknown hands from unseen cards, roll the rest of the age out with Hard as the policy, fixed sample budget (~300 ms laptop), run in a Web Worker if needed.
3. Measure with `tests/arena.mjs 300 3,4,5,7 new 1,2`; target clearly above 50% (e.g. 60%+ ahead-of share).
