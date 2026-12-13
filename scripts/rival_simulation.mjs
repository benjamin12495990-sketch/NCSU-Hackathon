// Does the measurement the rival-explanations page proposes tell explanations apart faster than the obvious alternatives?
// A simulation with the truth known. Everything goes through analyse(), the same function the page calls.
//
//   node scripts/rival_simulation.mjs --scenario langmuir --runs 200     one scenario -> research/rival_models/sim_<id>.json
//   node scripts/rival_simulation.mjs --combine                          all scenario files -> simulation_summary.json
//
// Fixed before any run was looked at (the script was not tuned afterwards; see research/rival_models/README.md):
//   strategies   designed = the page's proposal, one measurement at a time
//                even     = four points evenly spaced over the range, ends included, taken in a random order
//                random   = points drawn uniformly over the range
//   ends         (post-hoc, added after DEC-049's run, see DEC-050 and research/rival_models/README.md) the two ends of the range
//                first, then the two evenly spaced points between them, in that order: what a person who knows the system might do.
//                It uses no random numbers, so the other three strategies and their intervals are exactly as they were without it.
//   pairing      the strategies share the starting measurements and the random error of the k-th added measurement
//   outcome      "correctly decided": the law the data were made from holds at least 95% of the evidence
//   primary      designed minus even, share of runs correctly decided after 2 added measurements, pooled over the five
//                scenarios whose true law is listed; 95% interval by resampling runs within each scenario (2,000 resamples)
//   post-hoc     (added after the first results were seen, written to research/rival_models/posthoc_surprise/ with --out) how often
//                an added measurement fell outside the 99% range of every listed explanation: engine.js surprise()
//   also         after 1 and 4 measurements; against random; the planner's stated chance of deciding against what happened;
//                and one scenario whose true law is NOT listed, reported separately
// These are simulated measurements, not laboratory ones.
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { analyse, surprise } from '../src/lib/rival/engine.js'
import { compile } from '../src/lib/rival/expr.js'
import { rng } from '../src/lib/rival/stats.js'
import { lawById, symbolOf } from '../src/lib/rival/library.js'
import { DECIDED_SHARE } from '../src/lib/rival/evidence.js'

const outArg = process.argv.indexOf('--out')
const OUT = outArg > 0 ? process.argv[outArg + 1] : join(dirname(fileURLToPath(import.meta.url)), '..', 'research', 'rival_models') // --out: a rehearsal's folder
const BUDGET = 4
const STRATEGIES = ['designed', 'even', 'random', 'ends']

// truth: a library law and its parameter values (by name). start: where the first measurements are. noise: sd, relative or absolute.
export const SCENARIOS = [
  { id: 'langmuir', title: 'Langmuir (true) against Freundlich', truth: { law: 'langmuir', theta: { qm: 10, K: 0.6 } }, rivals: ['langmuir', 'freundlich'],
    start: [0.5, 1.2, 1.9, 2.6, 3.3, 4], range: { lo: 0.2, hi: 30 }, noise: { sd: 0.15 } },
  { id: 'vft', title: 'VFT (true) against Arrhenius, log scale', truth: { law: 'vft', theta: { A: 5, B: 1000, T0: 180 } }, rivals: ['arrhenius', 'vft'],
    start: [340, 352, 364, 376, 388, 400], range: { lo: 260, hi: 420, step: 5 }, noise: { sd: 0.04, relative: true }, logScale: true },
  { id: 'firstorder', title: 'First-order growth (true) against second-order', truth: { law: 'first-order', theta: { yinf: 40, k: 0.3 } }, rivals: ['first-order', 'second-order'],
    start: [0.5, 1.2, 1.9, 2.6, 3.3, 4], range: { lo: 0, hi: 30 }, noise: { sd: 0.6 } },
  { id: 'hallpetch', title: 'Hall-Petch (true) against inverse grain size', truth: { law: 'hall-petch', theta: { s0: 70, k: 300 } }, rivals: ['hall-petch', 'grain-inverse'],
    start: [10, 28, 46, 64, 82, 100], range: { lo: 1, hi: 200 }, noise: { sd: 3 } },
  { id: 'gordontaylor', title: 'Gordon-Taylor (true) against Fox and the linear rule', truth: { law: 'gordon-taylor', theta: { P1: 300, P2: 380, k: 0.5 } },
    rivals: ['mix-linear', 'fox', 'gordon-taylor'], start: [0.3, 0.4, 0.5, 0.6, 0.7], range: { lo: 0, hi: 1 }, noise: { sd: 2 } },
  { id: 'unlisted', title: 'True law not listed: Sips data, Langmuir against Freundlich', truth: { law: 'sips', theta: { qm: 10, K: 0.5, n: 1.6 } }, rivals: ['langmuir', 'freundlich'],
    start: [0.5, 1.2, 1.9, 2.6, 3.3, 4], range: { lo: 0.2, hi: 30 }, noise: { sd: 0.15 }, misspecified: true },
]

function runScenario(sc, runs) {
  const law = lawById(sc.truth.law)
  const f = compile(law.eq, [symbolOf(law)])
  const theta = f.params.map((p) => sc.truth.theta[p])
  const si = SCENARIOS.indexOf(sc)
  const measure = (x, z) => { const v = f.value([x], theta); return sc.noise.relative ? v * Math.exp(sc.noise.sd * z) : v + sc.noise.sd * z }
  const models = sc.rivals.map((id) => ({ id, name: lawById(id).name, lawId: id }))
  const settings = (withRange) => ({ logScale: !!sc.logScale, noise: { mode: 'estimate' }, range: withRange ? sc.range : null, count: 1, replicates: 1 })
  const snap = (x) => (sc.range.step ? Math.round(x / sc.range.step) * sc.range.step : x)
  const out = []
  for (let r = 0; r < runs; r++) {
    const noise = rng(1e6 * (si + 1) + 1000 * r)
    const start = sc.start.map((x) => ({ x, y: measure(x, noise.normal()) }))
    const zs = Array.from({ length: BUDGET }, () => noise.normal()) // the k-th added measurement has the same error under every strategy
    const order = rng(7e6 * (si + 1) + r)
    const even = Array.from({ length: BUDGET }, (_, j) => snap(sc.range.lo + ((sc.range.hi - sc.range.lo) * j) / (BUDGET - 1)))
    const ends = [even[0], even[BUDGET - 1], ...even.slice(1, BUDGET - 1)] // before the shuffle below
    for (let i = even.length - 1; i > 0; i--) { const j = Math.floor(order() * (i + 1)); [even[i], even[j]] = [even[j], even[i]] }
    const random = Array.from({ length: BUDGET }, () => snap(sc.range.lo + (sc.range.hi - sc.range.lo) * order()))
    const run = { r }
    for (const strategy of STRATEGIES) {
      const rows = start.slice()
      const rec = { x: [], trueShare: [], top: [], topShare: [], flagged: [], said: [], surprised: [] }
      for (let k = 0; k <= BUDGET; k++) {
        const a = analyse({ rows, xName: 'x', models, settings: settings(strategy === 'designed' && k < BUDGET) })
        const ranked = a.judgement.ranked
        rec.trueShare.push(a.entries.find((e) => e.id === sc.truth.law)?.share ?? null)
        rec.top.push(ranked[0]?.id ?? null); rec.topShare.push(ranked[0]?.share ?? null)
        rec.flagged.push(ranked[0] ? ranked[0].adequacy === 'poor' || ranked[0].adequacy === 'suspect' : null)
        if (k === BUDGET) break
        let x
        if (strategy === 'designed') {
          const pick = a.planning.picks[0]
          rec.said.push(pick ? { pDecide: pick.pDecide, frac: pick.frac } : null)
          x = pick?.x ?? a.planning.check?.x ?? even[k] // nothing to plan: test the leader where it differs most from the runner-up
        } else x = strategy === 'even' ? even[k] : strategy === 'ends' ? ends[k] : random[k]
        rec.x.push(x)
        const y = measure(x, zs[k])
        rec.surprised.push(surprise(a, x, y)?.none ?? null) // added after the first results were seen: post-hoc
        rows.push({ x, y })
      }
      run[strategy] = rec
    }
    out.push(run)
  }
  return out
}

const mean = (v) => v.reduce((a, b) => a + b, 0) / v.length
const quantile = (sorted, q) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.round(q * (sorted.length - 1))))]

function combine() {
  const files = readdirSync(OUT).filter((f) => /^sim_.*\.json$/.test(f)).sort()
  const all = files.map((f) => JSON.parse(readFileSync(join(OUT, f), 'utf8')))
  const correct = (sc, rec, k) => (rec.trueShare[k] ?? 0) >= DECIDED_SHARE ? 1 : 0
  const wrong = (sc, rec, k) => (rec.topShare[k] >= DECIDED_SHARE && rec.top[k] !== sc.truth.law ? 1 : 0)
  const summary = { made: new Date().toISOString().slice(0, 10), budget: BUDGET, decided: DECIDED_SHARE, scenarios: [], pooled: {}, note: 'Simulated measurements with the true law known. Not laboratory results.' }
  for (const d of all) {
    const sc = SCENARIOS.find((s) => s.id === d.scenario)
    const row = { id: sc.id, title: sc.title, runs: d.runs.length, misspecified: !!sc.misspecified, after: {} }
    for (const k of [0, 1, 2, 4]) {
      row.after[k] = Object.fromEntries(STRATEGIES.map((s) => [s, {
        correct: mean(d.runs.map((r) => correct(sc, r[s], k))), wrong: mean(d.runs.map((r) => wrong(sc, r[s], k))),
        meanTrueShare: sc.misspecified ? null : mean(d.runs.map((r) => r[s].trueShare[k] ?? 0)), leaderFlagged: mean(d.runs.map((r) => (r[s].flagged[k] ? 1 : 0))) }]))
    }
    // the planner's stated chance of deciding with its first measurement, against how often one explanation did reach the mark
    const first = d.runs.filter((r) => r.designed.said[0] && r.designed.topShare[0] < DECIDED_SHARE)
    row.calibration = first.length ? { runs: first.length, stated: mean(first.map((r) => r.designed.said[0].pDecide)), happened: mean(first.map((r) => (r.designed.topShare[1] >= DECIDED_SHARE ? 1 : 0))) } : null
    if (d.runs[0].designed.surprised) row.surprise = Object.fromEntries(STRATEGIES.map((s) => [s, {
      first: mean(d.runs.map((r) => (r[s].surprised[0] ? 1 : 0))), firstTwo: mean(d.runs.map((r) => (r[s].surprised.slice(0, 2).some(Boolean) ? 1 : 0))),
      any: mean(d.runs.map((r) => (r[s].surprised.some(Boolean) ? 1 : 0))) }]))
    row.whereDesigned = [...new Set(d.runs.map((r) => r.designed.x[0]))].length <= 6
      ? Object.fromEntries([...new Set(d.runs.map((r) => r.designed.x[0]))].map((x) => [x, d.runs.filter((r) => r.designed.x[0] === x).length]))
      : { min: Math.min(...d.runs.map((r) => r.designed.x[0])), median: quantile(d.runs.map((r) => r.designed.x[0]).sort((a, b) => a - b), 0.5), max: Math.max(...d.runs.map((r) => r.designed.x[0])) }
    summary.scenarios.push(row)
  }
  // pooled paired difference over the scenarios whose true law is listed, resampling runs within each scenario
  const listed = all.filter((d) => !SCENARIOS.find((s) => s.id === d.scenario).misspecified)
  const boot = rng(20261212)
  for (const other of ['even', 'random', 'ends']) for (const k of [1, 2, 4]) { // 'ends' last: the resampling stream of the others is unchanged
    const diffs = listed.map((d) => { const sc = SCENARIOS.find((s) => s.id === d.scenario); return d.runs.map((r) => correct(sc, r.designed, k) - correct(sc, r[other], k)) })
    const point = mean(diffs.map(mean))
    const reps = []
    for (let b = 0; b < 2000; b++) reps.push(mean(diffs.map((v) => { let s = 0; for (let i = 0; i < v.length; i++) s += v[Math.floor(boot() * v.length)]; return s / v.length })))
    reps.sort((a, b) => a - b)
    const per = listed.map((d, i) => {
      const v = diffs[i], rr = []
      for (let b = 0; b < 2000; b++) { let s = 0; for (let j = 0; j < v.length; j++) s += v[Math.floor(boot() * v.length)]; rr.push(s / v.length) }
      rr.sort((a, b) => a - b)
      return { id: d.scenario, diff: mean(v), lo: quantile(rr, 0.025), hi: quantile(rr, 0.975) }
    })
    summary.pooled[`designed-minus-${other}-after-${k}`] = { diff: point, lo: quantile(reps, 0.025), hi: quantile(reps, 0.975), perScenario: per, primary: other === 'even' && k === 2, ...(other === 'ends' ? { posthoc: true } : {}) }
  }
  writeFileSync(join(OUT, 'simulation_summary.json'), JSON.stringify(summary, null, 1) + '\n')
  return summary
}

const args = process.argv.slice(2)
const arg = (name) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] ?? true : null }
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  mkdirSync(OUT, { recursive: true })
  if (arg('combine')) {
    const s = combine()
    for (const sc of s.scenarios) {
      console.log(`\n${sc.title} (${sc.runs} runs)`)
      for (const k of [0, 1, 2, 4]) console.log(`  after ${k}: ` + STRATEGIES.map((st) => `${st} correct ${(100 * sc.after[k][st].correct).toFixed(0)}% wrong ${(100 * sc.after[k][st].wrong).toFixed(0)}% flagged ${(100 * sc.after[k][st].leaderFlagged).toFixed(0)}%`).join(' | '))
      if (sc.calibration) console.log(`  planner said ${(100 * sc.calibration.stated).toFixed(0)}% chance to decide in one; it happened in ${(100 * sc.calibration.happened).toFixed(0)}% of ${sc.calibration.runs} runs`)
      console.log('  first designed point:', JSON.stringify(sc.whereDesigned))
      if (sc.surprise) console.log('  result outside every 99% range (post-hoc): ' + STRATEGIES.map((st) => `${st} first ${(100 * sc.surprise[st].first).toFixed(0)}% first two ${(100 * sc.surprise[st].firstTwo).toFixed(0)}% any of four ${(100 * sc.surprise[st].any).toFixed(0)}%`).join(' | '))
    }
    console.log()
    for (const [k, v] of Object.entries(s.pooled)) console.log(`${k}${v.primary ? ' (primary)' : ''}: ${(100 * v.diff).toFixed(1)} points [${(100 * v.lo).toFixed(1)}, ${(100 * v.hi).toFixed(1)}]  ` + v.perScenario.map((p) => `${p.id} ${(100 * p.diff).toFixed(0)} [${(100 * p.lo).toFixed(0)}, ${(100 * p.hi).toFixed(0)}]`).join('; '))
  } else {
    const sc = SCENARIOS.find((s) => s.id === arg('scenario'))
    if (!sc) { console.error(`--scenario must be one of ${SCENARIOS.map((s) => s.id).join(', ')}`); process.exit(1) }
    const runs = Number(arg('runs') ?? 200)
    const t0 = Date.now()
    const result = runScenario(sc, runs)
    writeFileSync(join(OUT, `sim_${sc.id}.json`), JSON.stringify({ scenario: sc.id, title: sc.title, settings: sc, runs: result }) + '\n')
    console.log(`${sc.id}: ${runs} runs in ${((Date.now() - t0) / 1000).toFixed(0)} s`)
  }
}
