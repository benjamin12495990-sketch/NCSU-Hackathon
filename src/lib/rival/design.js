// Where to measure next so that the result tells the listed explanations apart.
//
// At a candidate point x each explanation m predicts a value with an uncertainty: mean mu_m(x), variance v_m(x) = (uncertainty of
// its fitted curve there) + (measurement noise). With current shares w_m, the outcome y is a mixture of those predictions. The
// expected information a measurement gives about WHICH explanation is right is the mutual information between the explanation and
// the outcome (Lindley 1956; used for choosing between mechanistic models by Box and Hill 1967):
//
//     I(x) = sum_m w_m  E_{y ~ N(mu_m, v_m)} [ ln N(y; mu_m, v_m) - ln sum_j w_j N(y; mu_j, v_j) ]
//
// It is zero where all explanations predict the same thing and at most the entropy of the shares (all uncertainty removed).
// The curve uncertainty uses the usual linear approximation g' C g (g = gradient with respect to the parameters).

import { predict } from './fit.js'
import { cholesky, forwardSolve, zeros } from './linalg.js'
import { normCdf, normInv, rng } from './stats.js'
import { DECIDED_SHARE } from './evidence.js'

const LOG_2PI = Math.log(2 * Math.PI)
const logNorm = (y, mu, v) => -0.5 * (LOG_2PI + Math.log(v) + (y - mu) * (y - mu) / v)

export const entropy = (w) => -w.reduce((a, p) => a + (p > 0 ? p * Math.log(p) : 0), 0)

// Evenly spaced candidate points between lo and hi, snapped to `step` when one is given.
export function candidateGrid(lo, hi, step = null, count = 241) {
  if (!(hi > lo)) return [lo]
  const out = []
  if (step > 0 && (hi - lo) / step <= 2000) {
    const first = Math.ceil(lo / step - 1e-9)
    for (let k = first; k * step <= hi + 1e-9 * step; k++) out.push(Number((k * step).toPrecision(12)))
    return out.length ? out : [lo]
  }
  for (let i = 0; i < count; i++) out.push(lo + ((hi - lo) * i) / (count - 1))
  return out
}

// What each explanation predicts at x. sigma is the noise of ONE measurement; with `replicates` the mean of that many is recorded.
// covScale turns the fit's unscaled covariance into a covariance (1 when the noise was given, sigma^2 when it was estimated).
export function predictAll(active, x, sigma, covScale, replicates = 1) {
  const out = []
  for (const e of active) {
    const pr = predict(e.model, e.fit, x, covScale)
    if (Number.isNaN(pr.mu)) return null // one explanation has no value here: not a usable point
    out.push({ mu: pr.mu, varParam: pr.varParam, v: pr.varParam + (sigma * sigma) / replicates, grad: pr.grad })
  }
  return out
}

// Expected information (in nats) from one measurement with the given predictions and shares, and the chance that the result
// leaves one explanation with at least the "decided" share. The information is integrated numerically over the outcome; the
// chance of deciding is the probability of the outcomes for which one share reaches the mark, with the edges of those stretches
// located by bisection (an indicator integrated on a coarse grid would be off by up to a grid step).
export function infoGain(preds, shares) {
  const M = preds.length
  const lw = shares.map((w) => (w > 0 ? Math.log(w) : -Infinity))
  const lp = new Array(M)
  // log of the mixture density at y; `top` receives the largest share after seeing y
  let top = 0
  const logMix = (y) => {
    let mx = -Infinity
    for (let j = 0; j < M; j++) { lp[j] = lw[j] + logNorm(y, preds[j].mu, preds[j].v); if (lp[j] > mx) mx = lp[j] }
    let sum = 0
    for (let j = 0; j < M; j++) sum += Math.exp(lp[j] - mx)
    top = 1 / sum
    return mx + Math.log(sum)
  }
  let info = 0, decide = 0
  const N = 160
  for (let m = 0; m < M; m++) {
    if (!(shares[m] > 0)) continue
    const mu = preds[m].mu, sd = Math.sqrt(preds[m].v)
    const decidedAt = (z) => { logMix(mu + sd * z); return top >= DECIDED_SHARE }
    const edge = (za, zb, atA) => { // the z between za and zb where "decided" flips
      for (let k = 0; k < 40; k++) { const zm = 0.5 * (za + zb); if (decidedAt(zm) === atA) za = zm; else zb = zm }
      return 0.5 * (za + zb)
    }
    let acc = 0, dec = 0, from = null, prev = false, prevZ = -8
    for (let i = 0; i <= N; i++) {
      const z = -8 + (16 * i) / N
      const lmix = logMix(mu + sd * z)
      const now = top >= DECIDED_SHARE
      acc += (i === 0 || i === N ? 0.5 : 1) * Math.exp(-0.5 * z * z) * (logNorm(mu + sd * z, mu, preds[m].v) - lmix)
      if (i === 0) { if (now) from = -Infinity } else if (now !== prev) {
        const zb = edge(prevZ, z, prev)
        if (now) from = zb
        else { dec += normCdf(zb) - (from === -Infinity ? 0 : normCdf(from)); from = null }
      }
      prev = now; prevZ = z
    }
    if (from !== null) dec += 1 - (from === -Infinity ? 0 : normCdf(from))
    info += shares[m] * acc * (16 / N) / Math.sqrt(2 * Math.PI)
    decide += shares[m] * dec
  }
  return { nats: Math.max(0, info), pDecide: Math.min(1, Math.max(0, decide)) }
}

// Information along the whole grid: one entry per candidate point (null where an explanation has no value).
export function scan(active, shares, grid, sigma, covScale, replicates = 1) {
  const H = entropy(shares)
  return grid.map((x) => {
    const preds = predictAll(active, [x], sigma, covScale, replicates)
    if (!preds) return { x, valid: false, nats: 0, frac: 0, pDecide: 0 }
    const g = infoGain(preds, shares)
    return { x, valid: true, nats: g.nats, frac: H > 0 ? Math.min(1, g.nats / H) : 0, pDecide: g.pDecide, preds }
  })
}

// Joint information of a SET of measurements, by simulation with fixed random draws (so two sets are compared on the same draws).
// Under explanation m the results are jointly normal: mean mu_m(X), covariance G C G' + noise, where the shared parameter
// uncertainty correlates the points. Returns { nats, pDecide } or null if the set is not usable.
function jointInfo(active, shares, X, sigma, covScale, replicates, Z) {
  const k = X.length, M = active.length
  const mus = [], Ls = [], logDet = []
  for (let m = 0; m < M; m++) {
    const fit = active[m].fit
    const mu = new Array(k), G = []
    for (let a = 0; a < k; a++) {
      const pr = predict(active[m].model, fit, [X[a]], 1)
      if (Number.isNaN(pr.mu)) return null
      mu[a] = pr.mu
      G.push(pr.grad)
    }
    const C = zeros(k)
    for (let a = 0; a < k; a++) {
      for (let b = 0; b <= a; b++) {
        let s = 0
        for (let i = 0; i < fit.p; i++) for (let j = 0; j < fit.p; j++) s += G[a][i] * fit.covUnscaled[i][j] * G[b][j]
        C[a][b] = C[b][a] = s * covScale
      }
      C[a][a] += (sigma * sigma) / replicates
    }
    const L = cholesky(C)
    if (!L) return null
    mus.push(mu); Ls.push(L)
    logDet.push(L.reduce((s, row, i) => s + Math.log(row[i]), 0))
  }
  const lw = shares.map((w) => (w > 0 ? Math.log(w) : -Infinity))
  let info = 0, decide = 0
  const y = new Array(k), d = new Array(k)
  for (let m = 0; m < M; m++) {
    if (!(shares[m] > 0)) continue
    let acc = 0, dec = 0
    for (let s = 0; s < Z.length; s++) {
      for (let a = 0; a < k; a++) {
        let v = mus[m][a]
        for (let b = 0; b <= a; b++) v += Ls[m][a][b] * Z[s][b]
        y[a] = v
      }
      let mx = -Infinity, own = 0
      const lp = new Array(M)
      for (let j = 0; j < M; j++) {
        for (let a = 0; a < k; a++) d[a] = y[a] - mus[j][a]
        const u = forwardSolve(Ls[j], d)
        let q = 0
        for (let a = 0; a < k; a++) q += u[a] * u[a]
        const ld = -0.5 * q - logDet[j] - 0.5 * k * LOG_2PI
        if (j === m) own = ld
        lp[j] = lw[j] + ld
        if (lp[j] > mx) mx = lp[j]
      }
      let sum = 0
      for (let j = 0; j < M; j++) sum += Math.exp(lp[j] - mx)
      const lmix = mx + Math.log(sum)
      acc += own - lmix
      if (Math.exp(mx - lmix) >= DECIDED_SHARE) dec++
    }
    info += shares[m] * acc / Z.length
    decide += shares[m] * dec / Z.length
  }
  return { nats: Math.max(0, info), pDecide: decide }
}

// Standard-normal draws in antithetic pairs (z and -z), fixed by the seed.
function draws(count, k, seed) {
  const r = rng(seed)
  const Z = []
  for (let s = 0; s < count / 2; s++) {
    const z = Array.from({ length: k }, () => normInv(Math.min(1 - 1e-12, Math.max(1e-12, r()))))
    Z.push(z, z.map((v) => -v))
  }
  return Z
}

// Choose `count` measurements greedily: the first is the single most informative point; each further one is the point that adds
// most to the information of the set already chosen (the same point may be chosen again, which means: repeat it).
// active: [{ id, name, model, fit, share }]. Returns { curve (single-measurement information along the grid), picks, entropy }.
export function plan(active, { grid, sigma, covScale, replicates = 1, count = 1, seed = 7, samples = 512 }) {
  const shares = active.map((e) => e.share)
  const H = entropy(shares)
  const curve = scan(active, shares, grid, sigma, covScale, replicates)
  const usable = curve.filter((c) => c.valid)
  if (!usable.length || !(H > 0)) return { curve, picks: [], entropy: H }
  const first = usable.reduce((a, b) => (b.nats > a.nats ? b : a))
  const picks = [{ x: first.x, nats: first.nats, frac: first.frac, pDecide: first.pDecide, addedFrac: first.frac }]
  if (count > 1) {
    // A coarser grid for the joint search, always including the points already chosen.
    const stride = Math.max(1, Math.ceil(usable.length / 81))
    const coarse = usable.filter((_, i) => i % stride === 0).map((c) => c.x)
    const Z = draws(samples, count, seed)
    for (let t = 1; t < count; t++) {
      const chosen = picks.map((p) => p.x)
      let best = null
      for (const x of new Set([...coarse, ...chosen])) {
        const j = jointInfo(active, shares, [...chosen, x], sigma, covScale, replicates, Z)
        if (j && (!best || j.nats > best.nats)) best = { x, ...j }
      }
      if (!best) break
      const frac = Math.min(1, best.nats / H)
      picks.push({ x: best.x, nats: best.nats, frac, pDecide: best.pDecide, addedFrac: Math.max(0, frac - picks[picks.length - 1].frac) })
    }
  }
  for (const p of picks) p.preds = predictAll(active, [p.x], sigma, covScale, replicates)
  return { curve, picks, entropy: H }
}

// Largest gap between two fitted curves over the grid, in units of the noise: how far apart two explanations ever get where the
// person can measure. Below about 1 they cannot be told apart by one measurement anywhere in the range.
export function maxSeparation(a, b, grid, sigma) {
  let best = { x: null, z: 0 }
  for (const x of grid) {
    const fa = a.model.value([x], a.fit.theta), fb = b.model.value([x], b.fit.theta)
    if (Number.isNaN(fa) || Number.isNaN(fb)) continue
    const z = Math.abs(fa - fb) / sigma
    if (z > best.z) best = { x, z }
  }
  return best
}
