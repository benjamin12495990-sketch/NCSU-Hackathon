// Probability functions the rival-models tool needs, written out so the page has no dependencies: the normal, chi-square, F and
// Student t distributions, and an exact runs test. The incomplete gamma and beta functions follow the usual series and
// continued-fraction pair (as in Numerical Recipes, section 6.2 to 6.4). rival.test.mjs checks them against values from SciPy.

const LANCZOS = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059,
  12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7]

export function lgamma(x) {
  if (x < 0.5) return Math.log(Math.PI / Math.abs(Math.sin(Math.PI * x))) - lgamma(1 - x) // reflection
  const z = x - 1
  let a = LANCZOS[0]
  const t = z + 7.5
  for (let i = 1; i < 9; i++) a += LANCZOS[i] / (z + i)
  return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(a)
}

// Regularised lower incomplete gamma function P(a, x) = gamma(a, x) / Gamma(a).
export function gammaP(a, x) {
  if (x === Infinity) return 1
  if (!(x > 0)) return 0
  if (!Number.isFinite(x)) return 1
  if (x < a + 1) { // series
    let ap = a, sum = 1 / a, del = sum
    for (let n = 0; n < 1000; n++) {
      ap += 1
      del *= x / ap
      sum += del
      if (Math.abs(del) < Math.abs(sum) * 1e-16) break
    }
    return Math.min(1, sum * Math.exp(-x + a * Math.log(x) - lgamma(a)))
  }
  return 1 - gammaQcf(a, x)
}
// Upper tail Q(a, x) by a continued fraction (modified Lentz), for x >= a + 1.
function gammaQcf(a, x) {
  const tiny = 1e-300
  let b = x + 1 - a, c = 1 / tiny, d = 1 / b, h = d
  for (let i = 1; i < 1000; i++) {
    const an = -i * (i - a)
    b += 2
    d = an * d + b
    if (Math.abs(d) < tiny) d = tiny
    c = b + an / c
    if (Math.abs(c) < tiny) c = tiny
    d = 1 / d
    const del = d * c
    h *= del
    if (Math.abs(del - 1) < 1e-16) break
  }
  return Math.exp(-x + a * Math.log(x) - lgamma(a)) * h
}
export const gammaQ = (a, x) => (!(x > 0) ? 1 : x === Infinity ? 0 : x < a + 1 ? 1 - gammaP(a, x) : gammaQcf(a, x))

// Regularised incomplete beta function I_x(a, b).
export function betaI(a, b, x) {
  if (!(x > 0)) return 0
  if (x >= 1) return 1
  const front = Math.exp(lgamma(a + b) - lgamma(a) - lgamma(b) + a * Math.log(x) + b * Math.log(1 - x))
  return x < (a + 1) / (a + b + 2) ? front * betaCf(a, b, x) / a : 1 - front * betaCf(b, a, 1 - x) / b
}
function betaCf(a, b, x) {
  const tiny = 1e-300
  const qab = a + b, qap = a + 1, qam = a - 1
  let c = 1, d = 1 - qab * x / qap
  if (Math.abs(d) < tiny) d = tiny
  d = 1 / d
  let h = d
  for (let m = 1; m < 1000; m++) {
    const m2 = 2 * m
    let aa = m * (b - m) * x / ((qam + m2) * (a + m2))
    d = 1 + aa * d; if (Math.abs(d) < tiny) d = tiny
    c = 1 + aa / c; if (Math.abs(c) < tiny) c = tiny
    d = 1 / d
    h *= d * c
    aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2))
    d = 1 + aa * d; if (Math.abs(d) < tiny) d = tiny
    c = 1 + aa / c; if (Math.abs(c) < tiny) c = tiny
    d = 1 / d
    const del = d * c
    h *= del
    if (Math.abs(del - 1) < 1e-16) break
  }
  return h
}

export const normPdf = (z) => Math.exp(-0.5 * z * z) / Math.sqrt(2 * Math.PI)
// Normal CDF with a relative-accuracy tail (through the incomplete gamma function, so small tail probabilities are not rounded to 0).
export function normCdf(z) {
  if (Number.isNaN(z)) return NaN
  if (!Number.isFinite(z * z)) return z > 0 ? 1 : 0 // infinite, or so large that its square overflows
  const tail = 0.5 * gammaQ(0.5, 0.5 * z * z) // P(Z > |z|)
  return z >= 0 ? 1 - tail : tail
}
// Inverse normal CDF: Acklam's rational approximation, then one Halley step. Error below 1e-13 for 1e-300 < p <= 0.5. Above 0.5
// the answer is only as good as 1 - p can be formed (a relative error near 1e-9 at p = 1 - 1e-12): for a far upper tail, pass the
// small tail probability and change the sign, -normInv(tail).
export function normInv(p) {
  if (!(p > 0 && p < 1)) return p === 0 ? -Infinity : p === 1 ? Infinity : NaN
  const a = [-3.969683028665376e+01, 2.209460984245205e+02, -2.759285104469687e+02, 1.383577518672690e+02, -3.066479806614716e+01, 2.506628277459239e+00]
  const b = [-5.447609879822406e+01, 1.615858368580409e+02, -1.556989798598866e+02, 6.680131188771972e+01, -1.328068155288572e+01]
  const c = [-7.784894002430293e-03, -3.223964580411365e-01, -2.400758277161838e+00, -2.549732539343734e+00, 4.374664141464968e+00, 2.938163982698783e+00]
  const d = [7.784695709041462e-03, 3.224671290700398e-01, 2.445134137142996e+00, 3.754408661907416e+00]
  let x
  if (p < 0.02425) {
    const q = Math.sqrt(-2 * Math.log(p))
    x = (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
  } else if (p > 1 - 0.02425) {
    const q = Math.sqrt(-2 * Math.log(1 - p))
    x = -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
  } else {
    const q = p - 0.5, r = q * q
    x = (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1)
  }
  const e = normCdf(x) - p
  const u = e * Math.sqrt(2 * Math.PI) * Math.exp(0.5 * x * x)
  return x - u / (1 + 0.5 * x * u)
}

export const chi2Cdf = (x, df) => gammaP(df / 2, x / 2)
export const chi2Sf = (x, df) => gammaQ(df / 2, x / 2) // survival function: P(chi-square > x)
export const fSf = (f, d1, d2) => (f <= 0 ? 1 : betaI(d2 / 2, d1 / 2, d2 / (d2 + d1 * f))) // P(F > f)
export function tCdf(t, df) {
  const tail = 0.5 * betaI(df / 2, 0.5, df / (df + t * t))
  return t >= 0 ? 1 - tail : tail
}
// Student t quantile by bisection on the CDF (called a handful of times per fit, so simple is fine).
export function tInv(p, df) {
  if (!(p > 0 && p < 1)) return p === 0 ? -Infinity : p === 1 ? Infinity : NaN
  if (!Number.isFinite(df) || df > 1e7) return normInv(p)
  if (p < 0.5) return -tInv(1 - p, df)
  let lo = 0, hi = 1
  while (tCdf(hi, df) < p) { hi *= 2; if (hi > 1e12) return Infinity }
  for (let i = 0; i < 200; i++) {
    const mid = 0.5 * (lo + hi)
    if (tCdf(mid, df) < p) lo = mid; else hi = mid
    if (hi - lo < 1e-13 * Math.max(1, hi)) break
  }
  return 0.5 * (lo + hi)
}

const lchoose = (n, k) => (k < 0 || k > n ? -Infinity : lgamma(n + 1) - lgamma(k + 1) - lgamma(n - k + 1))

// Wald-Wolfowitz runs test, exact. signs: an array of +1 / -1 (zeros are dropped) in the order of the x-axis. Returns the number of
// runs and the probability of seeing that few runs or fewer when the signs are in random order. Few runs means the residuals keep
// the same sign over long stretches: the curve misses in a pattern.
export function runsTest(signs) {
  const s = signs.filter((v) => v !== 0)
  const n1 = s.filter((v) => v > 0).length, n2 = s.length - n1
  if (n1 === 0 || n2 === 0) return { runs: s.length ? 1 : 0, n1, n2, pFew: s.length >= 6 ? Math.pow(0.5, s.length - 1) : null }
  let runs = 1
  for (let i = 1; i < s.length; i++) if (s[i] !== s[i - 1]) runs++
  const total = lchoose(n1 + n2, n1)
  let p = 0
  for (let r = 2; r <= runs; r++) {
    let lp
    if (r % 2 === 0) {
      const k = r / 2
      lp = Math.log(2) + lchoose(n1 - 1, k - 1) + lchoose(n2 - 1, k - 1)
      p += Math.exp(lp - total)
    } else {
      const k = (r - 1) / 2
      p += Math.exp(lchoose(n1 - 1, k) + lchoose(n2 - 1, k - 1) - total) + Math.exp(lchoose(n1 - 1, k - 1) + lchoose(n2 - 1, k) - total)
    }
  }
  return { runs, n1, n2, pFew: Math.min(1, p) }
}

// A small seeded random generator (mulberry32) and a standard-normal draw, so every run of the page and of the tests is repeatable.
export function rng(seed) {
  let a = seed >>> 0
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  next.normal = () => normInv(Math.min(1 - 1e-16, Math.max(1e-300, next())))
  return next
}
