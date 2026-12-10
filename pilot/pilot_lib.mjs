// Shared, dependency-free functions for the lab pilot (pilot/README.md). The rules here are the pre-registered ones of the
// pilot protocol ("Lab Pilot: Proposal and Protocol"); commit_predictions.mjs records this file's SHA-256 in every commitment,
// and score_pilot.mjs refuses to score with a changed copy unless told to record the change as a deviation.
import { createHash } from 'node:crypto'

export const COVERAGE_NOMINAL = 0.9 // the intervals are 90% intervals
export const COVERAGE_FALSE_FAIL = 0.02 // fail when a calibrated model would show so few hits less than 2% of the time
export const COVERAGE_MIN_SAMPLES = 8 // fewer measured samples with a validated interval: coverage is not assessable (DEC-042)
export const COVERAGE_POWER_AT = 0.6 // the output says how often the test catches intervals that truly hold 60%
export const BOOT_RESAMPLES = 2000
export const BOOT_SEED = 42
export const PRED_COLUMNS = ['sample_code', 'arm', 'prediction', 'low90', 'high90', 'rule_prediction', 'outside_training', 'interval_validated', 'note']
export const MEAS_COLUMNS = ['sample_code', 'measured', 'measured_on', 'method', 'dropped', 'drop_reason']
export const ARMS = { 1: ['planned'], 2: ['ours', 'lab'] }

export const sha256 = (data) => createHash('sha256').update(data).digest('hex')

// RFC 4180 CSV: quoted fields may hold commas, quotes ("") and newlines. Lines starting with '#' are comments.
export function parseCsv(text) {
  const rows = []
  let row = [], field = '', q = false, start = true
  const s = text.replace(/\r\n?/g, '\n')
  for (let i = 0; i < s.length; i++) {
    const c = s[i]
    if (start && !q && c === '#') { // comment line
      while (i < s.length && s[i] !== '\n') i++
      continue
    }
    start = false
    if (q) {
      if (c === '"' && s[i + 1] === '"') { field += '"'; i++ } else if (c === '"') q = false
      else field += c
    } else if (c === '"') q = true
    else if (c === ',') { row.push(field); field = '' } else if (c === '\n') {
      row.push(field); field = ''
      if (row.some((x) => x.trim() !== '')) rows.push(row)
      row = []; start = true
    } else field += c
  }
  if (q) throw new Error('CSV: unterminated quoted field')
  row.push(field)
  if (row.some((x) => x.trim() !== '')) rows.push(row)
  if (!rows.length) return { header: [], records: [] }
  const header = rows[0].map((h) => h.trim())
  const records = rows.slice(1).map((r, i) => {
    if (r.length !== header.length) throw new Error(`CSV: row ${i + 2} has ${r.length} fields, the header has ${header.length}`)
    return Object.fromEntries(header.map((h, j) => [h, r[j].trim()]))
  })
  return { header, records }
}

const num = (v, what) => {
  const x = Number(v)
  if (v === '' || !Number.isFinite(x)) throw new Error(`${what}: "${v}" is not a number`)
  return x
}
const yes = (v) => ['yes', 'y', 'true', '1'].includes(String(v).trim().toLowerCase())
// Strict: a blank or unknown value is refused, so no sample enters the coverage test by default.
const yesNo = (v, what) => {
  const x = String(v).trim().toLowerCase()
  if (x === 'yes' || x === 'no') return x === 'yes'
  throw new Error(`${what}: must be yes or no, got "${v}"`)
}

export function validatePredictions(parsed, phase) {
  const missing = PRED_COLUMNS.filter((c) => !parsed.header.includes(c))
  if (missing.length) throw new Error(`predictions: missing columns ${missing.join(', ')}`)
  const arms = ARMS[phase]
  if (!arms) throw new Error(`phase must be 1 or 2, got ${phase}`)
  const seen = new Set()
  const rows = parsed.records.map((r, i) => {
    const at = `predictions row ${i + 2} (${r.sample_code || 'no code'})`
    if (!r.sample_code) throw new Error(`${at}: empty sample_code`)
    if (/^EXAMPLE-/i.test(r.sample_code)) throw new Error(`${at}: template example rows must be removed before committing`)
    if (seen.has(r.sample_code)) throw new Error(`${at}: duplicate sample_code`)
    seen.add(r.sample_code)
    if (!arms.includes(r.arm)) throw new Error(`${at}: arm must be ${arms.join(' or ')} in phase ${phase}`)
    const p = num(r.prediction, `${at} prediction`), lo = num(r.low90, `${at} low90`), hi = num(r.high90, `${at} high90`)
    if (!(lo <= p && p <= hi)) throw new Error(`${at}: needs low90 <= prediction <= high90`)
    return { code: r.sample_code, arm: r.arm, prediction: p, low90: lo, high90: hi, rule: num(r.rule_prediction, `${at} rule_prediction`),
      outsideTraining: yes(r.outside_training), intervalValidated: yesNo(r.interval_validated, `${at} interval_validated`), note: r.note }
  })
  if (!rows.length) throw new Error('predictions: no rows')
  if (phase === 2 && !arms.every((a) => rows.some((r) => r.arm === a))) throw new Error('phase 2 needs rows for both arms, ours and lab')
  return rows
}

export function validateMeasurements(parsed) {
  const missing = MEAS_COLUMNS.filter((c) => !parsed.header.includes(c))
  if (missing.length) throw new Error(`measurements: missing columns ${missing.join(', ')}`)
  const seen = new Set()
  return parsed.records.map((r, i) => {
    const at = `measurements row ${i + 2} (${r.sample_code || 'no code'})`
    if (!r.sample_code) throw new Error(`${at}: empty sample_code`)
    if (seen.has(r.sample_code)) throw new Error(`${at}: duplicate sample_code`)
    seen.add(r.sample_code)
    const dropped = yes(r.dropped)
    if (dropped && !r.drop_reason) throw new Error(`${at}: a dropped sample needs a drop_reason`)
    return { code: r.sample_code, measured: dropped && r.measured === '' ? null : num(r.measured, `${at} measured`), dropped,
      dropReason: r.drop_reason, measuredOn: r.measured_on, method: r.method }
  })
}

// The sealed file: two comment lines (batch, random salt), then the predictions exactly as written, with LF line endings.
export function seal(text, batch, salt) {
  if (!/^[0-9a-f]{32}$/.test(salt)) throw new Error('salt must be 32 hex characters')
  const body = text.replace(/\r\n?/g, '\n').replace(/\n*$/, '\n')
  return `# pilot predictions, batch ${batch}\n# salt ${salt}\n${body}`
}

export function binomCdf(k, n, p) {
  let s = 0
  for (let i = 0; i <= k; i++) {
    let c = 1
    for (let j = 1; j <= i; j++) c = (c * (n - i + j)) / j
    s += c * p ** i * (1 - p) ** (n - i)
  }
  return s
}

// Fail when the number of measured values inside their 90% interval is at most this. n = 10 -> 6, n = 20 -> 14.
export function coverageFailAtOrBelow(n, p = COVERAGE_NOMINAL, alpha = COVERAGE_FALSE_FAIL) {
  let k = -1
  while (k + 1 < n && binomCdf(k + 1, n, p) <= alpha) k++
  return k
}

export function mulberry32(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length
const quantile = (sorted, q) => {
  const h = (sorted.length - 1) * q, lo = Math.floor(h)
  return sorted[lo] + (sorted[Math.min(lo + 1, sorted.length - 1)] - sorted[lo]) * (h - lo)
}

// Mean of (errA - errB), with a 95% percentile interval from resampling samples (each sample is independent in a lab batch).
export function pairedBootstrap(errA, errB, resamples = BOOT_RESAMPLES, seed = BOOT_SEED) {
  const n = errA.length
  const d = errA.map((x, i) => x - errB[i])
  const rnd = mulberry32(seed)
  const boots = []
  for (let r = 0; r < resamples; r++) {
    let s = 0
    for (let i = 0; i < n; i++) s += d[Math.floor(rnd() * n)]
    boots.push(s / n)
  }
  boots.sort((x, y) => x - y)
  return { diff: mean(d), ci95: [quantile(boots, 0.025), quantile(boots, 0.975)] }
}

export function score(preds, meas, { phase, goal, target, repeatability } = {}) {
  const byCode = new Map(meas.map((m) => [m.code, m]))
  const unknown = meas.filter((m) => !preds.some((p) => p.code === m.code)).map((m) => m.code)
  if (unknown.length) throw new Error(`measurements for samples with no prediction: ${unknown.join(', ')}`)
  const notMeasured = preds.filter((p) => !byCode.has(p.code)).map((p) => p.code)
  const dropped = preds.filter((p) => byCode.get(p.code)?.dropped).map((p) => ({ code: p.code, reason: byCode.get(p.code).dropReason }))
  const rows = preds.filter((p) => byCode.has(p.code) && !byCode.get(p.code).dropped).map((p) => {
    const y = byCode.get(p.code).measured
    return { ...p, measured: y, inside: p.low90 <= y && y <= p.high90, errModel: Math.abs(p.prediction - y), errRule: Math.abs(p.rule - y) }
  })
  const n = rows.length
  if (!n) throw new Error('no measured, undropped samples to score')
  // The coverage test uses only samples whose 90% interval was validated (interval_validated = yes, DEC-042). The others are
  // scored against the rule like every sample, and their coverage is reported, but they cannot pass or fail the coverage test.
  const gated = rows.filter((r) => r.intervalValidated)
  const nGate = gated.length
  const inside = gated.filter((r) => r.inside).length
  const failAt = coverageFailAtOrBelow(nGate)
  const assessable = nGate >= COVERAGE_MIN_SAMPLES
  const part = (f) => ({ n: rows.filter(f).length, inside: rows.filter((r) => f(r) && r.inside).length })
  const coverage = { n: nGate, inside, failAtOrBelow: failAt, minSamples: COVERAGE_MIN_SAMPLES, assessable,
    pass: assessable && inside > failAt,
    falseFailChanceIfCalibrated: binomCdf(failAt, nGate, COVERAGE_NOMINAL),
    catchChanceIfTrue60: binomCdf(failAt, nGate, COVERAGE_POWER_AT),
    notValidated: part((r) => !r.intervalValidated),
    flaggedOutsideTraining: part((r) => r.outsideTraining) }
  const maeModel = mean(rows.map((r) => r.errModel)), maeRule = mean(rows.map((r) => r.errRule))
  const boot = pairedBootstrap(rows.map((r) => r.errModel), rows.map((r) => r.errRule))
  const vsRule = { maeModel, maeRule, diff: boot.diff, ci95: boot.ci95, notWorse: boot.diff <= 0, betterClaim: boot.ci95[1] < 0 }
  const out = { phase, n_predicted: preds.length, n_scored: n, notMeasured, dropped, coverage, vsRule, rows }
  if (phase === 1) {
    // Worse than the rule fails on all scored samples; otherwise too few validated intervals leave the gate undecided, not passed.
    const status = !vsRule.notWorse ? 'fail' : !assessable ? 'not assessable' : coverage.pass ? 'pass' : 'fail'
    const cov = assessable ? `${inside} of ${nGate} validated intervals hold the measured value (fail at ${failAt} or fewer)`
      : `only ${nGate} measured samples have a validated interval, the coverage test needs ${COVERAGE_MIN_SAMPLES}`
    out.gate1 = { pass: status === 'pass', status,
      why: `${cov}; model MAE ${maeModel.toFixed(3)} vs rule ${maeRule.toFixed(3)} on all ${n} scored samples` }
  }
  if (phase === 2) {
    if (!['max', 'min'].includes(goal)) throw new Error('phase 2 needs --goal max or --goal min')
    if (!Number.isFinite(target) || !Number.isFinite(repeatability) || repeatability < 0) throw new Error('phase 2 needs --target and --repeatability (>= 0)')
    const better = (a, b) => (goal === 'max' ? a > b : a < b)
    const meets = (y) => (goal === 'max' ? y >= target : y <= target)
    const arm = (name) => {
      const ys = rows.filter((r) => r.arm === name).map((r) => r.measured)
      if (!ys.length) throw new Error(`phase 2: no scored samples in arm ${name}`)
      return { n: ys.length, best: ys.reduce((b, y) => (better(y, b) ? y : b)), hits: ys.filter(meets).length }
    }
    const ours = arm('ours'), lab = arm('lab')
    const ok = goal === 'max' ? ours.best >= lab.best - repeatability : ours.best <= lab.best + repeatability
    out.gate2 = { goal, target, repeatability, ours, lab, pass: ok,
      why: `our best ${ours.best} vs the lab's best ${lab.best} (${goal}, repeatability ${repeatability}); hits ${ours.hits} vs ${lab.hits}`,
      note: 'Gate 2 also needs the lab to want to continue; this script cannot record that.' }
  }
  return out
}
