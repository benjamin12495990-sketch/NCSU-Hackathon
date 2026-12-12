// One call from the measurements and the listed explanations to everything the page shows: the fits, how they stand against each
// other, and where to measure next. The page (src/components/rival/) and the simulation study (scripts/rival_simulation.mjs) both go
// through analyse(), so the study tests the code the page runs.

import { compile, logOf, symbolsOf, parse, ExprError } from './expr.js'
import { fitModel, predict } from './fit.js'
import { judge } from './evidence.js'
import { candidateGrid, maxSeparation, plan, predictAll } from './design.js'
import { LAWS, forFraction, lawApplies, lawById, lawProblem, lawSetup, symbolOf } from './library.js'
import { normInv, tInv } from './stats.js'

export const MIN_SHARE = 1e-4 // explanations below this share are left out of the planning (they no longer matter to it)
const Z90 = normInv(0.95)

const isName = (s) => /^[\p{L}_][\p{L}\p{N}_]*$/u.test(s)

// Which name in a typed equation stands for the measured input: the column's own header if the equation uses it, else "x".
export function inputSymbol(eq, xName) {
  const names = symbolsOf(parse(eq))
  if (xName && isName(xName) && names.includes(xName)) return xName
  if (names.includes('x')) return 'x'
  throw new ExprError(`The equation does not contain the measured input. Write it as x${xName && isName(xName) ? ` or ${xName}` : ''}.`)
}

// Rows the fit can use, and the data in the form fit.js wants. settings.logScale fits ln(value), for scatter proportional to the value.
// settings.noise: { mode: 'estimate' } | { mode: 'given', sd } | { mode: 'column' } (each row's own sd). On the log scale a given sd is
// a fraction of the value (0.05 = 5%), and a column sd is divided by its value.
export function prepare(rows, settings = {}) {
  const log = !!settings.logScale
  const mode = settings.noise?.mode ?? 'estimate'
  const used = [], dropped = []
  for (const r of rows) {
    const ok = Number.isFinite(r.x) && Number.isFinite(r.y) && (!log || r.y > 0) && (mode !== 'column' || r.sd > 0)
    ;(ok ? used : dropped).push(r)
  }
  let sigma = null
  if (mode === 'given' && settings.noise.sd > 0) sigma = used.map(() => settings.noise.sd)
  else if (mode === 'column') sigma = used.map((r) => (log ? r.sd / r.y : r.sd))
  return {
    log, known: !!sigma, used, dropped,
    fit: { X: used.map((r) => [r.x]), y: used.map((r) => (log ? Math.log(r.y) : r.y)), sigma },
    raw: { x: used.map((r) => r.x), y: used.map((r) => r.y) },
  }
}

// Compile and fit one explanation. spec: { id, name, eq, lawId?, starts? }.
export function fitOne(spec, prep, xName) {
  const law = spec.lawId ? lawById(spec.lawId) : null
  try {
    const symbol = law ? symbolOf(law) : inputSymbol(spec.eq, xName)
    const base = compile(law ? law.eq : spec.eq, [symbol])
    const problem = law ? lawProblem(law, prep.raw.x) : null
    if (problem) return { ...spec, symbol, error: problem }
    const model = prep.log ? logOf(base) : base
    const setup = law ? lawSetup(law, prep.raw) : { lower: undefined, upper: undefined, starts: [] }
    const starts = [...(spec.starts ?? []), ...setup.starts]
    const fit = fitModel(model, prep.fit, { starts, lower: setup.lower, upper: setup.upper, seed: spec.seed })
    if (!fit.ok) {
      const why = fit.reason === 'too-few-points' ? `Needs at least ${base.params.length} measurements (it has ${base.params.length} parameters).`
        : 'No parameter values were found for which the equation has a value at every measurement.'
      return { ...spec, symbol, base, model, fit, error: why }
    }
    return { ...spec, symbol, base, model, fit, error: null, law }
  } catch (e) {
    return { ...spec, error: e instanceof ExprError ? e.message : `Could not use this equation: ${e.message}` }
  }
}

// project: { rows: [{ x, y, sd? }], xName, models: [spec], settings: { logScale, noise, range: { lo, hi, step }, count, replicates } }
export function analyse(project) {
  const settings = project.settings ?? {}
  const prep = prepare(project.rows, settings)
  const fitted = project.models.map((m) => fitOne(m, prep, project.xName))
  const judgement = judge(fitted.filter((f) => !f.error).map((f) => ({ id: f.id, name: f.name, fit: f.fit })), prep.fit, { known: prep.known })
  const byId = new Map(judgement.rows.map((r) => [r.id, r]))
  const entries = fitted.map((f) => ({ ...f, row: byId.get(f.id) ?? null, share: byId.get(f.id)?.share ?? 0 }))
  for (const e of entries) {
    if (e.error || !e.fit?.ok) continue
    // Standard errors as fitting software reports them: from this curve's own scatter, or from the given noise.
    const s2 = prep.known ? 1 : e.fit.dof > 0 ? e.fit.S / e.fit.dof : NaN
    e.se = e.fit.theta.map((_, j) => Math.sqrt(s2 * e.fit.covUnscaled[j][j]))
    e.tBand = e.fit.dof > 0 ? tInv(0.95, e.fit.dof) : NaN
    e.ownScale = s2
  }
  const out = { prep, entries, judgement, planning: null, settings }
  const range = settings.range
  const sigma = judgement.noise?.sd
  const active = entries.filter((e) => !e.error && e.row?.judged && e.share >= MIN_SHARE)
  if (range && range.hi > range.lo && sigma > 0 && active.length >= 2) {
    const total = active.reduce((a, e) => a + e.share, 0)
    const act = active.map((e) => ({ id: e.id, name: e.name, model: e.model, fit: e.fit, share: e.share / total }))
    const grid = candidateGrid(range.lo, range.hi, range.step)
    const covScale = prep.known ? 1 : sigma * sigma
    const replicates = Math.max(1, Math.round(settings.replicates ?? 1))
    const p = plan(act, { grid, sigma, covScale, replicates, count: Math.max(1, Math.round(settings.count ?? 1)) })
    out.planning = { ...p, active: act, sigma, covScale, replicates, grid, noise: judgement.noise,
      picks: p.picks.map((pk) => ({ ...pk, predictions: (pk.preds ?? []).map((pr, i) => describe(act[i], pr, prep.log)) })) }
  } else {
    // 'decided': two or more explanations were compared and all but one have dropped out. Nothing is left to plan, but the page
    // can still name the strictest check of the survivor: the point where it and the runner-up differ most.
    const judged = entries.filter((e) => !e.error && e.row?.judged).sort((a, b) => b.share - a.share)
    const hasRange = range && range.hi > range.lo
    const reason = judged.length < 2 ? 'need-two' : !(sigma > 0) ? 'need-noise' : !hasRange ? 'need-range' : 'decided'
    out.planning = { picks: [], curve: [], reason }
    if (reason === 'decided') {
      const grid = candidateGrid(range.lo, range.hi, range.step)
      const pair = judged.slice(0, 2)
      const sep = maxSeparation(pair[0], pair[1], grid, sigma)
      const preds = sep.x === null ? null : predictAll(pair, [sep.x], sigma, prep.known ? 1 : sigma * sigma, 1)
      out.planning.check = preds ? { x: sep.x, z: sep.z, leader: pair[0].name, against: pair[1].name,
        predictions: preds.map((pr, i) => describe(pair[i], pr, prep.log)) } : null
    }
  }
  return out
}

// A result nobody expected. Before a new measurement (x, y) is added, each explanation still in play has a predicted range for
// it; this reports how far the result lies from each prediction (in standard deviations of that prediction) and whether it lies
// outside the 99% range of every one of them. That is the sign that the true law may not be on the list: the shares cannot show
// it, because they always add up to 100%. The 99% range uses Student's t with the degrees of freedom of the noise estimate.
export function surprise(analysis, x, y) {
  const live = analysis.entries.filter((e) => !e.error && e.row?.judged && e.share >= MIN_SHARE)
  const noise = analysis.judgement.noise
  if (!live.length || !(noise?.sd > 0)) return null
  const v = analysis.prep.log ? Math.log(y) : y
  const preds = predictAll(live, [x], noise.sd, analysis.prep.known ? 1 : noise.sd * noise.sd, 1)
  if (!preds || !Number.isFinite(v)) return null
  const limit = analysis.prep.known || !(noise.df > 0) ? normInv(0.995) : tInv(0.995, noise.df)
  const z = preds.map((p) => (v - p.mu) / Math.sqrt(p.v))
  return { limit, by: live.map((e, i) => ({ id: e.id, name: e.name, z: z[i] })), none: z.every((q) => Math.abs(q) > limit) }
}

// What one explanation expects to be measured at a point, on the original scale: the value and a 90% range that includes
// measurement noise. On the log scale the range is multiplicative.
function describe(entry, pr, log) {
  const sd = Math.sqrt(pr.v)
  const lo = pr.mu - Z90 * sd, hi = pr.mu + Z90 * sd
  return { id: entry.id, name: entry.name, value: log ? Math.exp(pr.mu) : pr.mu, low: log ? Math.exp(lo) : lo, high: log ? Math.exp(hi) : hi }
}

// The fitted curve of one explanation on a grid of x, with a 90% band for the curve itself (parameter uncertainty only), on the
// original scale. Points where the equation has no value are null.
export function curveOf(entry, xs, log) {
  if (entry.error || !entry.fit?.ok) return []
  const t = Number.isFinite(entry.tBand) ? entry.tBand : Z90
  return xs.map((x) => {
    const pr = predict(entry.model, entry.fit, [x], Number.isFinite(entry.ownScale) ? entry.ownScale : 0)
    if (Number.isNaN(pr.mu)) return null
    const h = t * Math.sqrt(pr.varParam)
    return log ? { x, y: Math.exp(pr.mu), lo: Math.exp(pr.mu - h), hi: Math.exp(pr.mu + h) } : { x, y: pr.mu, lo: pr.mu - h, hi: pr.mu + h }
  })
}

// The devil's advocate. Fit every law in the library that is not listed yet and return those the data do not rule out: within
// 20 to 1 of the best listed explanation (a BIC difference under 6), most credible first, leaving out any whose curve is the same
// as one already kept everywhere in the range that can be measured (closer than half the noise).
export function findRivals(project, analysis, { max = 5, maxParams = 4 } = {}) {
  const prep = analysis.prep
  const n = prep.fit.y.length
  const listed = new Set(project.models.map((m) => m.lawId).filter(Boolean))
  const range = project.settings?.range
  const xs = range && range.hi > range.lo ? [range.lo, range.hi, ...prep.raw.x] : prep.raw.x
  const cands = []
  for (const law of LAWS) {
    if (listed.has(law.id) || law.params.length > maxParams || n - law.params.length < 2) continue
    // A law must have a value over the whole range that can be measured; a law written for a fraction is held to the measured
    // values only, because the range assumed when none is typed reaches a little past them.
    if (!lawApplies(law, forFraction(law) ? prep.raw.x : xs)) continue
    const f = fitOne({ id: `law:${law.id}`, name: law.name, eq: law.eq, lawId: law.id }, prep, project.xName)
    if (!f.error) cands.push(f)
  }
  const current = analysis.entries.filter((e) => !e.error && e.row?.judged)
  const all = judge([...current, ...cands].map((f) => ({ id: f.id, name: f.name, fit: f.fit })), prep.fit, { known: prep.known })
  const rowOf = new Map(all.rows.map((r) => [r.id, r]))
  const bestListed = current.length ? Math.min(...current.map((e) => rowOf.get(e.id).bic)) : Infinity
  const bestAny = Math.min(...all.rows.filter((r) => r.judged).map((r) => r.bic))
  const bar = (Number.isFinite(bestListed) ? bestListed : bestAny) + 6
  const sigma = all.noise?.sd ?? analysis.judgement.noise?.sd
  const grid = range && range.hi > range.lo ? candidateGrid(range.lo, range.hi, null, 121) : candidateGrid(Math.min(...prep.raw.x), Math.max(...prep.raw.x), null, 121)
  const kept = []
  const ok = cands.filter((c) => rowOf.get(c.id)?.judged && rowOf.get(c.id).bic <= bar).sort((a, b) => rowOf.get(a.id).bic - rowOf.get(b.id).bic)
  for (const c of ok) {
    const same = (o) => sigma > 0 && maxSeparation(c, o, grid, sigma).z < 0.5
    if (current.some(same) || kept.some(same)) continue
    const row = rowOf.get(c.id)
    const ref = current.length ? current.reduce((a, e) => (rowOf.get(e.id).bic < rowOf.get(a.id).bic ? e : a)) : null
    kept.push({ ...c, bic: row.bic, residualSd: row.residualSd,
      // Evidence ratio against the best explanation already listed: above 1 means the rival is ahead.
      ratioVsBest: ref ? Math.exp(-0.5 * (row.bic - rowOf.get(ref.id).bic)) : null,
      vs: ref?.name ?? null,
      separation: ref && sigma > 0 ? maxSeparation(c, ref, grid, sigma) : null })
    if (kept.length >= max) break
  }
  return { rivals: kept, tried: cands.length, sigma }
}
