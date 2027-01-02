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
| Look-ahead screen 1 | run 53301228838 | done, read once: all bars passed, but its wins among Hards flatter it |
| Look-ahead screen 2 | run 53303948593 | done, read once: **87.8% (4 players) and 93.7% (3 players) among rivals it can't predict**; imagining shaky rivals is better still |
| The box: is it a peek? | run 53305342939 | done, read once: no, it wins the same with nothing but a line of text |
| Auditor | 2027-01-02 | **GO WITH CHANGES** for page work and pilot, accepted by the lead; no cheating found. The changes are in "The auditor's changes" and in the pilot below |
| The site form's own run | run 53306534234 | done, read once: **every bar passed** (below) |
| Military players among Experts | run 53307638007 | done, read once: **passed**, one of them wins 9.1% (bar: upper bound below 20%) |
| The page | branch `expert-level`, worktree `wt/sevenwonders-expert`, its `docs/expert-level.md` | level "Expert" above Hard, 3-7 players, both editions; the lead merges when its checks hold |
| Training pilot, first step | runs 53308393928, 53310073491 | done, read once: **both bars missed**, the fitted weights are dropped. STOPPED here; the net needs the lead's word |

Nothing goes to main from this branch. GitHub used in all: about 2.3 job-hours.
**The computer to beat:** `halving(12, 16, 'soft', false, 0.5)` in `tools/strong/search.js`, called `halving-12x16-shaky` here.

Tests: `node tests/strong.test.js` (8, about 45 s). Start a GitHub step: put its name in `.github/strong-run.json`, commit, `git push origin strong-computer:refs/heads/strong-run/<name>` (steps, sizes, seeds: `tools/strong/job.js`).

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
2. Honesty check: at each question the hidden cards are swapped for another world that fits. The question, rebuilt from the swapped cards, must be the same text, and the answer must stay the same. Hard 0 of 147 changed, look-ahead 0 of 149, look-ahead with 7 players in the 2nd edition 0 of 129.
3. **Planted cheats are caught:** one that sees the other hands (32 of 74 answers changed), one that knows the ages to come (42 of 74), one that reads the next player's hand to spoil it (56 of 72), a memory that tells which card was sold, and a match hall that forgets to hide the pile, the decks or the hands.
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

### Result of the box (run 53305342939, read once 2027-01-02, 0.04 job-hours)
4 players: **94.6%** of 240 games (91.7 to 97.5), +13.6 points. 3 players: **99.4%** of 180 (98.4 to 100), +17.6. Both bars passed: **no leak.**
So the wins among Hards are real but flattering: Hard is predictable to the card. What the redraw took beyond its own unfairness is *reasoned* to be that prediction (the redraw also changes what the rivals were about to do); it was not measured separately.

## What the results say
- Far above Hard, also against rivals it can't predict. A player of Hard's strength wins 7.1% of its games at a table of three look-aheads (fair: 25%). That row used the plain version.
- **More thinking is nearly used up:** four times as much gives 29.8%, and the interval still touches 25. Less costs something: a quarter gives 18.3%.
- **How the rivals are imagined matters more than how long it thinks:** shaky rivals alone gave 32.4% at about the same time a move (103 ms against 93).
- So a trained judge that only makes the same look-ahead steadier has little to win here. It must be *right about strong play*, where "everybody plays like Hard to the end" is wrong. That decides the pilot's shape.

## What the site would need (not started)
| | |
|---|---|
| Form | `halving(12, 8, 'soft', true, 0.5)`: half the worlds, and fewer early and at big tables, so no move is much slower than the rest |
| Longest move, Chrome held to a quarter of the processor (`node tools/strong/phone.mjs 4 12 8`, laptop 88% busy, 2 games a size) | 3 / 4 / 5 / 6 / 7 players: **1.09 / 1.39 / 1.57 / 1.39 / 1.27 s**; average 0.56 / 0.72 / 0.70 / 0.84 / 0.76 s. All under 2 s. The full 12x16 is not (3.1 s with 3 players, 3.4 s with 5) |
| All computers of a turn | 2 to 6 of them think at the same time. Picks are simultaneous, so they can start the moment the hands are passed, while the person is still choosing. One worker takes them one after another: *reasoned* about 2 s a turn with 4 players and 4.5 s with 7 at quarter speed, mostly hidden behind the person's own thinking |
| Worker | New: today computers answer inside the engine, at once. The worker gets `E.view(st, seat)` and that seat's memory, **never the game state** |
| Memory | New: per computer seat its own hands, its own picks, a pile it was shown (`infoFromView` in `info.js`). It must be saved with the game and go back with Undo |
| Replay | Study rebuilds a game from the seed and the person's picks. With this computer the computers' picks must be saved too |
| Stays on today's Hard | Leaders, the Daily, hints, Study's "points lost", the guided game |
| Before it ships | The site's form was timed but **not played**: one match, one of it among shaky Hards with 4 players, 100 seeds, same bar (lower bound above 40%). iPhone speed is not measured |
| Tim's | Whether it replaces Hard or becomes a new level, and its name |

## The auditor's changes: the site form's own run, fixed BEFORE the games
Step `site`, seeds 300000-300099 in every row, 1st edition unless said, one read, about 0.5 job-hours.
**Site form** = `halving(12, 8, 'soft', true, 0.5)`.
Styles (`STYLES` in `arena.js`): `medium` = the site's Medium; `science`, `military`, `civilian` = Hard with 4 extra points for every green, red or blue card. Measured before the run on other seeds, four of a kind hold 3.5 green / 3.0 red / 3.5 blue cards each, and one alone among Hards wins 17.7 / 22.6 / 9.9% (Medium 5.4%; fair 25%).

| Row | Players | Games | Bar (95% interval over seeds) |
|---|---|---|---|
| among medium, science, military, civilian: four rows | 4 | 400 each | each: lower bound above **40%**, and wins at least **15 percentage points** more than Hard in the same seats on the same seeds |
| wrong model: among Hards, but it imagines shaky science rivals, its own seat on plain Hard | 4 | 400 | lower bound above **40%** |
| among shaky Hards | 3 | 300 | lower bound above **45%** |
| among shaky Hards | 5 | 500 | opens 5 players if the lower bound is above **32%** (1.6 x 20) |
| among shaky Hards | 7 | 700 | opens 7 players if above **22.9%** (1.6 x 14.3) |
| among shaky Hards, 2nd edition, random sides | 4 | 400 | opens the 2nd edition if above **40%** (1.6 x 25) |

A missed bar closes only its own row, except the first three kinds: those are the level itself, so a miss there is reported before the page goes anywhere.

### Result of the site form's run (run 53306534234, read once 2027-01-02, 0.25 job-hours): every bar passed
| Row | Players | Games | Wins (fair) | 95% | Hard in the same seats | Points over the others |
|---|---|---|---|---|---|---|
| among medium | 4 | 400 | **84.5%** (25) | 80.5 to 88.5 | 68.0%, so **+16.5** | +14.4 |
| among science | 4 | 400 | **85.0%** | 81.3 to 88.7 | 36.6%, +48.4 | +13.0 |
| among military | 4 | 400 | **61.8%** | 57.0 to 66.5 | 24.5%, +37.3 | +7.1 |
| among civilian | 4 | 400 | **85.8%** | 82.2 to 89.3 | 38.1%, +47.7 | +12.1 |
| wrong model, among Hards | 4 | 400 | **70.1%** | 65.6 to 74.7 | | +8.5 |
| among shaky Hards | 3 | 300 | **96.7%** (33.3) | 94.7 to 98.6 | | +14.9 |
| among shaky Hards | 5 | 500 | **60.1%** (20) | 56.4 to 63.8 | | +7.9 |
| among shaky Hards | 7 | 700 | **38.9%** (14.3) | 35.2 to 42.5 | | +5.9 |
| among shaky Hards, 2nd edition | 4 | 400 | **77.6%** (25) | 73.7 to 81.5 | | +9.9 |

Read with care:
- The Medium row clears its 15 points by only 1.5, as a plain difference; the interval of that difference was not worked out. (Hard already wins 68% there, so there is little room above it.)
- Military players are the hardest rivals. A wrong picture of the rivals costs a lot, but it stays far above a fair share.
- **Not played:** the site form among shaky Hards with 4 players, and any table with 6 players.
- About 50 ms a move on GitHub, slowest 226 (333 once).

**Auditor, 2027-01-02:** recomputed, all 13 rows hold. The page opens for 3-7 players and both editions (6 players without a run of its own).

## Military players among Experts, fixed BEFORE the games
Step `military`, 4 players, 1st edition, seeds 310000-310099, 400 games a row, one read, about 0.2 job-hours. It doesn't block the page.
| Row | Bar |
|---|---|
| one military player among three site forms | upper 95% bound below **20%** (fair 25) |
| one Hard among three site forms | no bar, for comparison |

**Result (run 53307638007, read once, 0.1 job-hours): passed.** One military player wins **9.1%** (6.3 to 11.9), one Hard 6.8% (4.3 to 9.2). Military is the best of our simple styles against Experts, but it loses clearly.

## The training pilot (only its first step is approved for now)
**First step (3 job-hours):** fit Hard's weights to the look-ahead's own picks and use the fitted weights in its playouts. Kept if its lower bound among look-aheads is above 25%. The details, fixed 2027-01-02 BEFORE its games:

| Part | What | Fixed |
|---|---|---|
| Games to learn from, step `fitdata` | 4 players, 1st edition, 1,200 games, seeds 320000-321199. Two seats are the site form, the other two are drawn from site form (twice as likely), shaky Hard, Medium, science, military, civilian | about 0.3 job-hours |
| The fit, `tools/strong/fit.js` | every one of Hard's numbers, a bonus per card colour and a temperature, so that the site form's own picks become most likely. Loosely held at Hard's numbers. Learns from 3 of 4 games, checked on the 4th (seed divisible by 4) | no second fit, no other settings |
| Is it worth games? | on the games it did not see, its log loss must be lower than Hard's with Hard's own best temperature | if not: stop |
| The games, step `fitplay` | the same look-ahead, but everybody in its playouts plays by the fitted numbers (still with the shaky hand). Its 12 candidates stay Hard's. One among three site forms, 300 seeds (330000-330299), 1,200 games | **lower 95% bound above 25%** |
| | one among three military players, and the site form in the same seats, 500 seeds each (330000-330499), compared seed by seed | **lower 95% bound of the difference above -3 points of wins** |

**The fit (run 53308393928, read once):** 42,166 picks learned from, 13,939 others checked. Log loss on the others **1.495, Hard 1.650**; same first choice 45.6%, Hard 42.2%. So it goes to the games. What changed most: red cards +2.4 points, green -0.7, brown -0.7, purple +0.6, and a neighbour's gain counts half as much.

**The games (run 53310073491, read once 2027-01-02, 0.45 job-hours): BOTH BARS MISSED. The fitted weights are dropped, the site form stays as it is.**
| Row | Games | Wins | 95% | Points over the others |
|---|---|---|---|---|
| fitted, one among three site forms | 1,200 | **24.7%** (fair 25) | 22.1 to 27.3 | +0.1 |
| fitted, among military | 2,000 | 58.1% | 56.0 to 60.3 | +6.2 |
| site form, among military | 2,000 | 66.3% | 64.2 to 68.3 | +8.0 |
| the difference, seed by seed | 500 seeds | **-8.1 points of wins** | -11.0 to -5.2 | |

What it says: predicting the look-ahead's picks better did not make the look-ahead play better. Why it got worse against military players was not looked into (*a guess*: in its playouts everybody now likes red cards, so its picture of the rivals changed too). As fixed in advance: no second fit, no other settings. The net (the rest of the pilot) has not been started and needs the lead's word.

Both bars must pass, one read, together at most 3 job-hours (*reasoned*: about 1). Then stop and report. The fit sees only 4 players and the 1st edition: if it is kept, other tables need their own games before the page uses it there.
**Auditor's changes to the rest:** the stop after round 3 is 20% among look-aheads, and a lower bound above 25% against round 0. Practice rivals play mixed styles. The final must also be no worse than the look-ahead against the styles. At most 6 jobs at once, 40 job-hours, 70% training. Where the text below says something else, this line counts.

**The question:** does a small net trained on strong games beat `halving-12x16-shaky` at the same thinking time?

**What it learns to judge:** the table right after a turn, for one seat: (1) its chance of winning, (2) its final margin over the best rival. It replaces "everybody on Hard to the end" by a judgement learned from strong games.

**Inputs** (one file for training and play)
- For me, my left, my right, and the sum of the others: coins, shields, military so far, science symbols, colours, what it makes and sells, prices, stages built and what the next ones need, points now, and which later cards its chains make free.
- Age and turn.
- The cards of the hand about to reach me, and of the ones behind it, as far as the *made-up world* says. The net never sees a real hidden card: in play it only judges made-up worlds, and in training it gets each seat's made-up world, not the truth. The honesty check runs on it as on everybody else.

**Shape:** one small city net (about 90 → 64 → 32) used for every seat, a small card table for hands, then about 180 → 96 → 2. Around 40,000 weights, plain JavaScript, our own trainer, no packages.

**How it plays** (dev picks one): `net1` = every candidate in the same made-up worlds, then ask the net at once; `cut2` and `cut4` = play on for 1 or 3 more turns with shaky Hards first. Same halving, same candidates.

**Rounds:** round 0 learns from shaky Hard games (an untrained-by-itself judge, also the control). Rounds 1 to 8: the net of the round before plays itself with a small `net1`; a quarter of the seats are shaky Hards, so it doesn't forget ordinary players; the first picks are mixed for variety. Both 3 and 4 players, 1st edition, random wonders and sides. Each round learns from the last 3.

**Seeds:** practice from 10,000,000, dev 400000, final 500000, growth 600000. No overlap.

| Step | Fixed in advance | Job-hours (*reasoned*) |
|---|---|---|
| Training, rounds 0-8 | 6 jobs at once, 20 minutes each, then one job learns. The last round's net is used, never the best-looking one | 20 to 24 |
| dev (not counted) | the 3 forms, 75 seeds each, one among look-aheads, 4 players. Chosen: most wins among those at most 1.1 times the look-ahead's ms a move | 1 to 2 |
| **final (counted, one read)** | (1) one net player among three look-aheads, 4 players, 200 seeds = 800 games: **lower 95% bound above 30%** (fair 25). (2) one look-ahead among three net players, 100 seeds = 400 games: **upper bound below 25%**. Both must pass | 1 to 3 |
| For information | 3 players; the same form with round 0's net (did playing itself add anything?); among shaky Hards | 1 to 2 |
| growth | round 8 against round 5, 100 seeds. Lower bound at or below 25% = no more rounds of this kind | 1 |
| **Total** | at most 6 jobs at once | **24 to 32, limit 40. Training is at least 70%** |

**Stop rules**
- Any replay, honesty, planted-cheat or legality test fails: stop, nothing counts.
- After round 3, `net1` alone among Hards (4 players, 100 seeds) has a lower bound at or below 25%: stop, report.
- dev: no form wins more than 25%: don't spend the final. The look-ahead is then the answer.
- Final missed: no second form, net or seed.
- 32 job-hours used before the final: stop, report.

**First in the pilot, before any training:** measure the net's speed. The budget assumes about 40 microseconds a judgement; above 100, shrink the net first.

## What could mislead us
- Every computer here was raised on Hard's numbers, the look-ahead's candidates too: a move Hard ranks below 12th is never tried. No human games were tested.
- Sizes: matches with 3 and 4 players in the 1st edition only. 5 to 7 players and the 2nd edition are covered by the rules and honesty tests, not by matches.
- Made-up worlds treat every fitting world as equally likely. A real player's sold card is more often a weak one.
- Speeds are GitHub's and a busy laptop's, not an iPhone's.
