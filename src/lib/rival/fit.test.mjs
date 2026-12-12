// The fitter against NIST's certified results for its Statistical Reference Datasets (fixtures/nist/, 17 of the 27 problems).
import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { readNist } from './fixtures/nist.mjs'
import { compile } from './expr.js'
import { fitModel, linearParts, predict } from './fit.js'
import { rng } from './stats.js'
import { cholesky, cholSolve, symEigen, symInverseScaled } from './linalg.js'

const dir = join(dirname(fileURLToPath(import.meta.url)), 'fixtures', 'nist')
const digits = (a, b) => (a === b ? 16 : -Math.log10(Math.abs(a - b) / Math.abs(b)))
// Solutions that differ from the certified one only by a symmetry of the equation: Eckerle4 is unchanged when b1 and b2 both change
// sign, and Lanczos3's three exponential terms can be listed in any order. For those the residual sum of squares is compared.
const SYMMETRIC = new Set(['Eckerle4', 'Lanczos3'])

for (const file of readdirSync(dir).filter((f) => f.endsWith('.dat')).sort()) {
  const d = readNist(join(dir, file))
  const model = compile(d.equation, d.variables)
  const order = model.params.map((p) => d.params.indexOf(p))
  const data = { X: d.X, y: d.y, sigma: null }
  for (const [label, start] of [['start 1', d.start1], ['start 2', d.start2]]) {
    test(`NIST ${d.name} from ${label}: certified values reproduced`, () => {
      const fit = fitModel(model, data, { starts: [order.map((i) => start[i])] })
      assert.ok(fit.ok, fit.reason)
      // Rat43's file states 9 degrees of freedom for 15 observations and 4 parameters (15 - 4 = 11); its certified standard
      // deviations are reproduced with 11, so the header line is taken as a slip in the file.
      if (d.name !== 'Rat43') assert.equal(fit.dof, d.dof)
      assert.ok(digits(fit.S, d.rss) > 7, `residual sum of squares ${fit.S} vs certified ${d.rss}`)
      if (SYMMETRIC.has(d.name)) return
      const s2 = fit.S / fit.dof
      order.forEach((i, j) => {
        assert.ok(digits(fit.theta[j], d.certified[i]) > 6, `${d.name} ${d.params[i]}: ${fit.theta[j]} vs certified ${d.certified[i]}`)
        const sd = Math.sqrt(s2 * fit.covUnscaled[j][j])
        assert.ok(digits(sd, d.certifiedSd[i]) > 5, `${d.name} sd(${d.params[i]}): ${sd} vs certified ${d.certifiedSd[i]}`)
      })
    })
  }
}

// The sentence about this on the page (FITTER_NOTE in references.js) says all 17 with each seed tested. Eckerle4, a narrow peak,
// was found with only 3 of 10 seeds before the starting points followed the units of the data (DEC-049).
test('with no starting values at all, all 17 problems are still solved, with three different random seeds', () => {
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.dat')).sort()) {
    const d = readNist(join(dir, file))
    for (const seed of [undefined, 1, 2]) {
      const fit = fitModel(compile(d.equation, d.variables), { X: d.X, y: d.y, sigma: null }, { seed })
      assert.ok(fit.ok && digits(fit.S, d.rss) > 7, `${d.name}, seed ${seed}: ${fit.S} vs ${d.rss}`)
      assert.ok(fit.starts.agreed >= 1, `${d.name}: the run the answer came from counts as agreeing`)
    }
  }
})

test('the answer does not depend on the unit the numbers are in', () => {
  // two exponentials: 6 exp(-1.5 t) + 3 exp(-0.15 t), 14 points with a little noise
  const rows = [[0, 9.0292], [0.923, 4.1661], [1.846, 2.5753], [2.769, 2.1163], [3.692, 1.7929], [4.615, 1.4867], [5.538, 1.3015], [6.462, 1.0902],
    [7.385, 1.0765], [8.308, 0.8405], [9.231, 0.7537], [10.154, 0.5961], [11.077, 0.5932], [12, 0.491]]
  const m = compile('a1 * exp(-k1 * t) + a2 * exp(-k2 * t)', ['t'])
  const lower = [-Infinity, 1e-300, -Infinity, 1e-300]
  const fit = (cx, cy) => fitModel(m, { X: rows.map((r) => [r[0] * cx]), y: rows.map((r) => r[1] * cy), sigma: null }, { lower })
  const base = fit(1, 1)
  assert.ok(base.S < 0.03, `two exponentials found: S = ${base.S}`)
  for (const [cx, cy] of [[1, 1000], [60, 1], [1000, 1], [3600, 1], [1e-3, 1e-6]]) {
    const f = fit(cx, cy)
    assert.ok(Math.abs(f.S / (cy * cy) - base.S) < 1e-6 * base.S, `x times ${cx}, y times ${cy}: S = ${f.S / (cy * cy)} against ${base.S}`)
  }
})

test('starting points follow the units: an equation whose best values are far from every size in the data gives one S in any unit', () => {
  const fit = (rows, eq, lower, cx, cy) => fitModel(compile(eq, ['x']), { X: rows.map((r) => [r[0] * cx]), y: rows.map((r) => r[1] * cy), sigma: null }, { lower }).S / (cy * cy)
  // a property of a blend, rising gently: Temkin's B log(A x) and Schiller's n log(p0 / x) are a + b log(x) written another way,
  // with A near 1e6 and p0 near 1e-6 here. The first version of the fitter found them only in some units of y (finding numerics-2).
  const blend = [[0.1, 306.17], [0.2, 309.86], [0.3, 316.82], [0.4, 319.34], [0.5, 326.92], [0.6, 335.82], [0.7, 341.48], [0.8, 352.5], [0.9, 367.7]]
  const line = fit(blend, 'a + b * log(x)', undefined, 1, 1)
  for (const [cx, cy] of [[1, 1e-9], [1, 1e-3], [1, 1e3], [1, 1e9], [60, 1], [1000, 1], [1e-3, 1e3]]) {
    for (const eq of ['B * log(A * x)', 'n * log(p0 / x)']) {
      const S = fit(blend, eq, [-Infinity, 1e-300], cx, cy)
      assert.ok(Math.abs(S - line) < 1e-6 * line, `${eq}, x times ${cx}, y times ${cy}: S = ${S} against ${line} for a + b log(x)`)
    }
  }
  // a rate rising steeply with temperature, against a first-order approach to a plateau: with y in larger units the fitter used
  // to take the rate constant for a parameter that only scales the curve (at a point where exp(-k T) is zero at every row)
  const rate = [[280, 0.03552], [293.33, 0.074439], [306.67, 0.15187], [320, 0.29956], [333.33, 0.5325], [346.67, 0.93142], [360, 1.529],
    [373.33, 2.6002], [386.67, 3.7992], [400, 5.8871]]
  const first = fit(rate, 'yinf * (1 - exp(-k * x))', [-Infinity, 1e-300], 1, 1)
  for (const [cx, cy] of [[1, 1e-6], [1, 1e3], [1, 1e6], [60, 1], [3600, 1]]) {
    const S = fit(rate, 'yinf * (1 - exp(-k * x))', [-Infinity, 1e-300], cx, cy)
    assert.ok(Math.abs(S - first) < 1e-4 * first, `first order, x times ${cx}, y times ${cy}: S = ${S} against ${first}`)
  }
})

test('a parameter whose column is tiny next to another still moves: A * T^n reaches its least-squares minimum', () => {
  const rows = [[280, 0.0351728], [293.33, 0.074357], [306.67, 0.151192], [320, 0.29651], [333.33, 0.558434], [346.67, 0.949284], [360, 1.57122],
    [373.33, 2.50481], [386.67, 4.04253], [400, 5.76678]]
  const data = { X: rows.map((r) => [r[0]]), y: rows.map((r) => r[1]), sigma: null }
  const a = fitModel(compile('A * T^n', ['T']), data)
  const b = fitModel(compile('A * (T / 340)^n', ['T']), data)
  // 0.0644315071679 with exponent 12.41941 is the minimum scipy.optimize.least_squares finds for this law on these rows. The first
  // version of the fitter stopped at 0.35 (the review's finding numerics-1).
  assert.ok(Math.abs(a.S - 0.0644315071679) < 1e-10, `A * T^n: S = ${a.S}`)
  assert.ok(Math.abs(a.S - b.S) < 1e-8, `one law, one S, however it is written: ${a.S} and ${b.S}`)
  assert.ok(Math.abs(a.theta[1] - 12.41941477) < 1e-5, `exponent ${a.theta[1]}`)
})

test('with one parameter held at its bound, the others still reach the best fit', () => {
  const r4 = rng(4)
  const rows = Array.from({ length: 10 }, (_, i) => [i + 1, 2 + 3 * (i + 1) + 0.5 * r4.normal()])
  const data = { X: rows.map((r) => [r[0]]), y: rows.map((r) => r[1]), sigma: null }
  // On straight-line data the best two-exponential curve has one rate at zero: a1 + a2 exp(-k2 t). That three-parameter law is
  // contained in the four-parameter one, which therefore cannot fit worse.
  const inner = fitModel(compile('a1 + a2 * exp(-k2 * t)', ['t']), data, { lower: [-Infinity, -Infinity, 1e-300] })
  const outer = fitModel(compile('a1 * exp(-k1 * t) + a2 * exp(-k2 * t)', ['t']), data, { lower: [-Infinity, 1e-300, -Infinity, 1e-300] })
  assert.ok(outer.S <= inner.S * 1.01, `two exponentials S = ${outer.S}, the law inside it S = ${inner.S}`)
  // Redlich-Peterson on a constant: its exponent sits on the upper bound 1, and the other two must still be fitted
  const r10 = rng(10)
  const flat = Array.from({ length: 8 }, (_, i) => [i + 1, 5 + 0.2 * r10.normal()])
  const fd = { X: flat.map((r) => [r[0]]), y: flat.map((r) => r[1]), sigma: null }
  const free = fitModel(compile('K * c / (1 + a * c^g)', ['c']), fd, { lower: [1e-300, 1e-300, 1e-6], upper: [Infinity, Infinity, 1] })
  const fixed = fitModel(compile('K * c / (1 + a * c)', ['c']), fd, { lower: [1e-300, 1e-300] })
  assert.ok(free.S <= fixed.S * 1.01, `exponent free up to 1: S = ${free.S}; exponent fixed at 1: S = ${fixed.S}`)
})

test('parameters that only scale or shift the curve are found, and no others', () => {
  const data = { X: [[0], [1], [2], [3], [4]], y: [5, 3, 2, 1.5, 1.2], sigma: null }
  const none = [-Infinity, -Infinity, -Infinity, -Infinity]
  const parts = (eq, start) => {
    const m = compile(eq, ['t'])
    return linearParts(m, data, [start, start.map((v) => v * 1.3 + 0.1)], none.slice(0, m.params.length), none.slice(0, m.params.length).map(() => Infinity))
  }
  assert.deepEqual(parts('a1 * exp(-k1 * t) + a2 * exp(-k2 * t)', [2, 0.5, 1, 0.1]).linear, [0, 2]) // a1 and a2
  assert.deepEqual(parts('a + b * t', [1, 2]).linear, [0, 1])
  assert.deepEqual(parts('a * b * exp(-k * t)', [2, 3, 0.5]).linear, [0]) // a and b each scale the curve, but not together
  assert.deepEqual(parts('exp(-k * t)', [0.5]).linear, [])
})

test('a fitted number the measurements do not determine has no standard error, and no band where the curve depends on it', () => {
  // only a + b is determined: neither has a standard error, but the curve itself is known everywhere
  const X = [[1], [2], [3], [4], [5]], y = [4.1, 5.6, 6.2, 6.7, 6.9]
  const sum = fitModel(compile('(a + b) * t / (1 + t)', ['t']), { X, y, sigma: null })
  assert.deepEqual(sum.unpinned, [true, true])
  assert.ok(Number.isFinite(predict(compile('(a + b) * t / (1 + t)', ['t']), sum, [9], 1).varParam))
  // a plateau reached before the first measurement: any fast rate fits, so the curve before the first point is not known,
  // although at t = 0 it is (the law gives 0 there whatever the rate)
  const r = rng(42)
  const tt = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11]
  const m = compile('yinf * (1 - exp(-k * t))', ['t'])
  const plateau = fitModel(m, { X: tt.map((t) => [t]), y: tt.map(() => 7 + 0.1 * r.normal()), sigma: null }, { lower: [-Infinity, 1e-300] })
  assert.deepEqual(plateau.unpinned, [false, true])
  const s2 = plateau.S / plateau.dof
  assert.equal(predict(m, plateau, [0.05], s2).varParam, Infinity)
  assert.equal(predict(m, plateau, [1], s2).varParam, Infinity)
  assert.ok(Number.isFinite(predict(m, plateau, [0], s2).varParam))
  assert.ok(Number.isFinite(predict(m, plateau, [8], s2).varParam))
})

test('too few points, bounds, and parameters the data do not pin down', () => {
  const m = compile('a + b * x + c * x^2', ['x'])
  assert.equal(fitModel(m, { X: [[1], [2]], y: [1, 2], sigma: null }).reason, 'too-few-points')
  // a and b only ever appear as a + b: one direction is undetermined
  const sum = fitModel(compile('(a + b) * x', ['x']), { X: [[1], [2], [3], [4]], y: [2.1, 3.9, 6.2, 7.8], sigma: null })
  assert.ok(sum.ok)
  assert.equal(sum.identifiable, false)
  // a bound that the best fit would cross is held, and reported
  const bounded = fitModel(compile('a * x', ['x']), { X: [[1], [2], [3]], y: [2, 4, 6], sigma: null }, { lower: [-Infinity], upper: [1.5] })
  assert.equal(bounded.theta[0], 1.5)
  assert.deepEqual(bounded.atBound, [true])
})

test('predict: the variance of a straight line at x is the textbook formula', () => {
  const X = [[0], [1], [2], [3], [4]], y = [0.1, 0.9, 2.2, 2.8, 4.1]
  const m = compile('a + b * x', ['x'])
  const fit = fitModel(m, { X, y, sigma: null })
  const s2 = fit.S / fit.dof
  const xbar = 2, sxx = 10, x0 = 7
  const want = s2 * (1 / 5 + (x0 - xbar) ** 2 / sxx)
  const got = predict(m, fit, [x0], s2).varParam
  assert.ok(Math.abs(got - want) < 1e-10 * want, `${got} vs ${want}`)
})

test('linear algebra helpers', () => {
  const A = [[4, 1, 0.5], [1, 3, 0.2], [0.5, 0.2, 2]]
  const L = cholesky(A)
  const x = cholSolve(L, [1, 2, 3])
  A.forEach((row, i) => assert.ok(Math.abs(row.reduce((s, v, j) => s + v * x[j], 0) - [1, 2, 3][i]) < 1e-12))
  assert.equal(cholesky([[1, 2], [2, 1]]), null)
  const { values, vectors } = symEigen(A)
  values.forEach((lam, k) => A.forEach((row, i) => assert.ok(Math.abs(row.reduce((s, v, j) => s + v * vectors[k][j], 0) - lam * vectors[k][i]) < 1e-10)))
  const inv = symInverseScaled(A).inverse
  A.forEach((row, i) => row.forEach((_, j) => {
    const prod = A[i].reduce((s, v, k) => s + v * inv[k][j], 0)
    assert.ok(Math.abs(prod - (i === j ? 1 : 0)) < 1e-10)
  }))
})
