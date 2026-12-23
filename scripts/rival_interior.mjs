// The fair test: does the measurement the rival-explanations page proposes still beat a sensible person when the two ends of the
// range are NOT the obvious place to measure? Simulated measurements with the truth known. Everything goes through analyse().
// The design is written down in research/rival_models/interior/PREREGISTRATION.md and was committed before any strategy was run.
//
//   node scripts/rival_interior.mjs --screen                                    noise-free screen of the 22 candidates -> screen.json (no strategy is run)
//   node scripts/rival_interior.mjs --scenario mixgt-B --runs 400               one scenario -> sim_<id>.json
//   node scripts/rival_interior.mjs --combine                                   the scenarios that passed the screen -> simulation_summary.json
//   --out <folder>   where to write (default research/rival_models/interior; a rehearsal uses another folder)
//
//   strategies   designed = the page's proposal, one measurement at a time
//                gap      = the primary comparator: the point farthest from every measurement so far (the largest gap), ties to the lower x.
//                           What a careful person who knows only the range would do; it needs no random numbers. With the first
//                           measurements at one end or at both ends it measures the far end or the middle first.
//                ends, even, random = as in scripts/rival_simulation.mjs, kept for comparison with the earlier study
//   pairing      the strategies share the starting measurements and the random error of the k-th added measurement
//   outcome      "correctly decided": the law the data were made from holds at least 95% of the evidence
//   primary      designed minus gap, share of runs correctly decided after 3 added measurements, equal weight to each law pair (and, within a pair, to
//                each of its layouts that passed the screen); 95% interval by resampling the pairs and then the runs within every
//                scenario (2,000 resamples)
//   These are simulated measurements, not laboratory ones.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gunzipSync } from 'node:zlib'
import { analyse, fitOne, prepare } from '../src/lib/rival/engine.js'
import { candidateGrid } from '../src/lib/rival/design.js'
import { compile } from '../src/lib/rival/expr.js'
import { rng } from '../src/lib/rival/stats.js'
import { lawById, symbolOf } from '../src/lib/rival/library.js'
import { DECIDED_SHARE } from '../src/lib/rival/evidence.js'

const HERE = dirname(fileURLToPath(import.meta.url))
const outArg = process.argv.indexOf('--out')
const OUT = outArg > 0 ? process.argv[outArg + 1] : join(HERE, '..', 'research', 'rival_models', 'interior')
export const BUDGET = 4
export const STRATEGIES = ['designed', 'gap', 'ends', 'even', 'random']
export const CHECKS = [0, 1, 2, 3, 4]
export const PRIMARY = { other: 'gap', k: 3 }
export const SCREEN = { minSeparation: 3, endShare: 0.8, nearGap: 0.8 } // see PREREGISTRATION.md
export const PRACTICAL = 0.03 // the smallest gain worth following the page for (3 percentage points): arbitrary, fixed in advance

// Eleven law pairs, each with two layouts of the first six measurements: L = all at the low end of the range, B = three at each end.
// A pair is (true law and its values, the laws put up against it, the range, the scatter). Fixed before the screen was run.
const PAIRS = [
  { id: 'mixgt', title: 'Gordon-Taylor (true) against Fox and the linear rule', truth: { law: 'gordon-taylor', theta: { P1: 300, P2: 380, k: 0.5 } },
    rivals: ['mix-linear', 'fox', 'gordon-taylor'], range: { lo: 0, hi: 1 }, noise: { sd: 2 },
    L: [0, 0.02, 0.04, 0.06, 0.08, 0.1], B: [0, 0.03, 0.06, 0.94, 0.97, 1] },
  { id: 'langmuir', title: 'Langmuir (true) against Freundlich', truth: { law: 'langmuir', theta: { qm: 10, K: 0.6 } },
    rivals: ['langmuir', 'freundlich'], range: { lo: 0.2, hi: 30 }, noise: { sd: 0.15 },
    L: [0.2, 0.4, 0.6, 0.8, 1, 1.2], B: [0.2, 0.4, 0.6, 24, 27, 30] },
  { id: 'sips', title: 'Sips (true) against Langmuir and Freundlich', truth: { law: 'sips', theta: { qm: 10, K: 0.5, n: 1.6 } },
    rivals: ['langmuir', 'freundlich', 'sips'], range: { lo: 0.2, hi: 30 }, noise: { sd: 0.15 },
    L: [0.2, 0.4, 0.6, 0.8, 1, 1.2], B: [0.2, 0.4, 0.6, 24, 27, 30] },
  { id: 'vft', title: 'VFT (true) against Arrhenius, log scale', truth: { law: 'vft', theta: { A: 5, B: 1000, T0: 180 } },
    rivals: ['arrhenius', 'vft'], range: { lo: 260, hi: 420, step: 5 }, noise: { sd: 0.04, relative: true }, logScale: true,
    L: [260, 265, 270, 275, 280, 285], B: [260, 265, 270, 410, 415, 420] },
  { id: 'arrh', title: 'Arrhenius (true) against a power law in T, log scale', truth: { law: 'arrhenius', theta: { A: 1e9, Ea: 50 } },
    rivals: ['arrhenius', 'power-t'], range: { lo: 280, hi: 400, step: 5 }, noise: { sd: 0.04, relative: true }, logScale: true,
    L: [280, 285, 290, 295, 300, 305], B: [280, 285, 290, 390, 395, 400] },
  { id: 'firstorder', title: 'First-order growth (true) against second-order', truth: { law: 'first-order', theta: { yinf: 40, k: 0.3 } },
    rivals: ['first-order', 'second-order'], range: { lo: 0, hi: 30 }, noise: { sd: 0.6 },
    L: [0, 0.4, 0.8, 1.2, 1.6, 2], B: [0, 0.5, 1, 27, 28.5, 30] },
  { id: 'decay', title: 'Exponential decay (true) against second-order decay', truth: { law: 'decay-exp', theta: { y0: 100, k: 0.15 } },
    rivals: ['decay-exp', 'decay-second'], range: { lo: 0, hi: 30 }, noise: { sd: 2 },
    L: [0, 0.5, 1, 1.5, 2, 2.5], B: [0, 0.5, 1, 27, 28.5, 30] },
  { id: 'ostwald', title: 'Power-law flow (true) against Bingham', truth: { law: 'ostwald', theta: { K: 2, n: 0.6 } },
    rivals: ['ostwald', 'bingham'], range: { lo: 0.1, hi: 100 }, noise: { sd: 0.4 },
    L: [0.1, 0.3, 0.5, 0.7, 0.9, 1.1], B: [0.1, 0.3, 0.5, 80, 90, 100] },
  { id: 'porosity', title: 'Ryshkewitch (true) against Balshin and Hasselman', truth: { law: 'ryshkewitch', theta: { s0: 100, b: 4 } },
    rivals: ['ryshkewitch', 'balshin', 'hasselman'], range: { lo: 0, hi: 0.5 }, noise: { sd: 2.5 },
    L: [0, 0.02, 0.04, 0.06, 0.08, 0.1], B: [0, 0.02, 0.04, 0.42, 0.46, 0.5] },
  { id: 'grain', title: 'Inverse grain size (true) against Hall-Petch', truth: { law: 'grain-inverse', theta: { s0: 70, k: 300 } },
    rivals: ['hall-petch', 'grain-inverse'], range: { lo: 1, hi: 200 }, noise: { sd: 3 },
    L: [1, 3, 5, 8, 12, 16], B: [1, 3, 6, 150, 175, 200] },
  { id: 'watercement', title: 'Abrams (true) against Féret and Bolomey', truth: { law: 'abrams', theta: { A: 120, B: 15 } },
    rivals: ['abrams', 'feret', 'bolomey'], range: { lo: 0.3, hi: 0.8 }, noise: { sd: 1 },
    L: [0.3, 0.33, 0.36, 0.39, 0.42, 0.45], B: [0.3, 0.33, 0.36, 0.74, 0.77, 0.8] },
]
export const CANDIDATES = PAIRS.flatMap((p) => ['L', 'B'].map((layout) => ({
  id: `${p.id}-${layout}`, pair: p.id, layout, title: `${p.title}; first measurements ${layout === 'L' ? 'at the low end' : 'at both ends'}`,
  truth: p.truth, rivals: p.rivals, start: p[layout], range: p.range, noise: p.noise, logScale: !!p.logScale })))

// The point of the grid farthest from every measurement so far (the largest gap); ties go to the lower x.
export function gapPick(xs, grid) {
  let best = null, bestD = -1
  for (const g of grid) {
    let d = Infinity
    for (const x of xs) d = Math.min(d, Math.abs(g - x))
    if (d > bestD + 1e-12) { bestD = d; best = g }
  }
  return best
}

const trueModel = (sc) => { const law = lawById(sc.truth.law); const f = compile(law.eq, [symbolOf(law)]); return { f, theta: f.params.map((p) => sc.truth.theta[p]) } }

// The noise-free screen. Fit each rival to the true curve at the first measurements, then ask how far apart rival and truth get over the range,
// in units of the scatter. No strategy is run and no random number is drawn. The closest rival (the smallest maximum) is the one that matters.
export function screenOne(sc) {
  const { f, theta } = trueModel(sc)
  const sd = sc.noise.sd
  const truthAt = (x) => { const v = f.value([x], theta); return sc.logScale ? Math.log(v) : v }
  const prep = prepare(sc.start.map((x) => ({ x, y: f.value([x], theta) })), { logScale: sc.logScale, noise: { mode: 'given', sd } })
  const grid = candidateGrid(sc.range.lo, sc.range.hi, sc.range.step)
  const span = sc.range.hi - sc.range.lo
  const gap1 = gapPick(sc.start, grid)
  const rivals = []
  for (const id of sc.rivals.filter((r) => r !== sc.truth.law)) {
    const e = fitOne({ id, name: id, lawId: id }, prep, 'x')
    if (e.error || !e.fit?.ok) { rivals.push({ id, error: e.error ?? 'fit failed' }); continue }
    const z = grid.map((x) => { const v = e.model.value([x], e.fit.theta), t = truthAt(x); return Number.isFinite(v) && Number.isFinite(t) ? Math.abs(t - v) / sd : 0 })
    const zmax = Math.max(...z), at = grid[z.indexOf(zmax)]
    const zAt = (x) => z[grid.indexOf(x)] ?? 0
    rivals.push({ id, zmax, at, u: (at - sc.range.lo) / span, zLow: z[0], zHigh: z[z.length - 1], zGap1: zAt(gap1), gapRatio: zmax > 0 ? zAt(gap1) / zmax : 0 })
  }
  const ok = rivals.filter((r) => !r.error)
  const closest = ok.length === rivals.length && ok.length ? ok.reduce((a, b) => (b.zmax < a.zmax ? b : a)) : null
  const decidable = !!closest && closest.zmax >= SCREEN.minSeparation
  const interior = !!closest && Math.max(closest.zLow, closest.zHigh) <= SCREEN.endShare * closest.zmax
  return { id: sc.id, pair: sc.pair, layout: sc.layout, gapFirst: gap1, rivals, closest: closest?.id ?? null, zmax: closest?.zmax ?? null, at: closest?.at ?? null,
    u: closest?.u ?? null, gapRatio: closest?.gapRatio ?? null, decidable, interior, pass: decidable && interior,
    reason: !closest ? 'a rival could not be fitted' : !decidable ? 'rival and truth never differ by 3 scatter units' : !interior ? 'an end of the range is within 80% of the best point' : 'passes' }
}

function runScenario(sc, runs) {
  const { f, theta } = trueModel(sc)
  const si = CANDIDATES.indexOf(sc)
  const measure = (x, z) => { const v = f.value([x], theta); return sc.noise.relative ? v * Math.exp(sc.noise.sd * z) : v + sc.noise.sd * z }
  const models = sc.rivals.map((id) => ({ id, name: lawById(id).name, lawId: id }))
  const settings = (withRange) => ({ logScale: sc.logScale, noise: { mode: 'estimate' }, range: withRange ? sc.range : null, count: 1, replicates: 1 })
  const snap = (x) => (sc.range.step ? Math.round(x / sc.range.step) * sc.range.step : x)
  const grid = candidateGrid(sc.range.lo, sc.range.hi, sc.range.step)
  const out = []
  for (let r = 0; r < runs; r++) {
    const noise = rng(100e6 + 1e6 * si + 1000 * r)
    const start = sc.start.map((x) => ({ x, y: measure(x, noise.normal()) }))
    const zs = Array.from({ length: BUDGET }, () => noise.normal())
    const order = rng(300e6 + 1e6 * si + r)
    const even = Array.from({ length: BUDGET }, (_, j) => snap(sc.range.lo + ((sc.range.hi - sc.range.lo) * j) / (BUDGET - 1)))
    const ends = [even[0], even[BUDGET - 1], ...even.slice(1, BUDGET - 1)]
    for (let i = even.length - 1; i > 0; i--) { const j = Math.floor(order() * (i + 1)); [even[i], even[j]] = [even[j], even[i]] }
    const random = Array.from({ length: BUDGET }, () => snap(sc.range.lo + (sc.range.hi - sc.range.lo) * order()))
    const run = { r }
    for (const strategy of STRATEGIES) {
      const rows = start.slice()
      const rec = { x: [], trueShare: [], top: [], topShare: [], said: [] }
      for (let k = 0; k <= BUDGET; k++) {
        const a = analyse({ rows, xName: 'x', models, settings: settings(strategy === 'designed' && k < BUDGET) })
        const ranked = a.judgement.ranked
        rec.trueShare.push(a.entries.find((e) => e.id === sc.truth.law)?.share ?? null)
        rec.top.push(ranked[0]?.id ?? null); rec.topShare.push(ranked[0]?.share ?? null)
        if (k === BUDGET) break
        let x
        if (strategy === 'designed') {
          const pick = a.planning.picks[0]
          rec.said.push(pick ? { pDecide: pick.pDecide, frac: pick.frac } : null)
          x = pick?.x ?? a.planning.check?.x ?? even[k]
        } else if (strategy === 'gap') x = gapPick(rows.map((q) => q.x), grid)
        else x = strategy === 'even' ? even[k] : strategy === 'ends' ? ends[k] : random[k]
        rec.x.push(x)
        rows.push({ x, y: measure(x, zs[k]) })
      }
      run[strategy] = rec
    }
    out.push(run)
  }
  return out
}

const mean = (v) => v.reduce((a, b) => a + b, 0) / v.length
const quantile = (sorted, q) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.round(q * (sorted.length - 1))))]
export const label = (lo, hi) => (lo > 0 ? 'clearly better' : hi < 0 ? 'clearly worse' : 'no clear difference')

// 95% interval of the pooled mean difference. groups: one entry per law pair, each a list of its scenarios, each a list of per-run differences.
// The pooled value is the mean over pairs of the mean over that pair's scenarios of the scenario's mean. twoLevel: resample the pairs too
// (the two layouts of one pair share their laws, so they are not independent scenarios); the runs of every scenario are always resampled.
export function bootstrap(groups, next, twoLevel, B = 2000) {
  const n = groups.length, reps = []
  for (let b = 0; b < B; b++) {
    let tot = 0
    for (let i = 0; i < n; i++) {
      const scenarios = groups[twoLevel ? Math.floor(next() * n) : i]
      let inner = 0
      for (const v of scenarios) {
        let s = 0
        for (let j = 0; j < v.length; j++) s += v[Math.floor(next() * v.length)]
        inner += s / v.length
      }
      tot += inner / scenarios.length
    }
    reps.push(tot / n)
  }
  reps.sort((a, b) => a - b)
  return { lo: quantile(reps, 0.025), hi: quantile(reps, 0.975) }
}

function load(id) {
  const plain = join(OUT, `sim_${id}.json`)
  return JSON.parse(existsSync(plain) ? readFileSync(plain, 'utf8') : gunzipSync(readFileSync(`${plain}.gz`)).toString('utf8'))
}

function combine() {
  const screen = JSON.parse(readFileSync(join(OUT, 'screen.json'), 'utf8'))
  const kept = screen.candidates.filter((c) => c.pass)
  const all = kept.map((c) => ({ ...load(c.id), screen: c }))
  const correct = (rec, k) => ((rec.trueShare[k] ?? 0) >= DECIDED_SHARE ? 1 : 0)
  const wrong = (sc, rec, k) => (rec.topShare[k] >= DECIDED_SHARE && rec.top[k] !== sc.truth.law ? 1 : 0)
  const summary = { made: new Date().toISOString().slice(0, 10), budget: BUDGET, decided: DECIDED_SHARE, practical: PRACTICAL, primary: PRIMARY, screenRule: SCREEN, scenarios: [], pooled: {},
    note: 'Simulated measurements with the true law known. Not laboratory results.' }
  for (const d of all) {
    const sc = CANDIDATES.find((s) => s.id === d.scenario)
    const row = { id: sc.id, pair: sc.pair, layout: sc.layout, title: sc.title, runs: d.runs.length, screen: { at: d.screen.at, u: d.screen.u, zmax: d.screen.zmax, gapRatio: d.screen.gapRatio }, after: {} }
    for (const k of CHECKS) row.after[k] = Object.fromEntries(STRATEGIES.map((s) => [s, { correct: mean(d.runs.map((r) => correct(r[s], k))), wrong: mean(d.runs.map((r) => wrong(sc, r[s], k))),
      meanTrueShare: mean(d.runs.map((r) => r[s].trueShare[k] ?? 0)) }]))
    const u = (x) => (x - sc.range.lo) / (sc.range.hi - sc.range.lo)
    row.firstPoint = Object.fromEntries(['designed', 'gap'].map((s) => { const v = d.runs.map((r) => u(r[s].x[0])).sort((a, b) => a - b); return [s, { q25: quantile(v, 0.25), median: quantile(v, 0.5), q75: quantile(v, 0.75) }] }))
    summary.scenarios.push(row)
  }
  const next = rng(20261223)
  const diffsOf = (set, other, k) => set.map((d) => d.runs.map((r) => correct(r.designed, k) - correct(r[other], k)))
  const make = (set, other, k, extra = {}) => {
    const diffs = diffsOf(set, other, k)
    const pairs = [...new Set(set.map((d) => CANDIDATES.find((c) => c.id === d.scenario).pair))]
    const groups = pairs.map((p) => set.map((d, i) => (CANDIDATES.find((c) => c.id === d.scenario).pair === p ? diffs[i] : null)).filter(Boolean))
    const two = bootstrap(groups, next, true), runsOnly = bootstrap(groups, next, false)
    const per = set.map((d, i) => { const b = bootstrap([[diffs[i]]], next, false); return { id: d.scenario, diff: mean(diffs[i]), lo: b.lo, hi: b.hi, label: label(b.lo, b.hi) } })
    return { diff: mean(groups.map((g) => mean(g.map(mean)))), lo: two.lo, hi: two.hi, label: label(two.lo, two.hi), runsOnly, scenarios: set.length, pairs: pairs.length,
      better: per.filter((p) => p.label === 'clearly better').length, worse: per.filter((p) => p.label === 'clearly worse').length, perScenario: per, ...extra }
  }
  for (const other of ['gap', 'ends', 'even', 'random']) for (const k of [1, 2, 3, 4]) {
    const primary = other === PRIMARY.other && k === PRIMARY.k
    summary.pooled[`designed-minus-${other}-after-${k}`] = make(all, other, k, { primary })
    if (other === 'gap') { // the pre-registered split: does the person's first choice already sit near the best point?
      const near = all.filter((d) => d.screen.gapRatio >= SCREEN.nearGap), far = all.filter((d) => d.screen.gapRatio < SCREEN.nearGap)
      if (near.length) summary.pooled[`designed-minus-gap-after-${k}-gap-near-best`] = make(near, 'gap', k)
      if (far.length) summary.pooled[`designed-minus-gap-after-${k}-gap-misses`] = make(far, 'gap', k)
    }
  }
  writeFileSync(join(OUT, 'simulation_summary.json'), JSON.stringify(summary, null, 1) + '\n')
  return summary
}

const args = process.argv.slice(2)
const arg = (name) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] ?? true : null }
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  mkdirSync(OUT, { recursive: true })
  if (arg('screen')) {
    const rows = CANDIDATES.map(screenOne)
    writeFileSync(join(OUT, 'screen.json'), JSON.stringify({ made: new Date().toISOString().slice(0, 10), rule: SCREEN, candidates: rows }, null, 1) + '\n')
    for (const r of rows) console.log(`${r.id.padEnd(16)} ${r.pass ? 'PASS' : 'fail'}  closest ${String(r.closest).padEnd(14)} zmax ${r.zmax?.toFixed(1).padStart(6)} at u ${r.u?.toFixed(2)}  gap-first ${r.gapFirst}  gap/best ${r.gapRatio?.toFixed(2)}  ${r.pass ? '' : r.reason}`)
    console.log(`${rows.filter((r) => r.pass).length} of ${rows.length} pass`)
  } else if (arg('combine')) {
    const s = combine()
    for (const sc of s.scenarios) {
      console.log(`\n${sc.id} (${sc.runs} runs): best point at ${(100 * sc.screen.u).toFixed(0)}% of the range, the largest-gap rule's first point is ${(100 * sc.screen.gapRatio).toFixed(0)}% as good`)
      for (const k of CHECKS) console.log(`  after ${k}: ` + STRATEGIES.map((st) => `${st} ${(100 * sc.after[k][st].correct).toFixed(0)}%`).join(' | '))
    }
    console.log()
    for (const [k, v] of Object.entries(s.pooled)) console.log(`${k}${v.primary ? ' (primary)' : ''}: ${(100 * v.diff).toFixed(1)} points [${(100 * v.lo).toFixed(1)}, ${(100 * v.hi).toFixed(1)}] ${v.label}; runs only [${(100 * v.runsOnly.lo).toFixed(1)}, ${(100 * v.runsOnly.hi).toFixed(1)}]; ${v.scenarios} scenarios from ${v.pairs} law pairs: clearly better in ${v.better}, clearly worse in ${v.worse}`)
  } else {
    const sc = CANDIDATES.find((s) => s.id === arg('scenario'))
    if (!sc) { console.error(`--scenario must be one of ${CANDIDATES.map((s) => s.id).join(', ')}`); process.exit(1) }
    const runs = Number(arg('runs') ?? 400)
    const t0 = Date.now()
    const result = runScenario(sc, runs)
    writeFileSync(join(OUT, `sim_${sc.id}.json`), JSON.stringify({ scenario: sc.id, title: sc.title, settings: sc, runs: result }) + '\n')
    console.log(`${sc.id}: ${runs} runs in ${((Date.now() - t0) / 1000).toFixed(0)} s`)
  }
}
