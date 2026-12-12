// Least-squares fitting of one equation to the measurements: Levenberg-Marquardt from many starting points, then the numbers a
// reader needs to judge the fit (parameter uncertainty, and whether the data pin the parameters down at all).
//
// The fitter is checked against NIST's certified results for its Statistical Reference Datasets (fit.test.mjs).

import { cholesky, cholSolve, symInverseScaled, zeros } from './linalg.js'
import { rng } from './stats.js'

// Sum of squared weighted residuals at theta, or NaN where the equation has no value. r and J are filled when given:
// r_i = (y_i - f_i) / sigma_i and J_ij = d r_i / d theta_j.
function evaluate(model, data, theta, r, J, grad) {
  const { X, y, sigma } = data
  let S = 0
  for (let i = 0; i < y.length; i++) {
    const f = J ? model.valueGrad(X[i], theta, grad) : model.value(X[i], theta)
    if (Number.isNaN(f)) return NaN
    const w = sigma ? 1 / sigma[i] : 1
    const ri = (y[i] - f) * w
    if (r) r[i] = ri
    if (J) for (let j = 0; j < theta.length; j++) J[i][j] = -grad[j] * w
    S += ri * ri
  }
  return Number.isFinite(S) ? S : NaN
}

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))

// One Levenberg-Marquardt run. Returns { theta, S, iterations, converged }.
function lm(model, data, theta0, lower, upper, maxIter) {
  const n = data.y.length, p = theta0.length
  let theta = theta0.map((v, j) => clamp(v, lower[j], upper[j]))
  const r = new Array(n), J = zeros(n, p), grad = new Array(p)
  let S = evaluate(model, data, theta, r, J, grad)
  if (Number.isNaN(S)) return { theta, S: NaN, iterations: 0, converged: false }
  let lambda = 1e-3, nu = 2, small = 0
  let it = 0
  let converged = false
  for (; it < maxIter; it++) {
    // Normal equations: A = J'J, g = J'r
    const A = zeros(p), g = new Array(p).fill(0)
    for (let i = 0; i < n; i++) {
      const Ji = J[i], ri = r[i]
      for (let a = 0; a < p; a++) {
        g[a] += Ji[a] * ri
        for (let b = 0; b <= a; b++) A[a][b] += Ji[a] * Ji[b]
      }
    }
    for (let a = 0; a < p; a++) for (let b = a + 1; b < p; b++) A[a][b] = A[b][a]
    let maxDiag = 0
    for (let a = 0; a < p; a++) maxDiag = Math.max(maxDiag, A[a][a])
    if (!(maxDiag > 0)) { converged = S === 0; break }
    // Scaled gradient: the cosine between the residual vector and each column of J. Zero at a least-squares solution.
    let gmax = 0
    for (let a = 0; a < p; a++) if (A[a][a] > 0 && S > 0) gmax = Math.max(gmax, Math.abs(g[a]) / Math.sqrt(A[a][a] * S))
    if (gmax < 1e-11 || S < 1e-300) { converged = true; break }
    let accepted = false
    for (let tries = 0; tries < 60; tries++) {
      const M = A.map((row) => row.slice())
      for (let a = 0; a < p; a++) M[a][a] += lambda * Math.max(A[a][a], 1e-14 * maxDiag)
      const L = cholesky(M)
      if (!L) { lambda *= nu; nu *= 2; continue }
      const delta = cholSolve(L, g.map((v) => -v))
      const next = theta.map((v, j) => clamp(v + delta[j], lower[j], upper[j]))
      const step = next.map((v, j) => v - theta[j])
      const Snew = evaluate(model, data, next)
      // Predicted drop in S from the linear model, for the step actually taken (after clamping to the bounds).
      let pred = 0
      for (let a = 0; a < p; a++) {
        let Ad = 0
        for (let b = 0; b < p; b++) Ad += A[a][b] * step[b]
        pred += -2 * g[a] * step[a] - step[a] * Ad
      }
      const rho = Number.isNaN(Snew) || !(pred > 0) ? -1 : (S - Snew) / pred
      if (rho > 0) {
        let rel = 0
        for (let j = 0; j < p; j++) rel = Math.max(rel, Math.abs(step[j]) / (Math.abs(theta[j]) + 1e-300))
        const drop = (S - Snew) / S
        theta = next
        S = evaluate(model, data, theta, r, J, grad)
        lambda *= Math.max(1 / 3, 1 - Math.pow(2 * rho - 1, 3))
        nu = 2
        accepted = true
        small = rel < 1e-13 || drop < 1e-15 ? small + 1 : 0
        break
      }
      lambda *= nu
      nu *= 2
      if (lambda > 1e30) break
    }
    if (!accepted) { converged = lambda > 1e30 ? gmax < 1e-6 : false; break }
    if (small >= 2) { converged = true; break }
  }
  return { theta, S, iterations: it, converged }
}

// Typical sizes in the data, used to draw starting points for parameters we know nothing about.
function scales(data) {
  const ys = data.y.map(Math.abs).filter((v) => v > 0)
  const out = [1]
  const push = (v) => { if (Number.isFinite(v) && v > 0) out.push(v) }
  const med = (a) => { const s = a.slice().sort((p, q) => p - q); return s.length ? s[Math.floor(s.length / 2)] : NaN }
  const yMed = med(ys), ySpan = Math.max(...data.y) - Math.min(...data.y)
  push(yMed); push(ySpan)
  const nv = data.X[0]?.length ?? 0
  for (let v = 0; v < nv; v++) {
    const col = data.X.map((row) => row[v])
    const xMed = med(col.map(Math.abs).filter((q) => q > 0)), xSpan = Math.max(...col) - Math.min(...col)
    push(xMed); push(xSpan); push(1 / xMed); push(1 / xSpan); push(yMed / xMed); push(ySpan / xSpan)
  }
  return out
}

// Fit `model` (from expr.js compile, or its logOf) to data { X, y, sigma }.
//   opts.starts   starting points suggested by the caller (the library's own estimates, or what the person typed)
//   opts.lower, opts.upper   bounds per parameter (default: none)
//   opts.random   how many random starting points to screen (default 600); opts.seed makes them repeatable
export function fitModel(model, data, opts = {}) {
  const p = model.params.length, n = data.y.length
  const base = { ok: false, params: model.params, n, p, dof: n - p }
  if (n < p || n < 1) return { ...base, reason: 'too-few-points' }
  const lower = opts.lower ?? new Array(p).fill(-Infinity)
  const upper = opts.upper ?? new Array(p).fill(Infinity)
  if (p === 0) {
    const r = new Array(n)
    const S = evaluate(model, data, [], r, null, [])
    if (Number.isNaN(S)) return { ...base, reason: 'no-valid-start' }
    return finish(model, data, { theta: [], S, iterations: 0, converged: true }, lower, upper, { tried: 1, agreed: 1 }, base)
  }

  const rand = rng(opts.seed ?? 20261212)
  const pool = scales(data)
  const cands = []
  const consider = (theta) => {
    const t = theta.map((v, j) => clamp(v, lower[j], upper[j]))
    const S = evaluate(model, data, t)
    if (!Number.isNaN(S)) cands.push({ theta: t, S })
  }
  const given = (opts.starts ?? []).filter((s) => Array.isArray(s) && s.length === p && s.every(Number.isFinite))
  for (const s of given) consider(s)
  const nGiven = cands.length
  const nRandom = opts.random ?? 600
  for (let k = 0; k < nRandom; k++) {
    const t = new Array(p)
    for (let j = 0; j < p; j++) {
      // Around a suggested start half of the time (within a factor of 30), otherwise a size taken from the data.
      const around = given.length && rand() < 0.5 ? Math.abs(given[Math.floor(rand() * given.length)][j]) : 0
      const mag = (around > 0 ? around : pool[Math.floor(rand() * pool.length)]) * Math.pow(10, (rand() * 2 - 1) * 1.5)
      const canNeg = lower[j] < 0, canPos = upper[j] > 0
      t[j] = (canNeg && (!canPos || rand() < 0.35) ? -1 : 1) * mag
    }
    consider(t)
  }
  if (!cands.length) return { ...base, reason: 'no-valid-start' }
  // Polish the suggested starts and the best random ones.
  const picked = [...cands.slice(0, nGiven), ...cands.slice(nGiven).sort((a, b) => a.S - b.S).slice(0, opts.polish ?? 12)]
  const runs = picked.map((c) => lm(model, data, c.theta, lower, upper, 120)).filter((q) => !Number.isNaN(q.S))
  if (!runs.length) return { ...base, reason: 'no-valid-start' }
  runs.sort((a, b) => a.S - b.S)
  let best = runs[0]
  const final = lm(model, data, best.theta, lower, upper, 400)
  if (!Number.isNaN(final.S) && final.S <= best.S) best = { ...final, iterations: best.iterations + final.iterations }
  const tol = 1e-6 * Math.max(best.S, 1e-300) + 1e-300
  const agreed = runs.filter((q) => q.S - best.S <= tol).length
  return finish(model, data, best, lower, upper, { tried: runs.length, agreed }, base)
}

function finish(model, data, run, lower, upper, starts, base) {
  const { n, p } = base
  const theta = run.theta
  const r = new Array(n), J = zeros(n, p), grad = new Array(p)
  const S = evaluate(model, data, theta, r, J, grad)
  if (Number.isNaN(S)) return { ...base, reason: 'no-valid-start' }
  const A = zeros(p)
  for (let i = 0; i < n; i++) for (let a = 0; a < p; a++) for (let b = 0; b < p; b++) A[a][b] += J[i][a] * J[i][b]
  const inv = p ? symInverseScaled(A) : { inverse: [], dropped: 0, condition: 1, weakest: [] }
  const fitted = data.X.map((row) => model.value(row, theta))
  const atBound = theta.map((v, j) => v <= lower[j] || v >= upper[j])
  return {
    ...base, ok: true, theta, S, fitted,
    residuals: data.y.map((v, i) => v - fitted[i]), // on the scale of the fit (ln y when the model is logOf)
    weighted: r,
    covUnscaled: inv.inverse, // (J'WJ)^-1: multiply by the noise variance when the weights are not absolute
    condition: inv.condition, dropped: inv.dropped, weakest: inv.weakest,
    atBound, converged: run.converged, iterations: run.iterations, starts,
    // Not pinned down: a direction in parameter space the data say nothing about, or a parameter stuck at its bound.
    identifiable: inv.dropped === 0 && inv.condition < 1e12,
  }
}

// Value of the fitted curve at x and the part of its variance that comes from parameter uncertainty: g' C g with C = covScale * covUnscaled.
export function predict(model, fit, x, covScale = 1) {
  const p = fit.p
  const g = new Array(p)
  const mu = p ? model.valueGrad(x, fit.theta, g) : model.value(x, fit.theta)
  if (Number.isNaN(mu)) return { mu: NaN, varParam: NaN, grad: g }
  let v = 0
  for (let a = 0; a < p; a++) for (let b = 0; b < p; b++) v += g[a] * fit.covUnscaled[a][b] * g[b]
  return { mu, varParam: Math.max(0, v) * covScale, grad: g }
}
