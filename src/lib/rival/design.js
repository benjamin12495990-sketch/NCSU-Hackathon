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

// 8-point Gauss-Legendre nodes and weights on [-1, 1]
const GL_X = [-0.9602898564975363, -0.7966664774136267, -0.525532409916329, -0.1834346424956498, 0.1834346424956498, 0.525532409916329, 0.7966664774136267, 0.9602898564975363]
const GL_W = [0.1012285362903763, 0.2223810344533745, 0.3137066458778873, 0.362683783378362, 0.362683783378362, 0.3137066458778873, 0.2223810344533745, 0.1012285362903763]
const LOG_2PI = Math.log(2 * Math.PI)
const logNorm = (y, mu, v) => -0.5 * (LOG_2PI + Math.log(v) + (y - mu) * (y - mu) / v)

export const entropy = (w) => -w.reduce((a, p) => a + (p > 0 ? p * Math.log(p) : 0), 0)

// Evenly spaced candidate points between lo and hi, snapped to `step` when one is given.
// Significant figures that tell neighbouring grid points apart: the page prints a proposed x with this many, and the grid points
// are rounded to it, so the x a person reads is the x that was planned and is stored with the result.
export function gridDigits(lo, hi, step = null, count = 241) {
  const spacing = step > 0 ? step : (hi - lo) / Math.max(1, count - 1)
  const size = Math.max(Math.abs(lo), Math.abs(hi))
  if (!(spacing > 0) || !(size > 0)) return 4
  return Math.max(4, Math.min(12, Math.ceil(Math.log10(size / spacing)) + 1))
}

export function candidateGrid(lo, hi, step = null, count = null) {
  if (!(hi > lo)) return [lo]
  const out = []
  if (step > 0) {
    // Every point is a multiple of the step. A range that holds more than 2,000 steps is thinned to every k-th multiple (and the
    // last one), so that a proposal is still a value the person said can be set.
    const first = Math.ceil(lo / step - 1e-9), last = Math.floor(hi / step + 1e-9)
    const stride = last - first > 2000 ? Math.ceil((last - first) / 480) : 1
    for (let k = first; k <= last && out.length <= 2002; k += stride) out.push(Number((k * step).toPrecision(12)))
    if (out.length && stride > 1 && (last - first) % stride !== 0) out.push(Number((last * step).toPrecision(12)))
    return out.length ? out : [lo]
  }
  // A count asked for by the caller: that many evenly spaced points, ends included.
  if (count > 1) {
    const digits = gridDigits(lo, hi, null, count)
    for (let i = 0; i < count; i++) out.push(i === 0 ? lo : i === count - 1 ? hi : Number((lo + ((hi - lo) * i) / (count - 1)).toPrecision(digits)))
    return out
  }
  // Neither: the two ends as typed, and between them round values (multiples of 1, 2, 2.5 or 5 times a power of ten, the smallest
  // such spacing that needs no more than 241 points), so that a proposal is a value a person would set: 9.5, not 9.425.
  const st = roundStep((hi - lo) / 240)
  out.push(lo)
  // (at most 241 values lie between the ends; the count also stops a k that no longer grows, for values near 1e16)
  for (let k = Math.floor(lo / st) + 1, n = 0; n < 250 && k * st < hi - 1e-9 * (hi - lo); k++, n++) {
    const v = Number((k * st).toPrecision(12))
    if (v > lo + 1e-9 * (hi - lo)) out.push(v)
  }
  out.push(hi)
  return out
}
// The smallest "round" spacing that is not below raw: 1, 2, 2.5 or 5 times a power of ten.
export function roundStep(raw) {
  const p = 10 ** Math.floor(Math.log10(raw)), m = raw / p
  return (m <= 1 + 1e-12 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p
}

// What each explanation predicts at x. sigma is the noise of ONE measurement; with `replicates` the mean of that many is recorded.
// covScale turns the fit's unscaled covariance into a covariance (1 when the noise was given, sigma^2 when it was estimated).
export function predictAll(active, x, sigma, covScale, replicates = 1) {
  const out = []
  for (const e of active) {
    const pr = predict(e.model, e.fit, x, covScale)
    if (!Number.isFinite(pr.mu) || !Number.isFinite(pr.varParam)) return null // one explanation has no value here: not a usable point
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
    // Where another explanation's prediction is much narrower than this one's (a quarter of its width or less), the even grid
    // would step over it. The integral is then taken piece by piece (8-point Gauss-Legendre on each), with pieces one standard
    // deviation of the narrow prediction wide across it (8 either side) and half a standard deviation of this one elsewhere.
    let cuts = null
    for (let j = 0; j < M; j++) {
      if (j === m || !(shares[j] > 0)) continue
      const w = Math.sqrt(preds[j].v) / sd, c = (preds[j].mu - mu) / sd
      if (!(w < 0.25) || c - 8 * w > 8 || c + 8 * w < -8) continue
      cuts ??= Array.from({ length: 33 }, (_, i) => -8 + 0.5 * i)
      for (let k = -8; k <= 8; k++) { const z = c + k * w; if (z > -8 && z < 8) cuts.push(z) }
    }
    let zs = null, wt = null
    if (cuts) {
      cuts.sort((p, q) => p - q)
      zs = []; wt = []
      for (let i = 1; i < cuts.length; i++) {
        const half = 0.5 * (cuts[i] - cuts[i - 1]), mid = 0.5 * (cuts[i] + cuts[i - 1])
        if (!(half > 1e-13)) continue
        for (let k = 0; k < 8; k++) { zs.push(mid + half * GL_X[k]); wt.push(half * GL_W[k]) }
      }
    }
    const count = zs ? zs.length - 1 : N
    let acc = 0, dec = 0, from = null, prev = false, prevZ = -8
    for (let i = 0; i <= count; i++) {
      const z = zs ? zs[i] : -8 + (16 * i) / N
      const lmix = logMix(mu + sd * z)
      const now = top >= DECIDED_SHARE
      acc += (zs ? wt[i] : i === 0 || i === N ? 0.5 : 1) * Math.exp(-0.5 * z * z) * (logNorm(mu + sd * z, mu, preds[m].v) - lmix)
      if (i === 0) { if (now) from = -Infinity } else if (now !== prev) {
        const zb = edge(prevZ, z, prev)
        if (now) from = zb
        else { dec += normCdf(zb) - (from === -Infinity ? 0 : normCdf(from)); from = null }
      }
      prev = now; prevZ = z
    }
    if (from !== null) dec += 1 - (from === -Infinity ? 0 : normCdf(from))
    info += shares[m] * acc * (zs ? 1 : 16 / N) / Math.sqrt(2 * Math.PI)
    decide += shares[m] * dec
  }
  return { nats: Math.max(0, info), pDecide: Math.min(1, Math.max(0, decide)) }
}

// Why a point cannot be used: the first explanation that has no value there ('no-value'), or whose curve the measurements do not
// determine there ('undetermined').
function blockedBy(active, x, covScale) {
  for (const e of active) {
    const pr = predict(e.model, e.fit, [x], covScale)
    if (!Number.isFinite(pr.mu)) return { id: e.id, name: e.name, why: 'no-value' }
    if (!Number.isFinite(pr.varParam)) return { id: e.id, name: e.name, why: 'undetermined' }
  }
  return null
}

// Information along the whole grid: one entry per candidate point (not valid where an explanation has no value).
export function scan(active, shares, grid, sigma, covScale, replicates = 1) {
  const H = entropy(shares)
  return grid.map((x) => {
    const preds = predictAll(active, [x], sigma, covScale, replicates)
    if (!preds) return { x, valid: false, nats: 0, frac: 0, pDecide: 0, blocked: blockedBy(active, x, covScale) }
    const g = infoGain(preds, shares)
    return { x, valid: true, nats: g.nats, frac: H > 0 ? Math.min(1, g.nats / H) : 0, pDecide: g.pDecide, preds }
  })
}

// Joint information of a SET of measurements, by simulation with fixed random draws (so two sets are compared on the same draws).
// Under explanation m the results are jointly normal: mean mu_m(X), covariance G C G' + noise, where the shared parameter
// uncertainty correlates the points. Returns { nats, pDecide } or null if the set is not usable. `per`, when given, receives what
// each draw contributes to the two figures ({ nats, decide }: arrays as long as Z, summed over the explanations by share).
function jointInfo(active, shares, X, sigma, covScale, replicates, Z, per = null) {
  const k = X.length, M = active.length
  const mus = [], Ls = [], logDet = []
  for (let m = 0; m < M; m++) {
    const fit = active[m].fit
    const mu = new Array(k), G = []
    for (let a = 0; a < k; a++) {
      const pr = predict(active[m].model, fit, [X[a]], 1)
      if (!Number.isFinite(pr.mu) || !pr.grad.every(Number.isFinite)) return null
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
  if (per) { per.nats = new Float64Array(Z.length); per.decide = new Float64Array(Z.length) }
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
      const decided = Math.exp(mx - lmix) >= DECIDED_SHARE
      if (decided) dec++
      if (per) { per.nats[s] += shares[m] * (own - lmix); if (decided) per.decide[s] += shares[m] }
    }
    info += shares[m] * acc / Z.length
    decide += shares[m] * dec / Z.length
  }
  return { nats: Math.max(0, info), pDecide: decide }
}

// A set's figure, corrected with the first point's. The first point's figure is known exactly (by integration); on the same draws
// its estimate is off by some amount, and the estimate for a set that contains that point is off in the same direction. So the
// known error of the one, times how closely the two move together over the draws (b, fitted here), is taken off the other: a
// control variate. Draws come in antithetic pairs, which are averaged first so that the terms are independent.
function corrected(set, base, exact) {
  const n = set.length >> 1
  let ma = 0, mb = 0
  const a = new Float64Array(n), c = new Float64Array(n)
  for (let i = 0; i < n; i++) { a[i] = 0.5 * (set[2 * i] + set[2 * i + 1]); c[i] = 0.5 * (base[2 * i] + base[2 * i + 1]); ma += a[i]; mb += c[i] }
  ma /= n; mb /= n
  let cov = 0, vb = 0
  for (let i = 0; i < n; i++) { cov += (a[i] - ma) * (c[i] - mb); vb += (c[i] - mb) * (c[i] - mb) }
  const b = vb > 0 ? Math.max(0, Math.min(1.5, cov / vb)) : 0
  return ma + b * (exact - mb)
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

// The joint information of a given set of points X, as plan() estimates it (for tests and checks). Returns { nats, pDecide } or null.
export function setInfo(active, X, { sigma, covScale, replicates = 1, seed = 7, samples = JOINT_SAMPLES }) {
  return jointInfo(active, active.map((e) => e.share), X, sigma, covScale, replicates, draws(samples, Math.max(X.length, MAX_PLAN), seed))
}

export const MAX_PLAN = 4 // the page plans up to this many measurements at once
export const JOINT_SAMPLES = 2048
// Below this fraction of the open question the best point settles nothing worth a measurement: the listed explanations predict the
// same values everywhere in the range, and no point is proposed.
export const SAME_CURVE_FRAC = 1e-3

// Choose `count` measurements greedily: the first is the single most informative point; each further one is the point that adds
// most to the information of the set already chosen (the same point may be chosen again, which means: repeat it).
// active: [{ id, name, model, fit, share }]. Returns { curve (single-measurement information along the grid), picks, entropy }
// and, when no point is proposed although the explanations are still open, reason: 'same-curve' (they predict the same values
// everywhere) or 'no-usable-point' (at every candidate point one of them has no value, or a curve the data do not determine).
export function plan(active, { grid, sigma, covScale, replicates = 1, count = 1, seed = 7, samples = JOINT_SAMPLES }) {
  const shares = active.map((e) => e.share)
  const H = entropy(shares)
  const curve = scan(active, shares, grid, sigma, covScale, replicates)
  const usable = curve.filter((c) => c.valid)
  if (!usable.length) return { curve, picks: [], entropy: H, reason: 'no-usable-point' }
  if (!(H > 0)) return { curve, picks: [], entropy: H }
  const first = usable.reduce((a, b) => (b.nats > a.nats ? b : a))
  if (first.frac < SAME_CURVE_FRAC) return { curve, picks: [], entropy: H, reason: 'same-curve' }
  const picks = [{ x: first.x, nats: first.nats, frac: first.frac, pDecide: first.pDecide, addedFrac: first.frac }]
  if (count > 1) {
    // A coarser grid for the joint search, always including the points already chosen.
    const stride = Math.max(1, Math.ceil(usable.length / 81))
    const coarse = usable.filter((_, i) => i % stride === 0).map((c) => c.x)
    // The draws have MAX_PLAN columns whatever `count` is, so the first k points of a plan are the same for every count asked for.
    const Z = draws(samples, Math.max(count, MAX_PLAN), seed)
    // Candidates are compared on the same draws. The figure shown for the chosen set is then corrected with the first point's,
    // which is known exactly (see corrected()); that does not change which point is chosen.
    const perBase = {}
    const base = jointInfo(active, shares, [first.x], sigma, covScale, replicates, Z, perBase)
    for (let t = 1; t < count; t++) {
      const chosen = picks.map((p) => p.x)
      let best = null
      for (const x of new Set([...coarse, ...chosen])) {
        const j = jointInfo(active, shares, [...chosen, x], sigma, covScale, replicates, Z)
        if (j && (!best || j.nats > best.nats)) best = { x, ...j }
      }
      if (!best) break
      const perSet = {}
      jointInfo(active, shares, [...chosen, best.x], sigma, covScale, replicates, Z, perSet)
      const before = picks[picks.length - 1]
      const est = base ? corrected(perSet.nats, perBase.nats, first.nats) : best.nats
      const nats = Math.min(H, Math.max(before.nats, est)) // a further measurement cannot take information away
      const frac = Math.min(1, nats / H)
      const pDecide = Math.min(1, Math.max(0, base ? corrected(perSet.decide, perBase.decide, first.pDecide) : best.pDecide))
      picks.push({ x: best.x, nats, frac, pDecide, addedFrac: Math.max(0, frac - before.frac) })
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
    if (!Number.isFinite(fa) || !Number.isFinite(fb)) continue
    const z = Math.abs(fa - fb) / sigma
    if (z > best.z) best = { x, z }
  }
  return best
}
