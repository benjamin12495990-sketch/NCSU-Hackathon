// The statistics, the evidence shares and the planning criterion, checked against an independent SciPy/NumPy implementation
// (fixtures/reference.json, written by scripts/rival_reference_values.py), and the whole tool end to end.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { erf } from './expr.js'
import { chi2Sf, fSf, normCdf, normInv, rng, runsTest, tCdf, tInv } from './stats.js'
import { compile } from './expr.js'
import { fitModel } from './fit.js'
import { EXACT_REL, judge, pText, ratioText, verdict } from './evidence.js'
import { candidateGrid, entropy, infoGain, plan, roundStep, setInfo } from './design.js'
import { MIN_SHARE, analyse, curveOf, findRivals, fitOne, inputSymbol, prepare, sameCurve, surprise } from './engine.js'
import { FAMILIES, LAWS, forFraction, lawApplies, lawById, lawProblem, lawSetup, symbolOf } from './library.js'
import { EXAMPLES, simulate } from './examples.js'

const here = dirname(fileURLToPath(import.meta.url))
const ref = JSON.parse(readFileSync(join(here, 'fixtures', 'reference.json'), 'utf8'))
const rel = (a, b, tol, what = '') => assert.ok(Math.abs(a - b) <= tol * Math.max(Math.abs(b), 1e-300), `${what} ${a} vs ${b}`)
const abs = (a, b, tol, what = '') => assert.ok(Math.abs(a - b) <= tol, `${what} ${a} vs ${b}`)

test('probability functions agree with SciPy', () => {
  for (const [z, p] of ref.normCdf) rel(normCdf(z), p, 1e-11, `normCdf(${z})`)
  for (const [p, z] of ref.normInv) abs(normInv(p), z, 1e-9, `normInv(${p})`)
  for (const [x, v] of ref.erf) abs(erf(x), v, 1e-14, `erf(${x})`)
  for (const [x, df, p] of ref.chi2Sf) rel(chi2Sf(x, df), p, 1e-10, `chi2Sf(${x},${df})`)
  for (const [f, a, b, p] of ref.fSf) rel(fSf(f, a, b), p, 1e-10, `fSf(${f},${a},${b})`)
  for (const [t, df, p] of ref.tCdf) rel(tCdf(t, df), p, 1e-10, `tCdf(${t},${df})`)
  for (const [p, df, t] of ref.tInv) rel(tInv(p, df), t, 1e-9, `tInv(${p},${df})`)
})

test('runs test: exact probability matches enumeration of every arrangement', () => {
  // one sequence for each reference case (n1 plus signs, n2 minus signs, r runs)
  const cases = { '4,4,2': '++++----', '4,4,4': '++--++--', '7,7,3': '+++-------++++', '7,7,6': '++--++---+++--', '5,9,4': '++---+++------',
    '3,11,5': '--+--++-------', '8,6,7': '++--++--++--++', '6,6,12': '+-+-+-+-+-+-' }
  for (const [n1, n2, r, p] of ref.runs) {
    const got = runsTest([...cases[`${n1},${n2},${r}`]].map((c) => (c === '+' ? 1 : -1)))
    assert.deepEqual([got.n1, got.n2, got.runs], [n1, n2, r])
    abs(got.pFew, p, 1e-12, `runs(${n1},${n2},${r})`)
  }
  assert.equal(runsTest([1, 0, -1, 1]).runs, 3) // an exact zero is dropped
})

test('evidence: likelihood, BIC, AICc, shares and lack-of-fit against NumPy', () => {
  const { x, y, models, known } = ref.evidence
  const data = { X: x.map((v) => [v]), y, sigma: null }
  const eqs = { line: 'a + b * x', quadratic: 'a + b * x + c * x^2', proportional: 'b * x' }
  const entries = models.map((m) => ({ id: m.name, name: m.name, fit: fitModel(compile(eqs[m.name], ['x']), data) }))
  const j = judge(entries, data)
  rel(j.pureError.ss, ref.evidence.pureError.ss, 1e-12)
  assert.equal(j.pureError.df, ref.evidence.pureError.df)
  for (const m of models) {
    const row = j.rows.find((r) => r.id === m.name)
    rel(row.S, m.rss, 1e-9, `${m.name} rss`)
    rel(row.logLik, m.logLik, 1e-9, `${m.name} logLik`)
    rel(row.bic, m.bic, 1e-9, `${m.name} bic`)
    rel(row.aicc, m.aicc, 1e-9, `${m.name} aicc`)
    rel(row.share, m.share, 1e-7, `${m.name} share`)
    rel(row.pMisfit, m.pLackOfFit, 1e-7, `${m.name} lack of fit`)
    assert.equal(row.misfitTest, 'lack-of-fit F')
  }
  // a known noise level: chi-square misfit and the likelihood without a fitted noise term
  const dataK = { ...data, sigma: x.map(() => 0.6) }
  const jk = judge(known.map((m) => ({ id: m.name, name: m.name, fit: fitModel(compile(eqs[m.name], ['x']), dataK) })), dataK, { known: true })
  for (const m of known) {
    const row = jk.rows.find((r) => r.id === m.name)
    rel(row.S, m.chi2, 1e-9); rel(row.logLik, m.logLik, 1e-9); rel(row.bic, m.bic, 1e-9); rel(row.pChi2, m.pMisfit, 1e-8)
    // with eight or more points the pattern (runs) test is made as well, and the smaller p is doubled
    assert.ok(row.runs.pFew != null && row.misfitDoubled)
    rel(row.pMisfit, Math.min(1, 2 * Math.min(row.pChi2, row.runs.pFew)), 1e-12)
  }
  assert.equal(jk.noise.source, 'given')
})

test('weighted fit agrees with scipy.optimize.curve_fit', () => {
  const w = ref.weightedFit
  const m = compile('qm * K * c / (1 + K * c)', ['c'])
  const fit = fitModel(m, { X: w.c.map((v) => [v]), y: w.q, sigma: w.sd })
  fit.theta.forEach((t, i) => rel(t, w.theta[i], 1e-6))
  rel(fit.S, w.chi2, 1e-8)
  fit.covUnscaled.forEach((row, i) => row.forEach((v, k) => rel(v, w.cov[i][k], 1e-4))) // absolute sigmas: the covariance as it is
  const un = fitModel(m, { X: w.c.map((v) => [v]), y: w.q, sigma: null })
  un.theta.forEach((t, i) => rel(t, w.thetaUnweighted[i], 1e-6))
  const s2 = un.S / un.dof
  un.covUnscaled.forEach((row, i) => row.forEach((v, k) => rel(v * s2, w.covUnweighted[i][k], 1e-4)))
})

test('expected information of one measurement agrees with numerical integration in SciPy', () => {
  for (const c of ref.infoOne) {
    const g = infoGain(c.mus.map((mu, i) => ({ mu, v: c.vs[i] })), c.ws)
    abs(g.nats, c.nats, 2e-6, `info ${JSON.stringify(c.mus)}`)
    abs(g.pDecide, c.pDecide, 5e-3, `pDecide ${JSON.stringify(c.mus)}`)
    assert.ok(g.nats <= entropy(c.ws) + 1e-9)
  }
})

test('expected information: a prediction far narrower than another is not stepped over', () => {
  // [means, variances, shares, nats, chance of deciding] from scripts/rival_info_narrow_reference.py (dense-grid sums in NumPy).
  // The first version integrated on an even grid and was off by 0.05 nats in the first case (the review's finding inference-7).
  const cases = [
    [[0, 0], [1, 1e-4], [0.5, 0.5], 0.640613, 0.95764],
    [[0, 0.05], [1, 1e-4], [0.5, 0.5], 0.640663, 0.9577],
    [[0, 0.02, 0.05], [1, 4e-4, 1e-4], [0.4, 0.3, 0.3], 0.806435, 0.49772],
    [[0, 3], [1, 2.25], [0.6, 0.4], 0.415888, 0.512],
    [[1, 1.5, 40], [4, 0.01, 900], [0.2, 0.5, 0.3], 0.881516, 0.7698],
  ]
  for (const [mus, vs, ws, nats, pDecide] of cases) {
    const g = infoGain(mus.map((mu, i) => ({ mu, v: vs[i] })), ws)
    abs(g.nats, nats, 2e-6, `nats ${JSON.stringify(mus)}`)
    abs(g.pDecide, pDecide, 2e-5, `pDecide ${JSON.stringify(mus)}`)
  }
})

test('joint information of several measurements agrees with a large Monte Carlo run in NumPy', () => {
  let checked = 0
  for (const c of ref.infoJoint) {
    // Two straight-line explanations with given parameter covariances: build "fits" by hand.
    const model = compile('a + b * x', ['x'])
    const active = c.theta.map((theta, i) => ({ id: String(i), name: String(i), model, share: c.ws[i],
      fit: { ok: true, p: 2, theta, covUnscaled: c.cov[i] } }))
    // Every reference set is scored as given (plan() would choose its own points), so none of the cases can be skipped.
    const sigma = Math.sqrt(c.sigma2)
    const got = setInfo(active, c.xs, { sigma, covScale: 1, samples: 20000 })
    assert.ok(got, `the set ${c.xs} can be scored`)
    abs(got.nats, c.nats, 0.006, `joint info at ${c.xs}`)
    checked++
  }
  assert.equal(checked, ref.infoJoint.length)
  assert.ok(ref.infoJoint.some((c) => new Set(c.xs).size > 1), 'at least one reference set has different points, which is what tests the correlation between them')
})

test('planning: zero where explanations agree, largest where they part, and never above the entropy', () => {
  const rand = rng(5)
  const xs = [1, 2, 3, 4, 5, 6]
  const rows = xs.map((x) => ({ x, y: 2 + 0.5 * x + 0.05 * rand.normal() }))
  const a = analyse({ rows, xName: 'x', models: [{ id: 'line', name: 'Line', lawId: 'line' }, { id: 'quad', name: 'Quadratic', lawId: 'quadratic' }],
    settings: { range: { lo: 0, hi: 20 }, count: 1 } })
  const curve = a.planning.curve
  const inside = curve.filter((c) => c.x >= 2 && c.x <= 5).reduce((m, c) => Math.max(m, c.frac), 0)
  const edge = curve[curve.length - 1].frac
  assert.ok(edge > inside, `information at the far edge (${edge}) should exceed the middle of the data (${inside})`)
  for (const c of curve) assert.ok(c.nats >= 0 && c.nats <= a.planning.entropy + 1e-9)
  assert.equal(a.planning.picks[0].x, 20)
})

test('verdict wording follows the size of the ratio', () => {
  const r = (shares) => shares.map((share, i) => ({ id: String(i), name: `M${i}`, share, adequacy: 'ok' }))
  assert.equal(verdict(r([0.55, 0.45])).level, 'no-clear-difference')
  assert.match(verdict(r([0.4, 0.35, 0.25])).sentence, /3 explanations are within 3 to 1/)
  assert.equal(verdict(r([0.8, 0.2])).level, 'leaning')
  assert.equal(verdict(r([0.97, 0.03])).level, 'strong')
  assert.equal(verdict(r([0.999, 0.001])).level, 'very-strong')
  assert.equal(verdict(r([1])).level, 'single')
  assert.equal(verdict([]).level, 'none')
  const doubtful = verdict([{ id: 'a', name: 'A', share: 0.99, adequacy: 'suspect', pMisfit: 0.02, misfitTest: 'runs' }, { id: 'b', name: 'B', share: 0.01, adequacy: 'ok' }])
  assert.match(doubtful.sentence, /^Strong evidence for A over B/)
  assert.match(doubtful.caveats[0], /Perhaps none of the listed explanations is right/)
  assert.match(doubtful.caveats[0], /runs test, p = 0\.02\)/)
})

test('a leader that fails the fit check is never the subject of "evidence for"', () => {
  const leader = (share, p) => [{ id: 'a', name: 'A', share, adequacy: 'poor', pMisfit: p, misfitTest: 'chi-square', misfitDoubled: true }, { id: 'b', name: 'B', share: 1 - share, adequacy: 'poor', pMisfit: p, misfitTest: 'chi-square' }]
  const far = verdict(leader(0.9999, 1e-40))
  assert.equal(far.level, 'very-strong') // the level still describes the ratio
  assert.equal(far.unfit, true)
  assert.doesNotMatch(far.sentence, /evidence for A/)
  assert.match(far.sentence, /A leads B by more than 1,000 to 1 among the explanations listed, but it does not fit these measurements/)
  assert.match(far.sentence, /That is not evidence that A is right\.$/)
  assert.match(far.caveats.at(-1), /chi-square test, p < 0\.001, doubled because two tests were made/)
  const close = verdict(leader(0.6, 0.004))
  assert.equal(close.level, 'no-clear-difference')
  assert.match(close.sentence, /^A, the best supported explanation, does not fit these measurements/)
  assert.match(close.sentence, /Nor do the measurements tell it apart from B \(1\.5 to 1\)\.$/)
  assert.match(close.caveats.at(-1), /p = 0\.004/)
  const alone = verdict([{ id: 'a', name: 'A', share: 1, adequacy: 'poor', pMisfit: 0.0005, misfitTest: 'runs' }])
  assert.equal(alone.unfit, true)
  assert.match(alone.caveats.at(-1), /A misses the measurements in a way chance rarely produces \(runs test, p < 0\.001\)/)
  assert.equal(pText(0.0009999), 'p < 0.001'); assert.equal(pText(0.0123), 'p = 0.012'); assert.equal(pText(0.5), 'p = 0.5')
  assert.equal(verdict([{ id: 'a', name: 'A', share: 0.9, adequacy: 'ok' }, { id: 'b', name: 'B', share: 0.1, adequacy: 'ok' }]).unfit, false)
})

test('with neither a step nor a count the candidate points are round values between the ends as typed', () => {
  assert.deepEqual(candidateGrid(2, 200).slice(0, 4), [2, 3, 4, 5])
  assert.equal(candidateGrid(2, 200).length, 199)
  const frac = candidateGrid(0, 1)
  assert.equal(frac.length, 201); assert.equal(frac[1], 0.005); assert.equal(frac[43], 0.215); assert.equal(frac.at(-1), 1)
  const odd = candidateGrid(2.5, 98.75) // ends that are not round stay as typed; between them every half
  assert.deepEqual(odd.slice(0, 3), [2.5, 3, 3.5]); assert.deepEqual(odd.slice(-2), [98.5, 98.75])
  for (const [lo, hi] of [[0, 12.5], [260, 420], [1000, 1520], [0.001, 0.0035], [-3, 7], [10001, 10007.5], [1e-9, 4e-9], [5e6, 9e7]]) {
    const g = candidateGrid(lo, hi)
    assert.equal(g[0], lo); assert.equal(g.at(-1), hi)
    assert.ok(g.length >= 97 && g.length <= 243, `${lo}..${hi}: ${g.length} points`)
    assert.ok(g.every((v, i) => i === 0 || v > g[i - 1]), 'strictly increasing')
    const st = roundStep((hi - lo) / 240)
    assert.ok(g.slice(1, -1).every((v) => Math.abs(v / st - Math.round(v / st)) < 1e-6), 'interior points are multiples of the round spacing')
  }
  assert.deepEqual([0.83, 1, 1.01, 2.4, 2.6, 7, 0.004].map(roundStep), [1, 1, 2, 2.5, 5, 10, 0.005])
  assert.deepEqual(candidateGrid(0, 1, null, 5), [0, 0.25, 0.5, 0.75, 1]) // a count asked for: evenly spaced, as before
})

test('an explanation too weak to plan with is named, not silently dropped', () => {
  const rand = rng(11)
  const rows = Array.from({ length: 12 }, (_, i) => ({ x: i, y: 2 + 3 * i + 0.4 * rand.normal() }))
  const a = analyse({ rows, xName: 'x', models: [{ id: 'l', name: 'Line', lawId: 'line' }, { id: 'q', name: 'Quadratic', lawId: 'quadratic' }, { id: 'c', name: 'Constant', lawId: 'constant' }],
    settings: { noise: { mode: 'estimate' }, range: { lo: 0, hi: 20 }, count: 1, replicates: 1 } })
  assert.ok(a.entries.find((e) => e.id === 'c').share < MIN_SHARE)
  assert.deepEqual(a.planning.dropped, [{ id: 'c', name: 'Constant' }])
  assert.deepEqual(a.planning.picks[0].predictions.map((p) => p.id).sort(), ['l', 'q'])
})

test('a curve through every point cannot be judged when the noise is unknown', () => {
  const rows = [{ x: 1, y: 1 }, { x: 2, y: 3 }, { x: 3, y: 4 }]
  const a = analyse({ rows, xName: 'x', models: [{ id: 'q', name: 'Quadratic', lawId: 'quadratic' }, { id: 'l', name: 'Line', lawId: 'line' }], settings: {} })
  const q = a.entries.find((e) => e.id === 'q')
  assert.equal(q.row.judged, false)
  assert.equal(q.row.reason, 'saturated')
  assert.equal(a.entries.find((e) => e.id === 'l').row.judged, true)
})

test('every law in the library compiles, has the parameters it documents, and fits data made from itself', () => {
  const rand = rng(11)
  const famIds = new Set(FAMILIES.map((f) => f.id))
  const seen = new Set()
  for (const law of LAWS) {
    assert.ok(famIds.has(law.family), law.id)
    assert.ok(!seen.has(law.id), `duplicate id ${law.id}`)
    seen.add(law.id)
    const m = compile(law.eq, [symbolOf(law)])
    // the same order, not only the same names: bounds and starting values are matched to the fitter's parameters by it
    assert.deepEqual(m.params, law.params.map((p) => p.name), law.id)
    const limits = lawSetup(law, { x: [0.2, 0.5, 0.9], y: [1, 2, 3] })
    m.params.forEach((name, j) => {
      const doc = law.params.find((p) => p.name === name)
      if (typeof doc.lower === 'number') assert.equal(limits.lower[j], doc.lower, `${law.id}: lower limit of ${name}`)
      else if (doc.lower === undefined) assert.equal(limits.lower[j], -Infinity, `${law.id}: ${name} has no lower limit`)
    })
    // true parameter values that give a sensible curve for each law, then recover them from noisy data
    const truth = TRUTH[law.id]
    assert.ok(truth, `no test values for ${law.id}`)
    const theta = m.params.map((p) => truth.theta[p])
    const xs = candidateGrid(truth.x[0], truth.x[1], null, 14)
    const clean = xs.map((x) => m.value([x], theta))
    assert.ok(clean.every(Number.isFinite), `${law.id} has no value somewhere on its test range`)
    const span = Math.max(...clean) - Math.min(...clean) || Math.abs(clean[0])
    const y = clean.map((v) => v + 0.002 * span * rand.normal())
    assert.ok(lawApplies(law, xs), law.id)
    const setup = lawSetup(law, { x: xs, y })
    const fit = fitModel(m, { X: xs.map((x) => [x]), y, sigma: null }, setup)
    assert.ok(fit.ok, `${law.id}: ${fit.reason}`)
    const sd = Math.sqrt(fit.S / Math.max(1, fit.dof))
    assert.ok(sd < 0.01 * span, `${law.id}: fit scatter ${sd} against a span of ${span}`)
  }
})
// For each law: parameter values and an input range on which its curve is well behaved.
const TRUTH = {
  constant: { theta: { a: 3 }, x: [1, 10] }, proportional: { theta: { b: 2 }, x: [1, 10] }, line: { theta: { a: 1, b: 2 }, x: [0, 10] },
  quadratic: { theta: { a: 1, b: 2, c: -0.1 }, x: [0, 10] }, power: { theta: { a: 2, b: 1.5 }, x: [0.5, 10] },
  exponential: { theta: { a: 2, b: 0.3 }, x: [0, 10] }, logarithm: { theta: { a: 1, b: 2 }, x: [0.5, 20] },
  reciprocal: { theta: { a: 1, b: 4 }, x: [0.5, 10] }, hyperbola: { theta: { a: 10, b: 3 }, x: [0, 20] },
  expplateau: { theta: { a: 1, b: 8, c: 0.4 }, x: [0, 12] },
  arrhenius: { theta: { A: 5e7, Ea: 45 }, x: [280, 400] }, 'arrhenius-t': { theta: { A: 3e9, Ea: 40 }, x: [280, 400] },
  eyring: { theta: { A: 2e4, dH: 50 }, x: [280, 400] }, vft: { theta: { A: 50, B: 900, T0: 180 }, x: [260, 400] },
  'power-t': { theta: { A: 1e-6, n: 3 }, x: [200, 600] },
  henry: { theta: { KH: 1.4 }, x: [0, 8] }, langmuir: { theta: { qm: 10, K: 0.6 }, x: [0, 15] }, freundlich: { theta: { Kf: 3, m: 0.45 }, x: [0.1, 15] },
  sips: { theta: { qm: 10, K: 0.5, n: 1.6 }, x: [0.1, 15] }, toth: { theta: { qm: 10, K: 0.8, t: 0.6 }, x: [0.1, 15] },
  'redlich-peterson': { theta: { K: 6, a: 0.7, g: 0.8 }, x: [0.1, 15] }, temkin: { theta: { B: 2, A: 5 }, x: [0.5, 15] },
  'first-order': { theta: { yinf: 40, k: 0.3 }, x: [0, 15] }, 'second-order': { theta: { yinf: 40, k: 0.4 }, x: [0, 15] },
  avrami: { theta: { yinf: 1, k: 0.2, n: 2.5 }, x: [0.5, 12] }, 'growth-power': { theta: { k: 3, n: 0.5 }, x: [0.5, 30] },
  'growth-log': { theta: { a: 5, b: 0.8 }, x: [0, 30] },
  'decay-exp': { theta: { y0: 100, k: 0.25 }, x: [0, 12] }, 'decay-exp-floor': { theta: { yinf: 20, y0: 100, k: 0.4 }, x: [0, 12] },
  'decay-second': { theta: { y0: 100, k: 0.5 }, x: [0, 12] }, 'decay-stretched': { theta: { y0: 100, tau: 4, beta: 0.6 }, x: [0.2, 30] },
  'decay-power': { theta: { y0: 100, tau: 2, n: 1.4 }, x: [0, 30] }, 'decay-biexp': { theta: { a1: 70, k1: 1.2, a2: 30, k2: 0.08 }, x: [0, 30] },
  'mix-linear': { theta: { P1: 300, P2: 380 }, x: [0, 1] }, fox: { theta: { P1: 300, P2: 380 }, x: [0, 1] },
  'gordon-taylor': { theta: { P1: 300, P2: 380, k: 0.5 }, x: [0, 1] }, kwei: { theta: { P1: 300, P2: 380, k: 0.5, q: -30 }, x: [0, 1] },
  'mix-quadratic': { theta: { P1: 300, P2: 380, b: -40 }, x: [0, 1] },
  ryshkewitch: { theta: { s0: 400, b: 7 }, x: [0.02, 0.4] }, balshin: { theta: { s0: 400, n: 4 }, x: [0.02, 0.4] },
  hasselman: { theta: { s0: 400, a: 2 }, x: [0.02, 0.4] }, schiller: { theta: { n: 80, p0: 0.6 }, x: [0.03, 0.4] },
  abrams: { theta: { A: 96, B: 7 }, x: [0.3, 0.8] }, bolomey: { theta: { K: 25, a: 0.5 }, x: [0.3, 0.8] }, feret: { theta: { K: 280, q: 3.15 }, x: [0.3, 0.8] },
  'hall-petch': { theta: { s0: 70, k: 300 }, x: [1, 100] }, 'grain-inverse': { theta: { s0: 70, k: 300 }, x: [1, 100] },
  'grain-power': { theta: { s0: 70, k: 300, n: 0.7 }, x: [1, 100] },
  newtonian: { theta: { eta: 0.8 }, x: [0, 100] }, ostwald: { theta: { K: 4, n: 0.6 }, x: [1, 100] }, bingham: { theta: { tau0: 12, eta: 0.5 }, x: [0, 100] },
  'herschel-bulkley': { theta: { tau0: 12, K: 2, n: 0.7 }, x: [1, 100] }, casson: { theta: { tau0: 9, eta: 0.3 }, x: [0, 100] },
}

test('the examples load, and the real ones reproduce their published fits', () => {
  for (const ex of EXAMPLES) {
    const a = analyse({ rows: ex.rows, xName: ex.xName, models: ex.models, settings: ex.settings })
    for (const e of a.entries) assert.equal(e.error, null, `${ex.id} / ${e.name}: ${e.error}`)
    assert.ok(a.planning.picks.length >= 1, `${ex.id}: no measurement proposed (${a.planning.reason})`)
  }
  // NIST Misra1a: certified b1 = 238.94212918, b2 = 5.5015643181e-4; residual standard deviation 0.10187876330
  const misra = EXAMPLES.find((e) => e.id === 'misra')
  const a = analyse({ rows: misra.rows, xName: misra.xName, models: misra.models, settings: misra.settings })
  const first = a.entries.find((e) => e.id === 'misra-a')
  const [b1, b2] = ['b1', 'b2'].map((p) => first.fit.theta[first.base.params.indexOf(p)])
  rel(b1, 238.94212918, 1e-8); rel(b2, 5.5015643181e-4, 1e-8); rel(first.row.residualSd, 0.10187876330, 1e-8)
  // NIST DanWood: certified exponent 3.8604055871 with standard deviation 0.051726610913
  const dan = EXAMPLES.find((e) => e.id === 'danwood')
  const d = analyse({ rows: dan.rows, xName: dan.xName, models: dan.models, settings: dan.settings })
  const free = d.entries.find((e) => e.id === 'dan-free')
  const i = free.base.params.indexOf('n')
  rel(free.fit.theta[i], 3.8604055871, 1e-8); rel(free.se[i], 0.051726610913, 1e-6)
})

test('devil’s advocate: with only the wrong law listed, the search brings in the law the data came from', () => {
  const rand = rng(3)
  const truth = compile('qm * K * c / (1 + K * c)', ['c'])
  const rows = candidateGrid(0.5, 12, null, 12).map((x) => ({ x, y: truth.value([x], [10, 0.6]) + 0.08 * rand.normal() }))
  const project = { rows, xName: 'c', models: [{ id: 'f', name: 'Freundlich', lawId: 'freundlich' }], settings: { range: { lo: 0.5, hi: 30 } } }
  const found = findRivals(project, analyse(project))
  assert.ok(found.rivals.length >= 1)
  // Langmuir, or a law with the same curve under another name (the saturating hyperbola, second-order growth)
  const hyperbolas = new Set(['langmuir', 'hyperbola', 'second-order'])
  assert.ok(found.rivals.some((r) => hyperbolas.has(r.lawId)), found.rivals.map((r) => r.lawId).join())
  assert.ok(found.rivals[0].ratioVsBest > 20, 'the rival should be far ahead of the wrong law')
  // no two kept rivals are the same curve
  const ids = found.rivals.map((r) => r.lawId)
  assert.ok(ids.filter((id) => hyperbolas.has(id)).length <= 1, ids.join())
})

test('a law written for a fraction is used only on inputs between 0 and 1', () => {
  const fox = lawById('fox'), balshin = lawById('balshin')
  assert.ok(forFraction(fox) && forFraction(balshin) && !forFraction(lawById('line')))
  assert.equal(lawProblem(fox, [0, 0.4, 1]), null)
  assert.match(lawProblem(fox, [0, 2, 10]), /between 0 and 1/)
  assert.match(lawProblem(balshin, [5, 20, 35]), /between 0 and 1.*percentages/) // a pore fraction typed as a percentage
  // listed by the person on time data: the page refuses it with that sentence instead of fitting "pure component" values to it
  const rows = [[0, 100.9], [2, 93.1], [4, 89.6], [6, 82.4], [8, 79.9], [10, 73.2]].map(([x, y]) => ({ x, y }))
  const settings = { logScale: false, noise: { mode: 'estimate' }, range: { lo: 0, hi: 60, step: null }, count: 1, replicates: 1 }
  const project = { rows, xName: 'time', settings, models: [{ id: 'a', name: 'Exponential', lawId: 'decay-exp' }, { id: 'b', name: 'Fox', lawId: 'fox' }] }
  const a = analyse(project)
  assert.match(a.entries.find((e) => e.id === 'b').error, /between 0 and 1/)
  assert.equal(a.entries.find((e) => e.id === 'a').error, null)
  // and the search for rivals does not bring one in for such data
  const found = findRivals({ ...project, models: [project.models[0]] }, analyse({ ...project, models: [project.models[0]] }))
  assert.ok(found.rivals.length > 0)
  for (const r of found.rivals) assert.ok(!forFraction(lawById(r.lawId)), `${r.lawId} offered for time data`)
  assert.ok(found.rivals.some((r) => r.lawId === 'decay-second'), 'the hyperbolic decay is a rival of the exponential on these rows')
})

test('the search for rivals still reaches the laws that suit the data when no range is typed', () => {
  // grain sizes from 5 to 50, all above zero: the assumed range must not reach zero, or Hall-Petch (no value at d = 0) is never tried
  const r = rng(11)
  const rows = [5, 8, 12, 18, 25, 35, 50].map((d) => ({ x: d, y: 150 + 600 / Math.sqrt(d) + 2 * r.normal() }))
  const lo = 2.5, hi = 61.25 // what the page assumes for these inputs (autoRange, tested in project.test.mjs)
  const project = { rows, xName: 'd', models: [{ id: 'a', name: 'Inverse grain size', lawId: 'grain-inverse' }],
    settings: { logScale: false, noise: { mode: 'estimate' }, range: { lo, hi, step: null }, count: 1, replicates: 1 } }
  const found = findRivals(project, analyse(project))
  assert.ok(found.rivals.some((q) => q.lawId === 'hall-petch'), `rivals: ${found.rivals.map((q) => q.lawId).join(', ')}`)
  // compositions from 0.1 to 0.9: the assumed range reaches a little past 1, and the blend laws must still be tried
  const mix = [0.1, 0.25, 0.4, 0.55, 0.7, 0.9].map((w) => ({ x: w, y: 1 / ((1 - w) / 380 + w / 290) + 0.8 * r.normal() }))
  const blend = { rows: mix, xName: 'w', models: [{ id: 'a', name: 'Straight line', lawId: 'line' }],
    settings: { logScale: false, noise: { mode: 'estimate' }, range: { lo: 0, hi: 1.1, step: null }, count: 1, replicates: 1 } }
  const rivals = findRivals(blend, analyse(blend)).rivals
  assert.ok(rivals.some((q) => forFraction(lawById(q.lawId))), `rivals: ${rivals.map((q) => q.lawId).join(', ')}`)
})

test('simulate() draws repeatable measurements from an example’s hidden law', () => {
  const ex = EXAMPLES.find((e) => e.simulated)
  const a = simulate(ex, 300, 42), b = simulate(ex, 300, 42), c = simulate(ex, 300, 43)
  assert.equal(a, b)
  assert.notEqual(a, c)
  assert.ok(Number.isFinite(a) && a > 0)
  // The hidden law holds above its T0 = 180 K. At or below it the formula still returns a number, but not a conductivity:
  // nothing is simulated there.
  for (const T of [180, 150, 0.5]) assert.ok(Number.isNaN(simulate(ex, T, 42)), `T = ${T}`)
})

test('the measured input may be written as x or by its column name', () => {
  assert.equal(inputSymbol('A * exp(-B / T)', 'T'), 'T')
  assert.equal(inputSymbol('a * x + b', 'pressure'), 'x')
  assert.throws(() => inputSymbol('a + b', 'T'), /does not contain the measured input/)
})

test('fitting on the log scale recovers a law whose scatter is proportional to its value', () => {
  const truth = compile('A * exp(-B / (T - T0))', ['T'])
  const models = [{ id: 'arr', name: 'Arrhenius', lawId: 'arrhenius' }, { id: 'vft', name: 'VFT', lawId: 'vft' }]
  const settings = { logScale: true, range: { lo: 250, hi: 420 }, count: 1 }
  const draw = (lo, hi, n, seed) => { const rand = rng(seed); return candidateGrid(lo, hi, null, n).map((x) => ({ x, y: truth.value([x], [200, 900, 190]) * Math.exp(0.03 * rand.normal()) })) }
  // ten points over a wide range: enough to decide, so nothing is left to plan and the page offers a check instead
  const wide = analyse({ rows: draw(300, 420, 10, 8), xName: 'T', models, settings })
  assert.equal(wide.judgement.ranked[0].id, 'vft')
  assert.ok(wide.judgement.noise.sd > 0.015 && wide.judgement.noise.sd < 0.06, `relative scatter ${wide.judgement.noise.sd}`)
  assert.equal(wide.planning.reason, 'decided')
  assert.equal(wide.planning.check.x, 250) // the laws part most at the cold end
  assert.ok(wide.planning.check.z > 3)
  // six points at the warm end, where the two are close: the proposal is colder than anything measured, and worth more than
  // any point inside the measured range
  const narrow = analyse({ rows: draw(360, 420, 6, 8), xName: 'T', models, settings })
  assert.ok(narrow.planning.picks.length === 1, narrow.planning.reason)
  assert.ok(narrow.planning.picks[0].x < 360, `proposed ${narrow.planning.picks[0].x}`)
  const inside = Math.max(...narrow.planning.curve.filter((c) => c.x >= 360).map((c) => c.nats))
  assert.ok(narrow.planning.picks[0].nats > inside)
  const p = narrow.planning.picks[0].predictions
  assert.ok(p.every((q) => q.low > 0 && q.low < q.value && q.value < q.high))
})

test('a slope that is unbounded at zero does not spoil a derivative that is zero there', () => {
  const m = compile('(sqrt(tau0) + sqrt(eta * g))^2', ['g'])
  const grad = [0, 0]
  const v = m.valueGrad([0], [9, 0.3], grad)
  assert.equal(v, 9)
  assert.equal(grad[m.params.indexOf('eta')], 0)
  assert.ok(Math.abs(grad[m.params.indexOf('tau0')] - 1) < 1e-12)
  const pw = compile('K * g^n', ['g'])
  assert.equal(pw.valueGrad([0], [4, 0.6], grad), 0)
  assert.deepEqual(grad.slice(0, 2), [0, 0])
})

// ---------- found by the review of the first version (each test is the reviewer's case) ----------

const lawModel = (id) => ({ id, name: lawById(id).name, lawId: id })

test('an equation that passes through every point leads the comparison instead of being left out of it', () => {
  const rows = [1, 2, 3, 4, 5, 6].map((x) => ({ x, y: 2 * x + 1 }))
  const a = analyse({ rows, xName: 'x', models: [lawModel('line'), lawModel('proportional'), lawModel('exponential')], settings: { range: { lo: 0, hi: 10 } } })
  const line = a.entries.find((e) => e.id === 'line')
  assert.ok(line.row.judged && line.row.exact, 'the straight line is judged and marked exact')
  assert.equal(a.judgement.ranked[0].id, 'line')
  assert.ok(line.share > 0.999, `share of the exact line: ${line.share}`)
  assert.match(a.judgement.verdict.sentence, /^Very strong evidence for Straight line/)
  assert.match(a.judgement.verdict.caveats.join(' '), /passes through every measurement/)
  // the same from a curved law
  const rowsP = [1, 2, 3, 4, 5, 6, 7, 8].map((x) => ({ x, y: 2 * x ** 1.5 }))
  const p = analyse({ rows: rowsP, xName: 'x', models: [lawModel('power'), lawModel('quadratic'), lawModel('exponential')], settings: {} })
  assert.equal(p.judgement.ranked[0].id, 'power')
  // two equations that both pass through every point: the one with fewer fitted numbers is ahead, by its count and not by round-off
  const rowsL = [0.5, 1, 2, 4, 8, 16, 32].map((x) => ({ x, y: (3 * 0.4 * x) / (1 + 0.4 * x) }))
  const l = analyse({ rows: rowsL, xName: 'x', models: [lawModel('sips'), lawModel('langmuir'), lawModel('freundlich')], settings: {} })
  const [lang, sips] = ['langmuir', 'sips'].map((id) => l.entries.find((e) => e.id === id))
  assert.ok(lang.row.exact && sips.row.exact)
  assert.equal(l.judgement.ranked[0].id, 'langmuir')
  rel(lang.share / sips.share, Math.sqrt(rowsL.length), 1e-9, 'ratio set by one extra fitted number: sqrt(n)')
  // and the search for rivals offers the exact law
  const f = findRivals({ models: [lawModel('proportional')], settings: {} }, analyse({ rows, xName: 'x', models: [lawModel('proportional')], settings: {} }))
  assert.equal(f.rivals[0].lawId, 'line')
  // a curve with as many fitted numbers as points is still not judged
  const sat = analyse({ rows: rows.slice(0, 3), xName: 'x', models: [lawModel('line'), lawModel('quadratic')], settings: {} })
  assert.equal(sat.entries.find((e) => e.id === 'quadratic').row.judged, false)
  assert.match(sat.judgement.verdict.sentence, /^Only one of the 2 explanations in the comparison could be judged/)
  assert.ok(EXACT_REL <= 1e-6)
})

test('a typed range that reaches zero does not keep a law out of the search, and the planner leaves out the points where a law has no value', () => {
  const rand = rng(11)
  const d = [1, 2, 4, 8, 15, 30, 60, 100]
  const rows = d.map((x) => ({ x, y: 70 + 300 / Math.sqrt(x) + 3 * rand.normal() }))
  const project = { rows, xName: 'd', models: [lawModel('line')], settings: { range: { lo: 0, hi: 125 } } }
  const f = findRivals(project, analyse(project))
  assert.equal(f.rivals[0].lawId, 'hall-petch', `first rival: ${f.rivals.map((r) => r.lawId)}`)
  // two laws with no value at zero, still open against each other: a point is proposed, and it is not zero
  const both = analyse({ ...project, models: [lawModel('line'), lawModel('hall-petch'), lawModel('grain-power')] })
  assert.ok(both.planning.picks.length === 1 && both.planning.picks[0].x > 0 && Number.isFinite(both.planning.picks[0].frac), JSON.stringify(both.planning.picks))
  assert.equal(both.planning.curve.find((c) => c.x === 0).valid, false)
  for (const c of both.planning.curve) assert.ok(Number.isFinite(c.nats), `information at ${c.x}`)
  // already decided: the hardest test named is a point where both have a value
  const done = analyse({ ...project, models: [lawModel('line'), lawModel('hall-petch'), lawModel('power')] })
  assert.equal(done.planning.reason, 'decided')
  assert.ok(done.planning.check.x > 0 && done.planning.check.predictions.every((p) => Number.isFinite(p.value)))
})

test('a result that a listed explanation predicted is not called unexpected, however low that explanation stood', () => {
  const rand = rng(3)
  const rows = [1, 2, 3, 4, 5, 6, 7, 8].map((x) => ({ x, y: 1 + 0.5 * x + 0.14 * x * x + 0.05 * rand.normal() }))
  const a = analyse({ rows, xName: 'x', models: [lawModel('line'), lawModel('quadratic')], settings: { range: { lo: 0, hi: 16 } } })
  const line = a.entries.find((e) => e.id === 'line')
  assert.ok(line.share < MIN_SHARE, `the line is far behind: ${line.share}`)
  const atLine = line.model.value([16], line.fit.theta)
  const s = surprise(a, 16, atLine)
  assert.ok(s.by.some((b) => b.id === 'line' && Math.abs(b.z) < 1e-9), 'the line is among the explanations the result is held against')
  assert.equal(s.none, false)
  assert.equal(surprise(a, 16, atLine + 40).none, true) // far from both: still flagged
})

test('the 90% range of a prediction allows for a noise level estimated from few points', () => {
  const rand = rng(8)
  const rows = [1, 2, 3, 4, 5].map((x) => ({ x, y: 2 + 0.5 * x + 0.1 * rand.normal() }))
  const models = [lawModel('line'), lawModel('quadratic')]
  const est = analyse({ rows, xName: 'x', models, settings: { range: { lo: 0, hi: 8 } } })
  const pk = est.planning.picks[0]
  const q = tInv(0.95, est.judgement.noise.df)
  assert.ok(q > 2.3, `few degrees of freedom: ${est.judgement.noise.df}`)
  pk.predictions.forEach((p, i) => rel(p.high - p.value, q * Math.sqrt(pk.preds[i].v), 1e-9, 'half-width with t'))
  const given = analyse({ rows, xName: 'x', models, settings: { range: { lo: 0, hi: 8 }, noise: { mode: 'given', sd: 0.1 } } })
  const gk = given.planning.picks[0]
  gk.predictions.forEach((p, i) => rel(p.high - p.value, normInv(0.95) * Math.sqrt(gk.preds[i].v), 1e-9, 'half-width with a given noise level'))
  // and the band drawn around a fitted curve uses the normal factor when the noise level is given
  const e = given.entries[0]
  const band = curveOf(e, [6], false)[0]
  rel(band.hi - band.y, normInv(0.95) * Math.sqrt(given.planning.picks.length ? e.fit.covUnscaled.reduce((s, row, i) => s + row.reduce((t, c, j) => t + c * [1, 6][i] * [1, 6][j], 0), 0) : NaN), 1e-9, 'curve band, known noise')
})

test('a plan of several measurements: the first points do not depend on how many are asked for, and the settled share never falls', () => {
  for (const id of ['danwood', 'conductivity', 'misra']) {
    const ex = EXAMPLES.find((x) => x.id === id)
    const plans = [1, 2, 3, 4].map((count) => analyse({ rows: ex.rows, xName: ex.xName, models: ex.models, settings: { ...ex.settings, count } }).planning.picks)
    for (let c = 1; c < 4; c++) {
      assert.deepEqual(plans[c].slice(0, c).map((p) => p.x), plans[c - 1].map((p) => p.x), `${id}: the first ${c} of ${c + 1} points`)
      for (let k = 1; k <= c; k++) assert.ok(plans[c][k].frac >= plans[c][k - 1].frac, `${id}: settled share after ${k + 1} points`)
    }
    // the figure for two points against a much larger run on other draws
    const a = analyse({ rows: ex.rows, xName: ex.xName, models: ex.models, settings: { ...ex.settings, count: 2 } })
    const big = setInfo(a.planning.active, a.planning.picks.map((p) => p.x), { sigma: a.planning.sigma, covScale: a.planning.covScale, samples: 200000, seed: 99 })
    abs(a.planning.picks[1].nats, Math.min(a.planning.entropy, big.nats), 0.035 * a.planning.entropy, `${id}: two-point information (within 3.5 points of the open question)`)
  }
})

test('repeats that are all identical do not set the noise level to zero', () => {
  const rand = rng(21)
  const once = [1, 2, 3, 4, 5, 6].map((x) => ({ x, y: 2 + 0.5 * x + 0.15 * rand.normal() }))
  const a = analyse({ rows: [...once, ...once], xName: 'x', models: [lawModel('line'), lawModel('quadratic')], settings: { range: { lo: 0, hi: 12 } } })
  assert.equal(a.judgement.noise.source, 'scatter')
  assert.ok(a.judgement.noise.sd > 0 && a.planning.picks.length === 1)
})

test('with a noise level entered too large, a curve that bends the wrong way is still flagged', () => {
  const rand = rng(4)
  const rows = Array.from({ length: 16 }, (_, i) => ({ x: i + 1, y: 2 + 0.5 * (i + 1) + 0.02 * (i + 1) ** 2 + 0.05 * rand.normal() }))
  const a = analyse({ rows, xName: 'x', models: [lawModel('line'), lawModel('proportional')], settings: { noise: { mode: 'given', sd: 0.5 } } })
  const line = a.entries.find((e) => e.id === 'line').row
  assert.ok(line.pChi2 > 0.5, 'the chi-square test alone passes it')
  assert.equal(line.misfitTest, 'runs')
  assert.notEqual(line.adequacy, 'ok')
  assert.match(a.judgement.verdict.caveats.join(' '), /runs test.*doubled because two tests were made/)
})

test('candidate points stay on the step the person entered, also over a range of very many steps', () => {
  const g = candidateGrid(0, 100, 0.01)
  assert.ok(g.length <= 482 && g[0] === 0 && g[g.length - 1] === 100, `${g.length} points from ${g[0]} to ${g[g.length - 1]}`)
  for (const x of g) assert.ok(Math.abs(x / 0.01 - Math.round(x / 0.01)) < 1e-6, `${x} is a multiple of the step`)
  assert.deepEqual(candidateGrid(0, 1, 0.25), [0, 0.25, 0.5, 0.75, 1])
  assert.deepEqual(candidateGrid(0.1, 1, 0.25), [0.25, 0.5, 0.75, 1])
})

test('one equation listed under two names is counted once', () => {
  const rand = rng(6)
  const rows = [1, 2, 3, 4, 5, 6].map((x) => ({ x, y: 2 + 2 * x + 0.3 * rand.normal() }))
  const a = analyse({ rows, xName: 'x', models: [lawModel('line'), { id: 'mine', name: 'Mine', eq: 'c0 + c1 * x' }], settings: { range: { lo: 0, hi: 12 } } })
  assert.equal(a.entries[1].twinOf, a.entries[0].id)
  assert.equal(a.judgement.rows.length, 1)
  assert.equal(a.planning.picks.length, 0)
  assert.match(a.judgement.verdict.sentence, /same curve/)
  // Uptake that follows Langmuir. With Freundlich as the rival the data decide; adding the plain hyperbola (the same equation as
  // Langmuir) must not turn that into "no clear difference" between Langmuir and itself.
  const r2 = rng(3)
  const up = [0.5, 1, 2, 3, 4.5, 6, 8, 10, 12.5, 15].map((c) => ({ x: c, y: 10 * 0.6 * c / (1 + 0.6 * c) + 0.15 * r2.normal() }))
  const models = [lawModel('langmuir'), lawModel('freundlich'), lawModel('hyperbola')]
  const b = analyse({ rows: up, xName: 'c', models, settings: { range: { lo: 0.5, hi: 20 } } })
  const [lang, , hyp] = b.entries
  assert.equal(hyp.twinOf, lang.id)
  assert.ok(lang.share > 0.99, `Langmuir keeps its share: ${lang.share}`)
  assert.equal(hyp.share, lang.share)
  assert.match(b.judgement.verdict.sentence, /evidence for Langmuir over Freundlich/)
  // typed twice with other letters, on the log scale too
  const c = analyse({ rows: up, xName: 'c', models: [{ id: 'p', name: 'P', eq: 'a * c^n' }, { id: 'q', name: 'Q', eq: 'exp(u + v * log(c))' }, lawModel('langmuir')],
    settings: { logScale: true, range: { lo: 0.5, hi: 20 } } })
  assert.equal(c.entries[1].twinOf, 'p')
  assert.equal(c.entries[2].twinOf, undefined)
  // two different laws that happen to fit equally well are not twins
  const prep = prepare(up, {})
  const fl = fitOne(lawModel('langmuir'), prep, 'c'), ff = fitOne(lawModel('freundlich'), prep, 'c')
  assert.equal(sameCurve(fl, ff, prep, up.map((r) => r.x)), false)
})

test('explanations that predict the same values everywhere get no proposed point', () => {
  const rand = rng(6)
  const rows = [1, 2, 3, 4, 5, 6].map((x) => ({ x, y: 2 + 2 * x + 0.3 * rand.normal() }))
  const prep = prepare(rows, {})
  const f = fitOne(lawModel('line'), prep, 'x')
  const sigma = Math.sqrt(f.fit.S / f.fit.dof)
  const active = [{ ...f, share: 0.5 }, { ...f, id: 'copy', share: 0.5 }]
  const p = plan(active, { grid: candidateGrid(0, 12), sigma, covScale: sigma * sigma })
  assert.equal(p.picks.length, 0)
  assert.equal(p.reason, 'same-curve')
})

test('Gordon-Taylor and Kwei: the limit k > 0 is on k, and a pure-component value may be negative', () => {
  const gt = lawById('gordon-taylor'), setup = lawSetup(gt, { x: [0, 0.5, 1], y: [1, 2, 3] })
  assert.deepEqual(compile(gt.eq, ['w']).params, ['P1', 'k', 'P2'])
  assert.deepEqual(setup.lower, [-Infinity, 1e-300, -Infinity])
  // glass transitions in degrees Celsius with component 2 below zero (made from Gordon-Taylor P1 = 100, P2 = -50, k = 0.5, sd 1)
  const rows = [[0, 100.6], [0.1, 90.3], [0.2, 83.2], [0.3, 72.1], [0.4, 63.2], [0.5, 50], [0.6, 35.7], [0.7, 18.2], [0.8, -0.6], [0.9, -22.6], [1, -50.9]].map(([x, y]) => ({ x, y }))
  const a = analyse({ rows, xName: 'w', models: [lawModel('mix-linear'), lawModel('gordon-taylor'), lawModel('mix-quadratic')], settings: { range: { lo: 0, hi: 1 } } })
  const g = a.entries[1]
  const at = Object.fromEntries(g.fit.params.map((n, j) => [n, g.fit.theta[j]]))
  assert.ok(Math.abs(at.k - 0.5) < 0.05 && Math.abs(at.P2 + 50) < 3 && Math.abs(at.P1 - 100) < 3, JSON.stringify(at))
  assert.ok(g.row.residualSd < 1.5, `typical miss ${g.row.residualSd}`)
  assert.ok(!g.fit.atBound.some(Boolean))
})

test('VFT has no value at or below its Vogel temperature, so nothing is planned or drawn there', () => {
  // drawn from VFT with A = 5, B = 300, T0 = 250 and 4% scatter; the fitted T0 comes out near 284, inside the range 260 to 420
  const rows = [[340, 0.1629], [352, 0.2483], [364, 0.3897], [376, 0.4721], [388, 0.5699], [400, 0.6702]].map(([x, y]) => ({ x, y }))
  const a = analyse({ rows, xName: 'T', models: [lawModel('arrhenius'), lawModel('vft')], settings: { logScale: true, range: { lo: 260, hi: 420, step: 5 } } })
  const vft = a.entries[1]
  const T0 = vft.fit.theta[vft.fit.params.indexOf('T0')]
  assert.ok(T0 > 265 && T0 < 340, `fitted T0 = ${T0}`)
  assert.ok(Number.isNaN(vft.model.value([T0 - 1], vft.fit.theta)) && Number.isNaN(vft.model.value([T0], vft.fit.theta)))
  assert.ok(Number.isFinite(vft.model.value([T0 + 1], vft.fit.theta)))
  for (const pk of a.planning.picks) assert.ok(pk.x > T0, `proposed ${pk.x} K, at or below the fitted T0 ${T0}`)
  const below = curveOf(vft, [260, 270, 280], true)
  assert.ok(below.every((c) => c === null))
  const lo = a.planning.leftOut
  assert.equal(lo.by.length, 1)
  assert.deepEqual([lo.by[0].name, lo.by[0].why, lo.by[0].lo], [vft.name, 'no-value', 260])
  assert.ok(lo.by[0].hi <= T0 && lo.by[0].count >= 1)
})

test('where the measurements do not determine an explanation’s curve, the page neither plans there nor calls a result unexpected', () => {
  const r = rng(42)
  const rows = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((t) => ({ x: t, y: 7 + 0.1 * r.normal() }))
  const a = analyse({ rows, xName: 't', models: [lawModel('first-order'), lawModel('constant')], settings: { range: { lo: 0, hi: 12 } } })
  const fo = a.entries[0]
  assert.equal(fo.se[fo.fit.params.indexOf('k')], Infinity)
  assert.ok(Number.isFinite(fo.se[fo.fit.params.indexOf('yinf')]))
  const lo = a.planning.leftOut.by.find((g) => g.id === fo.id)
  assert.equal(lo.why, 'undetermined')
  assert.ok(lo.lo > 0 && lo.hi < 3, `left out from ${lo.lo} to ${lo.hi}`)
  // at t = 0 the law gives 0 whatever the rate: that point is usable, and it is the one that tells the two apart
  assert.equal(a.planning.picks[0].x, 0)
  // a result at t = 1 cannot be "unexpected by every explanation": first order had no expectation there
  const s = surprise(a, 1, 3)
  assert.equal(s.none, false)
  assert.equal(s.by.find((b) => b.id === fo.id).open, true)
  assert.ok(curveOf(fo, [1], false)[0].open)
})

test('the search for rivals offers one equation once, and says what it left untried', () => {
  const ex = EXAMPLES.find((e) => e.id === 'conductivity')
  const project = { rows: ex.rows, xName: ex.xName, models: ex.models, settings: ex.settings }
  const a = analyse(project)
  const found = findRivals(project, a)
  const c = found.counts
  assert.equal(c.library, LAWS.filter((l) => l.params.length <= 4).length)
  assert.equal(c.listed, 2)
  assert.equal(c.library, c.listed + c.tooFew + c.noValue + found.tried)
  const xs = [...a.prep.raw.x, ...candidateGrid(260, 420, null, 61)]
  found.rivals.forEach((p, i) => found.rivals.slice(i + 1).forEach((q) => assert.equal(sameCurve(p, q, a.prep, xs), false, `${p.name} and ${q.name} are one curve`)))
  for (const p of found.rivals) assert.ok(typeof p.family === 'string' && Array.isArray(p.also))
  // a straight line is in the library under four names; with nothing from those families listed it is offered as the plain shape
  const rand = rng(8)
  const rows = [1, 2, 3, 4, 5, 6, 7, 8].map((x) => ({ x, y: 3 + 2 * x + 0.2 * rand.normal() }))
  const p2 = { rows, xName: 'x', models: [lawModel('exponential')], settings: { range: { lo: 1, hi: 12 } } }
  const f2 = findRivals(p2, analyse(p2))
  const line = f2.rivals.find((q) => q.lawId === 'line')
  assert.ok(line, `rivals: ${f2.rivals.map((q) => q.name).join(', ')}`)
  // (Hasselman and the linear rule of mixtures are the same line too, but they are written for a fraction and these x are not)
  assert.deepEqual(line.also, ['Bingham'])
  assert.ok(!f2.rivals.some((q) => ['bingham', 'hasselman', 'mix-linear'].includes(q.lawId)))
  // with a flow law listed, the same curve is offered under its flow name
  const p3 = { ...p2, models: [lawModel('ostwald')] }
  const f3 = findRivals(p3, analyse(p3))
  assert.ok(f3.rivals.some((q) => q.lawId === 'bingham'), f3.rivals.map((q) => q.name).join(', '))
})

test('probabilities at infinity are 0 and 1, not undefined', () => {
  assert.equal(normCdf(Infinity), 1)
  assert.equal(normCdf(-Infinity), 0)
  assert.equal(normCdf(1e200), 1)
  assert.equal(normCdf(-1e200), 0)
  assert.equal(chi2Sf(Infinity, 3), 0)
})

test('a printed ratio is never on the other side of a wording mark than the ratio itself', () => {
  assert.equal(ratioText(19.52), '19.5')
  assert.equal(ratioText(2.96), '2.96')
  assert.equal(ratioText(2.999), '2.99')
  assert.equal(ratioText(149.6), '149.6')
  assert.equal(ratioText(999.7), '999.7')
  assert.equal(ratioText(20.4), '20')
  assert.equal(ratioText(1.46), '1.5')
  assert.equal(ratioText(3), '3.0')
  assert.equal(ratioText(1500), 'more than 1,000')
  const r = (shares) => shares.map((share, i) => ({ id: String(i), name: `M${i}`, share, adequacy: 'ok' }))
  assert.match(verdict(r([0.9513, 0.0487])).sentence, /\(19\.5 to 1\), but not decisively/)
})
