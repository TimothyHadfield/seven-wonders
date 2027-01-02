# The Expert level (2027-01-02)

A look-ahead above Hard, no training. All measurements, bars and seeds: `docs/strong-computer-plan.md` on branch `strong-computer`.

## How it plays
It takes Hard's 12 best choices, makes up hands, a discard pile and later ages that fit what its seat has seen, and plays each choice on to the end of the game in the same made-up worlds, with everybody on Hard with a slightly shaky hand. The weaker half of the choices drops out and the rest get more worlds, until one is left: on average 290 games a pick with 3 or 4 players, 150 with 7.

| File | What |
|---|---|
| `js/expert-search.js` | the thinking: the base rules and Hard once more on flat arrays (about 40 times faster), what a seat may know, then the look-ahead. Worker and tests only, never in the page |
| `js/expert-worker.js` | runs it away from the page |
| `js/expert.js` | page side: **`OPEN`, the one list of tables it plays** (edition -> players), what it is told, checks its answer with the site's engine, failures |

- **It is told** only what `E.view(state, seat)` shows a person in that seat. Its memory (hands it held, its own sold and tucked cards, a pile it was shown) is rebuilt from those views by playing the game's record again, so Undo and a reload are right by themselves. Never another hand, the later ages, the name of a sold card, or that you have picked.
- **All seats pick at the same time**, so it thinks while you choose, one seat after the other. Once you have picked, the seats still thinking share 1.7 s.
- **The clock:** 1.1 s a pick. It looks at the clock before every game. A question that reaches the worker late has less time. No answer for 15 s, with the page in sight, counts as a failure.
- **It never turns into another level.** `SWBots.decide()` plays Medium for a level it doesn't know, so an Expert seat is never given to the engine as a computer: it is played from outside, like a person's seat (`bots: null`, `s` on its picks in `g.acts`). A first failure is tried again quietly. If it still can't run, the game waits: "Expert could not load", with Other level and Try again. No way out of such a game is a loss.
- **Both editions, 3 to 7 players, no Leaders.** Online rooms get Hard. The Daily stays on Hard.

## Strength
Bars were fixed before the games (commits on `strong-computer`), run 53306534234, read once, recomputed by the auditor. One Expert, its seat going round.

| Against | Players | Games | Wins | 95% | Fair share | Hard in the same seats |
|---|---|---|---|---|---|---|
| Medium | 4 | 400 | **84.5%** | 80.5 to 88.5 | 25% | 68.0% |
| science players | 4 | 400 | **85.0%** | 81.3 to 88.7 | 25% | 36.6% |
| military players | 4 | 400 | **61.8%** | 57.0 to 66.5 | 25% | 24.5% |
| civilian players | 4 | 400 | **85.8%** | 82.2 to 89.3 | 25% | 38.1% |
| shaky Hards | 3 | 300 | **96.7%** | 94.7 to 98.6 | 33.3% | |
| shaky Hards | 5 | 500 | **60.1%** | 56.4 to 63.8 | 20% | |
| shaky Hards | 7 | 700 | **38.9%** | 35.2 to 42.5 | 14.3% | |
| shaky Hards, 2nd edition | 4 | 400 | **77.6%** | 73.7 to 81.5 | 25% | |

Alone against three Experts (run 53307638007, 400 games each): a military player wins 9.1%, a Hard 6.8%.

**Not played:** 6 players, and the 2nd edition with other than 4 players. No person has been measured. Its choices come from Hard's 12 best, so a card Hard ranks lower is never tried.

`tests/expert-moves.json` holds 84 answers of the measured program (5 tables in each edition). The page's program gives the same ones, in node and in the page's worker.

## Time
`node tests/expert-time.mjs` on GitHub (run 53308508005): 494 picks, every table, asked as the page asks, the clock on. Every pick got its full number of games, also on the slowed computer.

| Players | games a pick (1st / 2nd edition) | longest, full speed | longest, whole browser held to a quarter of one processor |
|---|---|---|---|
| 3 | 287 / 254 | 50 ms | **1,097 ms** (first pick of a game, Safari's engine; middle 97 to 298) |
| 4 | 271 / 286 | 46 ms | 403 ms |
| 5 | 208 / 216 | 44 ms | 602 ms |
| 6 | 171 / 191 | 47 ms | 293 ms |
| 7 | 148 / 148 | 51 ms | 305 ms |

These are times for one seat. At a table of 7, six seats think one after the other while you choose; if you pick at once, they share 1.7 s.

**NOT measured:** a real iPhone.

## When you change something
- `js/engine.js`, `js/cards.js` or `js/bots.js`: change `js/expert-search.js` too (`tests/expert.test.js` fails until they agree) and measure again.
- Any of the three files: bump its `?v=` (in `index.html`, in `WORKER` in `js/expert.js`, in `js/expert-worker.js`) and pwa `data-version`.
- `g.acts` holds picks of several seats: one without `s` is yours.
- Tests: `node tests/expert.test.js`, `node tools/expert-faults.js` (33 planted faults), `node tests/expert.ui.mjs`, `node tests/expert-time.mjs`. On GitHub: push to `expert-check/<name>` (everything); only the page test: `expert-page/<name>`; only the time on slowed computers: `expert-time/<name>`.
- On GitHub's Linux, `old-page-tests` has 5 layout failures (fonts) that main has too: compare with `old-page-tests-on-main`. On the laptop, `tools/edge-check.mjs` has 1 on main as well: at 320 px the setup screen scrolls (551 over 496; with the fourth level button 566).
- **The page test deals at random.** Halikarnassos' free build and Babylon's seventh card give you a turn of your own between two picks: a test that counts turns breaks there (two false alarms, 2027-01-02).
