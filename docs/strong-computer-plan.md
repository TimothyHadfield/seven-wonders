# Plan: a much stronger 7 Wonders computer (2027-01-02)

## Tim's words
- 2026-12-14: "I don't necessarily mean perfect, I mean virtually as good as you can reasonably get them, and being nearly impossible to have a winning record against in the long run, no matter the human."
- 2027-01-02: "It seems like you're often testing things quite a lot" and "you need to make sure the AI aren't cheating at all". (So: small tests, only where a result changes what we do, and no hidden cards ever.)

## WHERE IT STANDS (keep this current)
Branch `strong-computer`, worktree `C:/Users/timha/AppData/Local/Temp/claude/wt/sevenwonders-net`. Nothing is on main or live; the site's levels are untouched (`node tools/fingerprint.js` still prints `f42aa43d...`).

| Step | Where | Result |
|---|---|---|
| Hard measured | laptop | done (below) |
| Fast copy of the rules, both editions, 3-7 players | `tools/strong/fast.js` | done, equals the site on 90 whole games |
| What a seat may know, made-up hands, planted cheats | `tools/strong/info.js`, `faults.js` | done, tests pass |
| Look-ahead screen | branch `strong-run/screen` | bars fixed below, not read yet |
| Training pilot | not built | waits for the auditor |
| Site | not touched | waits for the auditor and the lead |

Tests: `node tests/strong.test.js` (7, about 35 s).

## Today's Hard (measured 2027-01-02, `node tools/strong/bench.js site 10`, 1st edition, busy laptop)
| Players | ms a game (all seats) | ms a move (slowest) | moves |
|---|---|---|---|
| 3 | 22 | 0.28 (3.1) | 55 |
| 4 | 23 | 0.29 (4.4) | 74 |
| 5 | 17 | 0.18 (1.4) | 91 |
| 6 | 19 | 0.17 (1.3) | 109 |
| 7 | 24 | 0.18 (1.1) | 127 |

- Runs in Node without a page; the same seed gives the same game (5 of 5 at every size).
- How it chooses: one look at each card of its hand (build, tuck under the wonder, sell): a tuned points estimate in Ages I and II, the exact points in Age III, minus the cost, plus a third of what the card is worth to the next player. No look at the next turn, no memory of hands it passed on, no chance.
- Site default and the Daily: **4 players, 1st edition**. So 4 is the main size, 3 the second.

## The rule: what the computer may know
| May use | May not use |
|---|---|
| The table: cities, wonders, coins, military, the log | Other hands |
| The printed card lists (which cards exist for this number of players) | The ages still to come, and which guilds are in |
| Every hand it held itself: after the lap it knows what those hands still hold, minus what was built from them | Other seats' picks of this turn (everybody picks at once) |
| What it did with its own cards, sold and tucked ones included | Which card another seat sold or tucked (the table sees only "a card") |
| The discard pile, only when its own wonder lets it look, and what it remembers of it | The pile at any other time; the deal's seed |

It may also **reason**: a hand that comes round again shows what was taken out of it. Where several worlds fit, they are made up at random, all equally likely.
One thing is left out on purpose: it does not conclude anything from what is *missing* in a pile it looked through.

**How that is enforced**
1. A player function gets one "question": the public table, its own hand, its own memory. The hidden cards are not in it. The ages to come are shuffled only when they are dealt, from a stream no player can reach.
2. Honesty check: at each question the hidden cards are swapped for another world that fits; the answer must stay the same. Hard 0 of 147 changed, look-ahead 0 of 149, look-ahead with 7 players in the 2nd edition 0 of 129.
3. **Planted cheats are caught:** one that sees the other hands (32 of 74 answers changed), one that knows the ages to come (42 of 74), one that reads the next player's hand to spoil it (56 of 72), and a memory that tells which card was sold.
4. The page's own view (`E.view`) is the same text whatever the hidden cards are (90 views); a planted leak is caught. Today's `decide()` is handed the whole game state and looks away by itself; **the new computer must be handed the view only.**
5. Made-up worlds: at 3,760 questions in both editions with 3-7 players (Halikarnassos and Babylon always in), the real hands were always possible, pile and hand sizes fitted, and no card appeared more often than printed.

## The look-ahead
`halving-12x16`: take the 12 best moves by Hard's numbers. Make up worlds that fit, let the others choose at the same time, play every one of the moves in the same worlds to the end of the game with everybody on Hard. Each round has 192 games; after it the weaker half of the moves is dropped, until one is left (768 games a move).
Judged by a smooth chance of winning made from the final margin over the best rival (`soft`).

**Speed** (measured, `node tools/strong/bench.js fast`, busy laptop): one Hard game to the end takes 0.46 ms with 4 players (the site's engine: 23 ms). A move takes 130 / 191 / 259 / 329 / 357 ms with 3 / 4 / 5 / 6 / 7 players, slowest 364 / 419 / 728 / 612 / 879.

## The screen, fixed BEFORE the games (seeds 100000+, `tools/strong/job.js`, step `screen`)
1st edition, random wonders and sides. Every seed is played once from each seat; the interval is over seeds. 6 jobs, each stops after 44 minutes whatever the scores are: at most 4.5 job-hours.

| | Match | Players | Games | What it decides |
|---|---|---|---|---|
| 1 | one halving-12x16 among Hards | 4 | 400 | **Bar: lower 95% bound above 40%** (fair is 25%) |
| 2 | the same | 3 | 300 | **Bar: lower bound above 45%** (fair is 33.3%) |
| 3 | one Hard among halving-12x16 | 4 | 240 | **Bar: upper bound below 20%**: does a player of Hard's strength lose in the long run? |
| 4 | judged by points, among halving-12x16 | 4 | 400 | replaces `soft` only if its lower bound is above 25% |
| 5 | judged by won or not, among halving-12x16 | 4 | 400 | the same |
| 6 | four times the thinking, among halving-12x16 | 4 | 300 | lower bound above 25% = the looks are still too noisy, so a trained judge has something to give |
| 7 | a quarter of the thinking, among halving-12x16 | 4 | 300 | what a slower phone would cost |

All three bars passed = the look-ahead is worth taking to the site and is the computer to beat for the pilot. Any missed = stop and report. Read once, no second seeds.
