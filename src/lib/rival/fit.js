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
  let r = new Array(n), J = zeros(n, p)
  let r2 = new Array(n), J2 = zeros(n, p) // the trial point; swapped in when the step is accepted
  const grad = new Array(p)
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
    // A parameter that sits on a bound while downhill points outside it is held there for this step and left out of the
    // equations (an active set). Kept in, it would be given a step that is then cut off, and the other parameters would be
    // solved for a move that never happens.
    const free = []
    for (let a = 0; a < p; a++) if (!((theta[a] <= lower[a] && g[a] > 0) || (theta[a] >= upper[a] && g[a] < 0))) free.push(a)
    // Scaled gradient: the cosine between the residual vector and each column of J. Zero at a least-squares solution.
    let gmax = 0
    for (const a of free) if (A[a][a] > 0 && S > 0) gmax = Math.max(gmax, Math.abs(g[a]) / Math.sqrt(A[a][a] * S))
    if (gmax < 1e-11 || S < 1e-300) { converged = true; break }
    // Two steps in a row that changed almost nothing: stop. It counts as converged only if the gradient is small as well; a
    // run that merely stalled (a badly scaled problem) must not be reported as a solution.
    if (small >= 2) { converged = gmax < 1e-6; break }
    let accepted = false
    for (let tries = 0; tries < 60; tries++) {
      // Each parameter is damped in proportion to its own diagonal term. (Damping a parameter by the largest diagonal term of
      // all of them freezes one whose term is many orders of magnitude smaller, such as the factor in A * T^n.)
      const M = free.map((a) => free.map((b) => A[a][b]))
      for (let i = 0; i < free.length; i++) M[i][i] += lambda * (A[free[i]][free[i]] > 0 ? A[free[i]][free[i]] : 1e-14 * maxDiag)
      const L = cholesky(M)
      if (!L) { lambda *= nu; nu *= 2; if (lambda > 1e30) break; continue }
      const delta = cholSolve(L, free.map((a) => -g[a]))
      const next = theta.slice()
      free.forEach((a, i) => { next[a] = clamp(theta[a] + delta[i], lower[a], upper[a]) })
      const step = next.map((v, j) => v - theta[j])
      // The trial point is evaluated with its derivatives: a point where the value exists but a derivative does not is no
      // place to continue from, and is refused like a point with no value.
      const Snew = evaluate(model, data, next, r2, J2, grad)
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
        S = Snew
        ;[r, r2] = [r2, r]
        ;[J, J2] = [J2, J]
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

// How each parameter changes when the measurements are given in other units: with every value of input v multiplied by cx and
// every measured value by cy, the same curve has theta_j multiplied by cx^a * cy^b, where { x: [a for each input], y: b } is
// returned for parameter j. A rate has a = -1, a time a = 1, an exponent a = b = 0, an amplitude b = 1. Differentiating
// f(cx x; theta') = f(x; theta) at cx = 1 gives x df/dx + sum_j a_j theta_j df/dtheta_j = 0 at every row (and likewise for cy),
// a linear least-squares problem for the powers, solved at several points. null for a parameter whose power of cy is not found:
// the points do not agree on it, the equations do not hold (an equation with a fixed offset in y), or they do not determine it.
function unitPowers(model, data, points) {
  const p = model.params.length, n = data.y.length, nv = data.X[0]?.length ?? 0
  const per = []
  for (const theta of points) {
    const at = rowsAt(model, data, theta)
    if (!at) continue
    const C = at.G.map((row) => row.map((g, j) => g * theta[j]))
    const A = zeros(p)
    for (const row of C) for (let a = 0; a < p; a++) for (let b = 0; b < p; b++) A[a][b] += row[a] * row[b]
    const inv = symInverseScaled(A)
    const resid = (t, s) => t.map((v, i) => v - C[i].reduce((acc, c, b) => acc + c * s[b], 0))
    const solve = (t) => {
      if (!t.every(Number.isFinite)) return null
      const s = new Array(p).fill(0)
      for (let pass = 0; pass < 3; pass++) { // the normal equations, then two rounds of refinement
        const r = resid(t, s)
        for (let a = 0; a < p; a++) for (let b = 0; b < p; b++) for (let i = 0; i < n; i++) s[a] += inv.inverse[a][b] * C[i][b] * r[i]
      }
      const r = resid(t, s)
      if (!(r.reduce((acc, v) => acc + v * v, 0) <= 1e-8 * t.reduce((acc, v) => acc + v * v, 0))) return null
      return s.map((v, j) => (inv.loose.some((u) => Math.abs(u[j]) > 1e-6) ? null : v))
    }
    const h = 1e-5
    const x = Array.from({ length: nv }, (_, v) => solve(data.X.map((row) => {
      if (row[v] === 0) return 0
      const up = row.slice(), dn = row.slice()
      up[v] *= 1 + h; dn[v] *= 1 - h
      return -(model.value(up, theta) - model.value(dn, theta)) / (2 * h)
    })))
    per.push({ y: solve(at.f.map((f) => (model.logScale ? 1 : f))), x })
  }
  // The value that more than half of the points agree on, and at least two (at a point where the curve hardly depends on a
  // parameter its power comes out inexact), rounded to a thousandth: the powers are small rational numbers.
  const agree = (get) => {
    const v = per.map(get).filter((q) => q !== null && q !== undefined)
    for (const q of v) {
      const near = v.filter((r) => Math.abs(r - q) < 1e-3).length
      if (near >= 2 && 2 * near > v.length) return Math.round(q * 1000) / 1000
    }
    return null
  }
  return model.params.map((_, j) => {
    const y = agree((q) => q.y?.[j])
    const x = Array.from({ length: nv }, (_, v) => agree((q) => q.x[v]?.[j]))
    // An unknown power of cx (an equation written for a fraction; the B in A / B^r, which becomes B^(1/cx)) is taken as zero:
    // the parameter is then drawn around a size that does not depend on the unit of x.
    return y === null ? null : { x: x.map((q) => q ?? 0), y }
  })
}

// Values and derivatives of the equation at every row, or null where one of them is not finite.
function rowsAt(model, data, theta) {
  const n = data.y.length, p = theta.length
  const f = new Array(n), G = zeros(n, p), g = new Array(p)
  for (let i = 0; i < n; i++) {
    const v = model.valueGrad(data.X[i], theta, g)
    if (!Number.isFinite(v)) return null
    f[i] = v
    for (let j = 0; j < p; j++) { if (!Number.isFinite(g[j])) return null; G[i][j] = g[j] }
  }
  return { f, G }
}

// Which parameters only scale or shift the curve. Most equations have some: the A in A * exp(-k * t), both numbers of a + b * x.
//   linear   a set of parameters in which the equation is a straight-line function of all of them together, the others held
//            fixed. Their best values for given other parameters follow from one linear solve.
//   scale    (when no linear set is found: on the log scale, where A * g(x) becomes ln A + ln g(x)) one parameter that only
//            shifts the curve up or down.
// Found by trying: a parameter is linear when changing it leaves its own derivative unchanged at every row. Checked at two
// points; anything that cannot be checked is treated as not linear, which costs speed and nothing else.
export function linearParts(model, data, points, lower, upper) {
  const p = model.params.length
  const bases = points.map((t) => ({ t, at: rowsAt(model, data, t) })).filter((b) => b.at).slice(0, 2)
  if (!bases.length || !p) return { linear: [], scale: null }
  const moved = (t, set, k) => {
    const out = t.slice()
    for (const j of set) {
      const open = lower[j] === -Infinity && upper[j] === Infinity
      out[j] = clamp(t[j] * (k ? 0.61 : 1.7) + (open ? (k ? -0.37 : 0.53) * (Math.abs(t[j]) + 1) : 0), lower[j], upper[j])
      if (out[j] === t[j]) return null
    }
    return out
  }
  const unchanged = (a, b, j) => a.G.every((row, i) => Math.abs(row[j] - b.G[i][j]) <= 1e-9 * Math.max(Math.abs(row[j]), Math.abs(b.G[i][j])) + 1e-300)
  const jointlyLinear = (set) => bases.every(({ t, at }) => [0, 1].every((k) => {
    const t2 = moved(t, set, k)
    const at2 = t2 && rowsAt(model, data, t2)
    return !!at2 && set.every((j) => unchanged(at, at2, j))
  }))
  const linear = []
  for (let j = 0; j < p; j++) if (jointlyLinear([j]) && jointlyLinear([...linear, j])) linear.push(j)
  let scale = null
  if (!linear.length) {
    for (let j = 0; j < p && scale === null; j++) {
      const shifts = bases.every(({ t, at }) => at.G.every((row) => Math.abs(row[j] * t[j] - 1) <= 1e-9) && [0, 1].every((k) => {
        const t2 = moved(t, [j], k)
        const at2 = t2 && rowsAt(model, data, t2)
        return !!at2 && at2.G.every((row) => Math.abs(row[j] * t2[j] - 1) <= 1e-9)
      }))
      if (shifts) scale = j
    }
  }
  return { linear, scale }
}

// Put the parameters that only scale or shift the curve at their best values for the other parameters as they are in theta.
// Returns the improved point (clamped to the bounds), or theta itself when nothing can be solved.
function settleLinear(model, data, theta, parts, lower, upper) {
  const { linear, scale } = parts
  if (!linear.length && scale === null) return theta
  const at = rowsAt(model, data, theta)
  if (!at) return theta
  const n = data.y.length, out = theta.slice()
  const w2 = (i) => (data.sigma ? 1 / (data.sigma[i] * data.sigma[i]) : 1)
  if (linear.length) {
    const q = linear.length, M = zeros(q), b = new Array(q).fill(0)
    for (let i = 0; i < n; i++) {
      let rest = at.f[i]
      for (const j of linear) rest -= theta[j] * at.G[i][j] // the part of the curve that does not come from the linear parameters
      const target = data.y[i] - rest, w = w2(i)
      for (let a = 0; a < q; a++) {
        b[a] += w * at.G[i][linear[a]] * target
        for (let c = 0; c <= a; c++) M[a][c] += w * at.G[i][linear[a]] * at.G[i][linear[c]]
      }
    }
    let top = 0
    for (let a = 0; a < q; a++) { top = Math.max(top, M[a][a]); for (let c = a + 1; c < q; c++) M[a][c] = M[c][a] }
    if (!(top > 0)) return theta
    for (let a = 0; a < q; a++) M[a][a] += 1e-12 * (M[a][a] > 0 ? M[a][a] : top)
    const L = cholesky(M)
    if (!L) return theta
    const c = cholSolve(L, b)
    linear.forEach((j, a) => { out[j] = clamp(c[a], lower[j], upper[j]) })
  } else {
    let sw = 0, sum = 0
    for (let i = 0; i < n; i++) { const w = w2(i); sw += w; sum += w * (data.y[i] - at.f[i]) }
    out[scale] = clamp(theta[scale] * Math.exp(sum / sw), lower[scale], upper[scale])
  }
  return out.every(Number.isFinite) ? out : theta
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

  const pool = scales(data)
  const given = (opts.starts ?? []).filter((s) => Array.isArray(s) && s.length === p && s.every(Number.isFinite))
  // Typical sizes of each input and of the measured values (the values themselves, also when the fit is to their logarithm).
  const sizes = (col) => {
    const a = col.map(Math.abs).filter((v) => v > 0).sort((u, v) => u - v)
    return [a[Math.floor(a.length / 2)], Math.max(...col) - Math.min(...col)].filter((v) => Number.isFinite(v) && v > 0)
  }
  const xSizes = (data.X[0] ?? []).map((_, v) => sizes(data.X.map((row) => row[v])))
  const ySizes = sizes(model.logScale ? data.y.map(Math.exp) : data.y)
  // Random points. A parameter whose units are known (unitPowers) is drawn around a size made from the data in those units, so
  // that the same measurements in other units give the same points, in those units; any other parameter around one of the sizes
  // in `pool`. The first draw, made before the units are known, serves to find points where the equation has a value. Each
  // point is kept as drawn and, in `cands`, with the parameters that only scale or shift the curve solved exactly.
  const nRandom = opts.random ?? 600
  const draw = (powers) => {
    const rand = rng(opts.seed ?? 20261212)
    const out = []
    for (let k = 0; k < nRandom; k++) {
      const t = new Array(p)
      for (let j = 0; j < p; j++) {
        // Around a suggested start half of the time (within a factor of 30), otherwise a size taken from the data.
        const around = given.length && rand() < 0.5 ? Math.abs(given[Math.floor(rand() * given.length)][j]) : 0
        let size = around, decades = 1.5
        if (!(size > 0)) {
          const u = powers?.[j]
          if (u) {
            size = 1
            u.x.forEach((e, v) => { const s = xSizes[v][Math.floor(rand() * xSizes[v].length)]; if (e) size *= Math.pow(s, e) })
            const s = ySizes[Math.floor(rand() * ySizes.length)]
            if (u.y) size *= Math.pow(s, u.y)
            decades = 3
          } else size = pool[Math.floor(rand() * pool.length)]
        }
        const mag = size * Math.pow(10, (rand() * 2 - 1) * decades)
        const canNeg = lower[j] < 0, canPos = upper[j] > 0
        t[j] = clamp((canNeg && (!canPos || rand() < 0.35) ? -1 : 1) * mag, lower[j], upper[j])
      }
      out.push(t)
    }
    return out
  }
  let drawn = draw(null)
  const valid = (t) => !Number.isNaN(evaluate(model, data, t))
  // Points to find those parameters and the units from: where the equation has a value, and preferably where it depends on every
  // parameter (at a point where exp(-k t) is zero at every measurement, k would pass for a parameter that only scales the curve).
  const usable = [...given.map((s) => s.map((v, j) => clamp(v, lower[j], upper[j]))), ...drawn].filter(valid)
  const telling = (t) => { const at = rowsAt(model, data, t); return !!at && model.params.every((_, j) => at.G.some((row) => row[j] !== 0)) }
  const probes = []
  for (const t of usable) if (probes.length < 6 && telling(t)) probes.push(t)
  for (const t of usable) if (probes.length < 6 && !probes.includes(t)) probes.push(t)
  const parts = opts.project === false ? { linear: [], scale: null } : linearParts(model, data, probes.slice(0, 2), lower, upper)
  if (xSizes.every((s) => s.length) && ySizes.length) {
    const powers = unitPowers(model, data, probes)
    if (powers?.some(Boolean)) drawn = draw(powers)
  }
  const cands = []
  const consider = (theta, settle) => {
    const t0 = theta.map((v, j) => clamp(v, lower[j], upper[j]))
    const t = settle ? settleLinear(model, data, t0, parts, lower, upper) : t0
    let S = evaluate(model, data, t)
    if (Number.isNaN(S) && t !== t0) { S = evaluate(model, data, t0); if (!Number.isNaN(S)) cands.push({ theta: t0, S }); return }
    if (!Number.isNaN(S)) cands.push({ theta: t, S })
  }
  for (const s of given) consider(s, false)
  const nGiven = cands.length
  for (const t of drawn) consider(t, true)
  if (!cands.length) return { ...base, reason: 'no-valid-start' }
  // Polish the suggested starts and the best random ones. Among the random ones a point is skipped when it lies close to one
  // already taken (every parameter that is not solved exactly within a factor of two): twelve starts in one valley say less
  // than twelve spread over the valleys that screen well.
  const free = model.params.map((_, j) => j).filter((j) => !parts.linear.includes(j) && j !== parts.scale)
  const near = (a, b) => free.every((j) => (a[j] === b[j]) || (a[j] * b[j] > 0 && Math.abs(Math.log(a[j] / b[j])) < Math.LN2))
  const spread = []
  for (const c of cands.slice(nGiven).sort((a, b) => a.S - b.S)) {
    if (spread.length >= (opts.polish ?? 12)) break
    if (free.length && spread.some((q) => near(q.theta, c.theta))) continue
    spread.push(c)
    if (!free.length) break // every parameter was solved exactly: there is one answer
  }
  const picked = [...cands.slice(0, nGiven), ...spread]
  const runs = picked.map((c) => lm(model, data, c.theta, lower, upper, 120)).filter((q) => !Number.isNaN(q.S))
  if (!runs.length) return { ...base, reason: 'no-valid-start' }
  runs.sort((a, b) => a.S - b.S)
  let best = runs[0]
  const final = lm(model, data, best.theta, lower, upper, 400)
  if (!Number.isNaN(final.S) && final.S <= best.S) best = { ...final, iterations: best.iterations + final.iterations }
  // How many of the runs ended at the answer: counted against the best run as it was before its extra polish, so that the run
  // the answer came from always counts.
  const tol = 1e-6 * Math.max(runs[0].S, 1e-300) + 1e-300
  const agreed = runs.filter((q) => q.S - runs[0].S <= tol).length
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
  const inv = p ? symInverseScaled(A) : { inverse: [], dropped: 0, condition: 1, weakest: [], loose: [], scale: [] }
  // A parameter with weight in a direction the data do not determine has no standard error to report.
  const unpinned = theta.map((_, j) => inv.loose.some((u) => Math.abs(u[j]) > 1e-4))
  // A fitted number that has run off to where the curve no longer depends on it at the measurements (a rate so fast that the
  // plateau is reached before the first point): its derivative is zero there, so the linear band cannot see that the curve
  // elsewhere depends on it. The valley holds the two ends of the stretch of that number over which the fit is as good (within
  // the 90% likelihood mark); predict() compares the curve at those ends with the fitted one.
  const valley = []
  const allow = data.sigma ? S + 2.706 : S * (1 + 2.706 / Math.max(1, n - p)) + 1e-300
  for (const u of inv.loose) {
    const j = u.findIndex((w) => Math.abs(w) > 0.999)
    if (j < 0 || theta[j] === 0) continue
    for (const dir of [-1, 1]) {
      const at = (m) => {
        const t = theta.slice()
        t[j] = clamp(theta[j] * Math.pow(10, dir * m), lower[j], upper[j])
        const St = Number.isFinite(t[j]) ? evaluate(model, data, t) : NaN
        return { t, ok: !Number.isNaN(St) && St <= allow }
      }
      let lo = 0, hi = 60
      const far = at(hi)
      if (far.ok) { valley.push(far.t); continue }
      for (let k = 0; k < 40; k++) { const mid = 0.5 * (lo + hi); if (at(mid).ok) lo = mid; else hi = mid }
      if (lo > 0) valley.push(at(lo).t)
    }
  }
  const fitted = data.X.map((row) => model.value(row, theta))
  const atBound = theta.map((v, j) => v <= lower[j] || v >= upper[j])
  return {
    ...base, ok: true, theta, S, fitted,
    residuals: data.y.map((v, i) => v - fitted[i]), // on the scale of the fit (ln y when the model is logOf)
    weighted: r,
    covUnscaled: inv.inverse, // (J'WJ)^-1: multiply by the noise variance when the weights are not absolute
    condition: inv.condition, dropped: inv.dropped, weakest: inv.weakest, loose: inv.loose, looseScale: inv.scale, unpinned, valley,
    atBound, converged: run.converged, iterations: run.iterations, starts,
    // Not pinned down: a direction in parameter space the data say nothing about, or a parameter stuck at its bound.
    identifiable: inv.dropped === 0 && inv.condition < 1e12,
  }
}

// Value of the fitted curve at x and the part of its variance that comes from parameter uncertainty: g' C g with C = covScale * covUnscaled.
// Where the curve depends on a combination of parameters that the data do not determine (fit.loose), that variance is infinite:
// the measurements say nothing about the curve there. (At the measurements themselves the curve does not depend on such a
// combination, which is why it is undetermined; the test is the share of the gradient that lies along it.)
export function predict(model, fit, x, covScale = 1) {
  const p = fit.p
  const g = new Array(p)
  const mu = p ? model.valueGrad(x, fit.theta, g) : model.value(x, fit.theta)
  if (Number.isNaN(mu)) return { mu: NaN, varParam: NaN, grad: g }
  if (fit.loose?.length) {
    let norm = 0
    for (let a = 0; a < p; a++) norm += (g[a] / fit.looseScale[a]) ** 2
    for (const u of fit.loose) {
      let along = 0
      for (let a = 0; a < p; a++) along += (g[a] / fit.looseScale[a]) * u[a]
      if (along * along > 1e-6 * norm) return { mu, varParam: Infinity, grad: g }
    }
  }
  let v = 0
  for (let a = 0; a < p; a++) for (let b = 0; b < p; b++) v += g[a] * fit.covUnscaled[a][b] * g[b]
  v = Math.max(0, v) * covScale
  // A number that has run off (fit.valley): if the curve here moves by more than four of its standard errors when that number is
  // taken to the other end of the stretch that fits as well, the measurements do not say what the curve is here.
  if (fit.valley?.length) {
    const limit = 4 * Math.sqrt(v) + 1e-9 * Math.abs(mu)
    for (const t of fit.valley) {
      const alt = model.value(x, t)
      if (!Number.isFinite(alt) || Math.abs(alt - mu) > limit) return { mu, varParam: Infinity, grad: g }
    }
  }
  return { mu, varParam: v, grad: g }
}
