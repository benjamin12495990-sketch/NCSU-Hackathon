// The fitter against NIST's certified results for its Statistical Reference Datasets (fixtures/nist/, 17 of the 27 problems).
import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { readNist } from './fixtures/nist.mjs'
import { compile } from './expr.js'
import { fitModel, predict } from './fit.js'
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

test('with no starting values at all, the two-parameter problems are still solved', () => {
  for (const name of ['Misra1a', 'Misra1b', 'Misra1c', 'Misra1d', 'DanWood', 'BoxBOD']) {
    const d = readNist(join(dir, `${name}.dat`))
    const fit = fitModel(compile(d.equation, d.variables), { X: d.X, y: d.y, sigma: null })
    assert.ok(fit.ok && digits(fit.S, d.rss) > 7, `${name}: ${fit.S} vs ${d.rss}`)
  }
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
