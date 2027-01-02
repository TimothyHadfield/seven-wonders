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

### Result (run 53301228838, read once 2027-01-02, 0.85 job-hours)
| | Match | Games | Wins (fair) | 95% | Points over the others | ms a move (slowest) |
|---|---|---|---|---|---|---|
| 1 | one halving-12x16 among Hards, 4 players | 400 | **93.8%** (25) | 91.2 to 96.3 | +14.3 | 87 (571) |
| 2 | the same, 3 players | 300 | **100%** (33.3) | 300 of 300 | +17.8 | 67 (389) |
| 3 | one Hard among halving-12x16, 4 players | 240 | **7.1%** (25) | 3.8 to 10.4 | -3.5 | |
| 4 | judged by points, among halving-12x16 | 400 | 25.5% (25) | 21.9 to 29.1 | +0.2 | 85 |
| 5 | judged by won or not, among halving-12x16 | 400 | 21.3% (25) | 17.1 to 25.4 | -1.0 | 82 |
| 6 | four times the thinking, among halving-12x16 | 300 | 29.8% (25) | 24.7 to 35.0 | +0.7 | 343 (1,355) |
| 7 | a quarter of the thinking, among halving-12x16 | 300 | 18.3% (25) | 14.2 to 22.4 | -1.3 | 21 (107) |

All three bars passed, `soft` stays. **But rows 1 and 2 were too good to believe**, and row 3 (only 3.5 points) doesn't match them, so they were checked before being used:
- The match hall's Hard is the site's Hard: the same pick at 7,692 of 7,692 questions, and the same average points (47.5 against 48.1 with 4 players, 49.8 against 49.8 with 3; 400 games each).
- Two explanations are left: a peek the honesty check misses, or **Hard can be predicted to the card**. It has no randomness, the look-ahead imagines its rivals as exactly Hard, and once the hands have gone round it knows what every rival will pick. No human is like that.

## The second screen, fixed BEFORE the games (seeds 200000+, step `screentwo`, at most 2.7 job-hours)
| | Match | Games | What it decides |
|---|---|---|---|
| A | rows 1 and 2 again, but after the computer has chosen, every card it can't know is **drawn again** | 240 + 180 | Peeking is worthless here. If either win share falls by more than 10 points: a leak, stop, nothing of this counts |
| B | among **shaky Hards**: the site's own noise (0.5) on Hard's numbers, a different pick 19% of the time | 400 + 300 | The honest figure against a rival that can't be predicted. Same bars: lower bound above 40% / 45%. This is the number to quote, not rows 1 and 2 |
| C | one shaky Hard among Hards | 4,000 | How much weaker the noise makes it, to read B fairly |
| D | a look-ahead that imagines shaky rivals, among halving-12x16 | 400 | Replaces the plain one if its lower bound is above 25% |

### Result (run 53303948593, read once 2027-01-02, 0.34 job-hours)
| | Match | Wins (fair) | 95% | Points over the others |
|---|---|---|---|---|
| A | redrawn, 4 players | 84.6% (25) | 80.2 to 89.0 | +12.1 ± 1.0 |
| A | redrawn, 3 players | 95.6% (33.3) | 92.7 to 98.4 | +15.6 ± 1.0 |
| B | **among shaky Hards, 4 players** | **87.8%** (25) | 84.4 to 91.1 | +12.5 |
| B | **among shaky Hards, 3 players** | **93.7%** (33.3) | 91.1 to 96.2 | +14.7 |
| C | one shaky Hard among Hards, 4 players | 23.4% (25) | 22.3 to 24.6 | -0.6 (so it is nearly as strong as Hard) |
| D | **imagines shaky rivals**, among halving-12x16 | **32.4%** (25) | 28.2 to 36.6 | +1.2 |

B passes both bars. D passes: **`halving-12x16-shaky` is now the best look-ahead.**
A stayed inside its 10 points (9.2 and 4.4), but 2.2 points a game is a real drop, so it was followed up:
- **The redraw is not neutral by itself** (`node tools/strong/redraw.js`, 9,000 and 12,000 games): a plain Hard, which has no memory and can't peek, also loses 0.6 ± 0.2 points and 2 to 3% of its wins in the redrawn seat. That explains part of the 2.2, not all.
- **The honesty check had a hole:** it asked the player the same question again, so a match hall that forgets to hide something would have gone unnoticed. Now the question is rebuilt from the swapped cards and must be the same text, to the letter. It is, and three planted "forgot to hide" faults are caught.
- **The box** (step `box`, seeds 200000+ as in A, without the redraw): the player has its own copy of the code, gets one line of text and answers with one line, with random numbers unrelated to the game. Fixed before the games: if it wins like rows 1 and 2 (lower bound above 80% with 4 players and 90% with 3), the strength is in that text, and the text holds nothing hidden. If it doesn't, there is a leak and nothing above counts.
