// What each GitHub step runs, all sizes and seeds in one place (docs/strong-computer-plan.md).
//   node tools/strong/job.js plan          the jobs of the step named in .github/strong-run.json (for the workflow)
//   node tools/strong/job.js run <part>    one job: 4 processes, results in out/
//   node tools/strong/job.js merge <dir>   joins all results and prints the table
//   SMALL=1 RUN_STEP=screen PROCS=1 node tools/strong/job.js run 0    a tiny local rehearsal on other seeds
'use strict';
const fs = require('fs'), path = require('path'), { fork } = require('child_process');
const A = require('./arena.js'), S = require('./search.js');
const PROCS = +process.env.PROCS || 4, SMALL = !!process.env.SMALL;

// Each match: [name, the one, the field, players, seeds]. Every seed is n games: `the one` sits once in each seat among
// copies of `the field`. A fair share is 1/n.
const MAIN = ['halving-12x16', S.halving(12, 16)];
const SITE = S.halving(12, 8, 'soft', true, 0.5), FITTED = path.join(__dirname, 'fitted.json');
const STEPS = {
  screen: { parts: 6, seed: 100000, minutes: 44, matches: [
    ['one halving-12x16 among Hards', MAIN[1], A.hardPlayer, 4, 100],
    ['one halving-12x16 among Hards', MAIN[1], A.hardPlayer, 3, 100],
    ['one Hard among halving-12x16', A.hardPlayer, MAIN[1], 4, 60],
    ['judged by points, among halving-12x16', S.halving(12, 16, 'points'), MAIN[1], 4, 100],
    ['judged by won or not, among halving-12x16', S.halving(12, 16, 'win'), MAIN[1], 4, 100],
    ['four times the thinking (12x64), among halving-12x16', S.halving(12, 64), MAIN[1], 4, 75],
    ['a quarter of the thinking (12x4), among halving-12x16', S.halving(12, 4), MAIN[1], 4, 75],
  ] },
  // the screen's wins among Hards looked too good: is it a peek, or is it that Hard can be predicted to the card?
  screentwo: { parts: 4, seed: 200000, minutes: 40, matches: [
    ['among Hards, hidden cards drawn again after each choice', MAIN[1], A.hardPlayer, 4, 60, { late: true }],
    ['among Hards, hidden cards drawn again after each choice', MAIN[1], A.hardPlayer, 3, 60, { late: true }],
    ['one halving-12x16 among shaky Hards', MAIN[1], A.noisyPlayer(0.5), 4, 100],
    ['one halving-12x16 among shaky Hards', MAIN[1], A.noisyPlayer(0.5), 3, 100],
    ['one shaky Hard among Hards', A.noisyPlayer(0.5), A.hardPlayer, 4, 1000],
    ['imagines shaky rivals, among halving-12x16', S.halving(12, 16, 'soft', false, 0.5), MAIN[1], 4, 100],
  ] },
  // the drop in screentwo's first two rows: the same seeds without the redraw, the player alone in a box with text only
  box: { parts: 2, seed: 200000, minutes: 30, matches: [
    ['in a box, among Hards', A.isolated((X) => X.halving(12, 16)), A.hardPlayer, 4, 60],
    ['in a box, among Hards', A.isolated((X) => X.halving(12, 16)), A.hardPlayer, 3, 60],
  ] },
  // the form the page will use, at every table it may be opened for. Hard sits in the same seats on the same seeds for comparison
  site: { parts: 4, seed: 300000, minutes: 25, matches: [
    ...['medium', 'science', 'military', 'civilian'].flatMap((k) => [['site form among ' + k, SITE, A.weighted(A.STYLES[k]), 4, 100], ['Hard among ' + k, A.hardPlayer, A.weighted(A.STYLES[k]), 4, 100]]),
    ['wrong model (imagines science rivals), among Hards', S.halving(12, 8, 'soft', true, 0.5, { rivals: A.STYLES.science, me: require('./fast.js').HARD }), A.hardPlayer, 4, 100],
    ['site form among shaky Hards', SITE, A.noisyPlayer(0.5), 3, 100],
    ['site form among shaky Hards', SITE, A.noisyPlayer(0.5), 5, 100],
    ['site form among shaky Hards', SITE, A.noisyPlayer(0.5), 7, 100],
    ['site form among shaky Hards, 2nd edition', SITE, A.noisyPlayer(0.5), 4, 100, { ed: 2 }],
  ] },
  // military players were the site form's hardest rivals: does one of them get anywhere at a table of three Experts?
  military: { parts: 2, seed: 310000, minutes: 20, matches: [
    ['one military player among site forms', A.weighted(A.STYLES.military), SITE, 4, 100],
    ['one Hard among site forms', A.hardPlayer, SITE, 4, 100],
  ] },
  // the pilot's first step: games to learn from, then the same look-ahead with the fitted weights in its playouts
  fitdata: { parts: 2, seed: 320000, minutes: 30, games: 1200 },
  fitplay: { parts: 4, seed: 330000, minutes: 30, matches: fs.existsSync(FITTED) ? [
    ['fitted playouts, among site forms', S.halving(12, 8, 'soft', true, 0.5, { rivals: JSON.parse(fs.readFileSync(FITTED, 'utf8')).weights }), SITE, 4, 300],
    ['fitted playouts, among military', S.halving(12, 8, 'soft', true, 0.5, { rivals: JSON.parse(fs.readFileSync(FITTED, 'utf8')).weights }), A.weighted(A.STYLES.military), 4, 500],
    ['site form, among military', SITE, A.weighted(A.STYLES.military), 4, 500],
  ] : [], pairs: [['fitted playouts, among military (4 players)', 'site form, among military (4 players)']] },
};
const step = () => process.env.RUN_STEP || JSON.parse(fs.readFileSync(path.join(__dirname, '../../.github/strong-run.json'), 'utf8')).step;
const clock = () => ({ ms: 0, n: 0, max: 0 }), label = (m) => `${m[0]} (${m[3]} players)`;

// one process: its share of the seeds; it stops at the time limit, whatever the scores are
function child(name, slot, slots) {
  const o = STEPS[name]; fs.mkdirSync('out', { recursive: true });
  if (o.games) { const t = Date.now(), games = require('./fit.js').data((SMALL ? 50000000 : 0) + o.seed, slot, slots, SMALL ? 12 : o.games, o.minutes); fs.writeFileSync(`out/${name}-${slot}.json`, JSON.stringify({ games, minutes: (Date.now() - t) / 60000 })); return; }
  const M = o.matches.map((m) => (SMALL ? [...m.slice(0, 4), slots, m[5]] : m)), t0 = Date.now(), rows = {}, one = {}, field = {};
  for (const m of M) { const k = label(m); rows[k] = []; one[k] = clock(); field[k] = clock(); }
  for (let i = slot; i < Math.max(...M.map((m) => m[4])); i += slots) for (const m of M) {
    if (i >= m[4] || Date.now() - t0 > o.minutes * 60000) continue;
    const k = label(m); rows[k].push([i, ...A.table(m[1], m[2], m[3], (SMALL ? 50000000 : 0) + o.seed + i, { ...m[5], time: one[k], timeField: field[k] })]);
  }
  fs.mkdirSync('out', { recursive: true }); fs.writeFileSync(`out/${name}-${slot}.json`, JSON.stringify({ name, rows, one, field, want: M.map((m) => [label(m), m[3], m[4]]), minutes: (Date.now() - t0) / 60000 }));
}
function merge(dir) {
  const all = {}; let want = [], min = 0, files = 0;
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach((e) => {
    const f = path.join(d, e.name); if (e.isDirectory()) return walk(f); if (!/^[a-z]+-\d+\.json$/.test(e.name)) return;
    const j = JSON.parse(fs.readFileSync(f, 'utf8')); want = j.want; min += j.minutes; files++;
    for (const k in j.rows) { const x = all[k] = all[k] || { rows: [], one: clock(), field: clock() }; x.rows.push(...j.rows[k]); for (const w of ['one', 'field']) { x[w].ms += j[w][k].ms; x[w].n += j[w][k].n; x[w].max = Math.max(x[w].max, j[w][k].max); } }
  });
  walk(dir); console.log('| match | games (wanted) | wins % (fair) | 95% | points over the others | rivals beaten % | ms a move (slowest) | the field\'s ms |\n|---|---|---|---|---|---|---|---|');
  for (const [k, n, seeds] of want) { const x = all[k], s = A.summary(x.rows.map((r) => r.slice(1)), n); console.log(`| ${k} | ${s.games} (${n * seeds}) | **${s.win}** (${(100 / n).toFixed(1)}) | ${s.lo} to ${s.hi} | ${s.points} ± ${s.pointsCi} | ${s.ahead} | ${(x.one.ms / x.one.n).toFixed(1)} (${x.one.max.toFixed(0)}) | ${(x.field.ms / x.field.n).toFixed(1)} |`); }
  const o = STEPS[step()];
  for (const [a, b] of (o && o.pairs) || []) { const B = new Map(all[b].rows.map((r) => [r[0], r[1]])), d = all[a].rows.filter((r) => B.has(r[0])).map((r) => 100 * (r[1] - B.get(r[0]))), m = d.reduce((s, x) => s + x, 0) / d.length, c = 1.96 * Math.sqrt(d.reduce((s, x) => s + (x - m) ** 2, 0) / (d.length - 1) / d.length); console.log(`\nsame seeds, ${a} minus ${b}: **${m.toFixed(1)}** points of wins, 95% ${(m - c).toFixed(1)} to ${(m + c).toFixed(1)} (${d.length} seeds)`); }
  console.log(`\n${files} processes, ${(min / 60).toFixed(2)} process-hours`);
}
if (require.main === module) {
  const [, , what, a, b, c] = process.argv;
  if (what === 'plan') { const s = step(); if (!STEPS[s]) throw new Error('unknown step ' + s); console.log('parts=' + JSON.stringify(Array.from({ length: STEPS[s].parts }, (_, i) => i))); console.log('step=' + s); } else if (what === 'run') {
    const s = step(), n = SMALL ? PROCS : STEPS[s].parts * PROCS;
    for (let j = 0; j < PROCS; j++) fork(__filename, ['child', s, +a * PROCS + j, n]).on('exit', (x) => { if (x) { process.exitCode = 1; console.log('a process failed'); } });
  } else if (what === 'child') child(a, +b, +c); else if (what === 'merge') { if (STEPS[step()].games) fork(path.join(__dirname, 'fit.js'), [a, 'fitted.json']).on('exit', (x) => { process.exitCode = x; }); else merge(a); }
}
