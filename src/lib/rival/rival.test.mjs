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
import { judge, verdict } from './evidence.js'
import { candidateGrid, entropy, infoGain, plan } from './design.js'
import { analyse, findRivals, inputSymbol } from './engine.js'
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
    rel(row.S, m.chi2, 1e-9); rel(row.logLik, m.logLik, 1e-9); rel(row.bic, m.bic, 1e-9); rel(row.pMisfit, m.pMisfit, 1e-8)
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

test('joint information of several measurements agrees with a large Monte Carlo run in NumPy', () => {
  for (const c of ref.infoJoint) {
    // Two straight-line explanations with given parameter covariances: build "fits" by hand.
    const model = compile('a + b * x', ['x'])
    const active = c.theta.map((theta, i) => ({ id: String(i), name: String(i), model, share: c.ws[i],
      fit: { ok: true, p: 2, theta, covUnscaled: c.cov[i] } }))
    // plan() chooses its own points, so call the joint estimate through a one-candidate grid for each further point.
    const sigma = Math.sqrt(c.sigma2)
    let got
    if (c.xs.length === 2 && c.xs[0] === c.xs[1]) got = plan(active, { grid: [c.xs[0]], sigma, covScale: 1, count: 2, samples: 20000 }).picks[1].nats
    else {
      // force the set by planning over a grid that holds only the wanted points, in an order the greedy search must follow
      const p = plan(active, { grid: c.xs, sigma, covScale: 1, count: c.xs.length, samples: 20000 })
      const chosen = p.picks.map((q) => q.x).sort((a, b) => a - b).join()
      if (chosen !== c.xs.slice().sort((a, b) => a - b).join()) continue // the greedy search repeated a point instead: not this case
      got = p.picks[p.picks.length - 1].nats
    }
    abs(got, c.nats, 0.006, `joint info at ${c.xs}`)
  }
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
  const bad = verdict([{ id: 'a', name: 'A', share: 0.99, adequacy: 'poor', pMisfit: 0.002, misfitTest: 'runs' }, { id: 'b', name: 'B', share: 0.01, adequacy: 'ok' }])
  assert.match(bad.caveats[0], /Perhaps none of the listed explanations is right/)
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
    assert.deepEqual(m.params.slice().sort(), law.params.map((p) => p.name).sort(), law.id)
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
  const a = simulate(ex, 0.5, 42), b = simulate(ex, 0.5, 42), c = simulate(ex, 0.5, 43)
  assert.equal(a, b)
  assert.notEqual(a, c)
  assert.ok(Number.isFinite(a))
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
