// One call from the measurements and the listed explanations to everything the page shows: the fits, how they stand against each
// other, and where to measure next. The page (src/components/rival/) and the simulation study (scripts/rival_simulation.mjs) both go
// through analyse(), so the study tests the code the page runs.

import { compile, isName, logOf, symbolsOf, parse, ExprError } from './expr.js'
import { fitModel, predict } from './fit.js'
import { judge } from './evidence.js'
import { candidateGrid, maxSeparation, plan, predictAll } from './design.js'
import { LAWS, familyById, lawApplies, lawById, lawModel, lawProblem, lawSetup, symbolOf } from './library.js'
import { normInv, tInv } from './stats.js'

export const MIN_SHARE = 1e-4 // explanations below this share are left out of the planning (they no longer matter to it)
const Z90 = normInv(0.95)

// Which name in a typed equation stands for the measured input: the column's own header if the equation uses it, else "x".
// Which name in a typed equation is the measured input: the one stored with the equation when it was added (so renaming the
// column later does not change what an equation means), else the column's name, else x.
export function inputSymbol(eq, xName, stored) {
  const names = symbolsOf(parse(eq))
  if (stored && names.includes(stored)) return stored
  if (xName && isName(xName) && names.includes(xName)) return xName
  if (names.includes('x')) return 'x'
  throw new ExprError(`The equation does not contain the measured input. Write it as x${xName && isName(xName) && xName !== 'x' ? ` or ${xName}` : ''}.`)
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
    const symbol = law ? symbolOf(law) : inputSymbol(spec.eq, xName, spec.x)
    const base = law ? lawModel(law) : compile(spec.eq, [symbol])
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

// Are two fitted explanations one curve? The same number of fitted numbers, the same residual sum, and the same value at every
// measurement and across the range (to a thousandth of the scatter). That is what one equation gives when it is listed under two
// names (Langmuir and "saturating hyperbola", Bingham and "straight line") or typed twice with other letters.
export function sameCurve(a, b, prep, xs) {
  if (a.fit.p !== b.fit.p) return false
  const y = prep.fit.y, n = y.length
  const yScale = prep.log ? 1 : Math.max(1e-300, ...y.map(Math.abs))
  const S = Math.max(a.fit.S, b.fit.S)
  const floor = n * (1e-6 * yScale) ** 2 * (prep.known ? 1 / Math.min(...prep.fit.sigma) ** 2 : 1)
  if (Math.abs(a.fit.S - b.fit.S) > 1e-6 * S + 1e-6 * floor) return false
  const scatter = prep.known ? [...prep.fit.sigma].sort((p, q) => p - q)[n >> 1] : Math.sqrt(S / Math.max(1, n - a.fit.p))
  const tol = Math.max(1e-3 * scatter, 1e-6 * yScale)
  let compared = 0
  for (const x of xs) {
    const fa = a.model.value([x], a.fit.theta), fb = b.model.value([x], b.fit.theta)
    if (Number.isFinite(fa) !== Number.isFinite(fb)) return false
    if (!Number.isFinite(fa)) continue
    if (Math.abs(fa - fb) > tol) return false
    compared++
  }
  return compared > 0
}

// project: { rows: [{ x, y, sd? }], xName, models: [spec], settings: { logScale, noise, range: { lo, hi, step }, count, replicates } }
export function analyse(project) {
  const settings = project.settings ?? {}
  const prep = prepare(project.rows, settings)
  const fitted = project.models.map((m) => fitOne(m, prep, project.xName))
  // One curve listed twice is counted once: the later one is marked as a twin of the earlier and left out of the comparison.
  // Counted twice, it would halve the share of that curve and leave the page planning a measurement between two copies of it.
  const range = settings.range
  const fittedOk = fitted.filter((f) => !f.error && f.fit?.ok)
  if (fittedOk.length > 1 && prep.raw.x.length) {
    const lo = Math.min(...prep.raw.x, ...(range ? [range.lo] : [])), hi = Math.max(...prep.raw.x, ...(range ? [range.hi] : []))
    const xs = [...prep.raw.x, ...candidateGrid(lo, hi, null, 61)]
    for (let j = 1; j < fittedOk.length; j++) {
      const first = fittedOk.slice(0, j).find((f) => !f.twinOf && sameCurve(f, fittedOk[j], prep, xs))
      if (first) fittedOk[j].twinOf = first.id
    }
  }
  const compared = fitted.filter((f) => !f.error && !f.twinOf)
  const judgement = judge(compared.map((f) => ({ id: f.id, name: f.name, fit: f.fit })), prep.fit,
    { known: prep.known, log: prep.log, listed: project.models.length - fitted.filter((f) => f.twinOf).length, twins: fitted.filter((f) => f.twinOf).length })
  const byId = new Map(judgement.rows.map((r) => [r.id, r]))
  const entries = fitted.map((f) => ({ ...f, row: byId.get(f.id) ?? null, share: byId.get(f.twinOf ?? f.id)?.share ?? 0 }))
  for (const e of entries) {
    if (e.error || !e.fit?.ok) continue
    // Standard errors as fitting software reports them: from this curve's own scatter, or from the given noise. A fitted number
    // that the measurements do not determine has none (infinite).
    const s2 = prep.known ? 1 : e.fit.dof > 0 ? e.fit.S / e.fit.dof : NaN
    e.se = e.fit.theta.map((_, j) => (e.fit.unpinned?.[j] ? Infinity : Math.sqrt(s2 * e.fit.covUnscaled[j][j])))
    e.tBand = prep.known ? Z90 : e.fit.dof > 0 ? tInv(0.95, e.fit.dof) : NaN // a given noise level has no estimate to allow for
    e.ownScale = s2
  }
  const out = { prep, entries, judgement, planning: null, settings }
  const sigma = judgement.noise?.sd
  // The 90% range of a prediction: with the noise level estimated from a handful of points, Student's t, as surprise() uses.
  const q90 = prep.known || !(judgement.noise?.df > 0) ? Z90 : tInv(0.95, judgement.noise.df)
  const active = entries.filter((e) => !e.error && e.row?.judged && e.share >= MIN_SHARE)
  if (range && range.hi > range.lo && sigma > 0 && active.length >= 2) {
    const total = active.reduce((a, e) => a + e.share, 0)
    const act = active.map((e) => ({ id: e.id, name: e.name, model: e.model, fit: e.fit, share: e.share / total }))
    const grid = candidateGrid(range.lo, range.hi, range.step)
    const covScale = prep.known ? 1 : sigma * sigma
    const replicates = Math.max(1, Math.round(settings.replicates ?? 1))
    const p = plan(act, { grid, sigma, covScale, replicates, count: Math.max(1, Math.round(settings.count ?? 1)) })
    // Judged explanations whose share is so small that they no longer matter to the plan: named, so the page can say so.
    const dropped = entries.filter((e) => !e.error && !e.twinOf && e.row?.judged && e.share < MIN_SHARE).map((e) => ({ id: e.id, name: e.name }))
    out.planning = { ...p, active: act, sigma, covScale, replicates, grid, noise: judgement.noise, leftOut: leftOut(p.curve), dropped,
      picks: p.picks.map((pk) => ({ ...pk, predictions: (pk.preds ?? []).map((pr, i) => describe(act[i], pr, prep.log, q90)) })) }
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
        predictions: preds.map((pr, i) => describe(pair[i], pr, prep.log, q90)) } : null
    }
  }
  return out
}

// The candidate points the planner could not use, grouped by the explanation that stood in the way and why:
// [{ id, name, why: 'no-value' | 'undetermined', count, lo, hi }], with the total number of candidate points.
function leftOut(curve) {
  const groups = new Map()
  for (const c of curve) {
    if (c.valid || !c.blocked) continue
    const key = `${c.blocked.id}|${c.blocked.why}`
    const g = groups.get(key) ?? { ...c.blocked, count: 0, lo: c.x, hi: c.x }
    g.count++; g.lo = Math.min(g.lo, c.x); g.hi = Math.max(g.hi, c.x)
    groups.set(key, g)
  }
  return { of: curve.length, by: [...groups.values()] }
}

// A result nobody expected. Before a new measurement (x, y) is added, each explanation that could be judged has a predicted range
// for it; this reports how far the result lies from each prediction (in standard deviations of that prediction) and whether it
// lies outside the 99% range of every one of them. That is the sign that the true law may not be on the list: the shares cannot
// show it, because they always add up to 100%. The 99% range uses Student's t with the degrees of freedom of the noise estimate.
// Every judged explanation counts, also one whose share has fallen too low to matter to the planning: a result it predicted was
// expected by a listed explanation. An explanation with no value at x expected nothing there.
export function surprise(analysis, x, y) {
  const live = analysis.entries.filter((e) => !e.error && e.row?.judged)
  const noise = analysis.judgement.noise
  const v = analysis.prep.log ? Math.log(y) : y
  if (!live.length || !(noise?.sd > 0) || !Number.isFinite(v)) return null
  const covScale = analysis.prep.known ? 1 : noise.sd * noise.sd
  const by = []
  for (const e of live) {
    const pr = predict(e.model, e.fit, [x], covScale)
    if (!Number.isFinite(pr.mu)) continue
    // Where the measurements do not determine an explanation's curve, it had no expectation to miss: any result fits it.
    if (!Number.isFinite(pr.varParam)) by.push({ id: e.id, name: e.name, z: 0, open: true })
    else by.push({ id: e.id, name: e.name, z: (v - pr.mu) / Math.sqrt(pr.varParam + noise.sd * noise.sd) })
  }
  if (!by.length) return null
  const limit = analysis.prep.known || !(noise.df > 0) ? normInv(0.995) : tInv(0.995, noise.df)
  return { limit, by, none: by.every((b) => Math.abs(b.z) > limit) }
}

// What one explanation expects to be measured at a point, on the original scale: the value and a 90% range that includes
// measurement noise. On the log scale the range is multiplicative.
function describe(entry, pr, log, q = Z90) {
  const sd = Math.sqrt(pr.v)
  const lo = pr.mu - q * sd, hi = pr.mu + q * sd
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
    if (!Number.isFinite(pr.varParam)) return { x, y: log ? Math.exp(pr.mu) : pr.mu, lo: NaN, hi: NaN, open: true } // no band: undetermined here
    const h = t * Math.sqrt(pr.varParam)
    return log ? { x, y: Math.exp(pr.mu), lo: Math.exp(pr.mu - h), hi: Math.exp(pr.mu + h) } : { x, y: pr.mu, lo: pr.mu - h, hi: pr.mu + h }
  })
}

// The devil's advocate. Fit every law in the library that is not listed yet and return those the data do not rule out: within
// 20 to 1 of the best listed explanation (a BIC difference under 6), most credible first, leaving out any whose curve is the same
// as one already kept everywhere in the range that can be measured (closer than half the noise).
// Several library entries are one equation under different names (a straight line is also Bingham, Hasselman and the linear rule of
// mixtures). Such a group is offered once, under the name from the family of the explanations already listed if there is one,
// else as the plain shape; the other names are returned with it (also: [...]).
export function findRivals(project, analysis, { max = 5, maxParams = 4 } = {}) {
  const prep = analysis.prep
  const n = prep.fit.y.length
  const listed = new Set(project.models.map((m) => m.lawId).filter(Boolean))
  const listedFamilies = new Set([...listed].map((id) => lawById(id)?.family).filter(Boolean))
  const range = project.settings?.range
  const cands = []
  const counts = { library: 0, listed: 0, tooFew: 0, noValue: 0 }
  for (const law of LAWS) {
    if (law.params.length > maxParams) continue
    counts.library++
    if (listed.has(law.id)) { counts.listed++; continue }
    if (n - law.params.length < 2) { counts.tooFew++; continue }
    // A law is tried when it has a value at every measurement. Where it has none inside the range that can be measured (1/x at
    // zero), the planner leaves that point out; it is not a reason to keep the law from the comparison.
    if (!lawApplies(law, prep.raw.x)) { counts.noValue++; continue }
    const f = fitOne({ id: `law:${law.id}`, name: law.name, eq: law.eq, lawId: law.id }, prep, project.xName)
    if (!f.error) cands.push(f)
    else counts.noValue++
  }
  const current = analysis.entries.filter((e) => !e.error && e.row?.judged)
  const all = judge([...current, ...cands].map((f) => ({ id: f.id, name: f.name, fit: f.fit })), prep.fit, { known: prep.known, log: prep.log })
  const rowOf = new Map(all.rows.map((r) => [r.id, r]))
  const bestListed = current.length ? Math.min(...current.map((e) => rowOf.get(e.id).bic)) : Infinity
  const bestAny = Math.min(...all.rows.filter((r) => r.judged).map((r) => r.bic))
  const bar = (Number.isFinite(bestListed) ? bestListed : bestAny) + 6
  const sigma = all.noise?.sd > 0 ? all.noise.sd : analysis.judgement.noise?.sd
  // the points the plan would look at (round values, or the person's steps), so that "differ most at" names a value that can be set
  const grid = range && range.hi > range.lo ? candidateGrid(range.lo, range.hi, range.step) : candidateGrid(Math.min(...prep.raw.x), Math.max(...prep.raw.x))
  const xs = [...prep.raw.x, ...grid]
  const kept = []
  const order = (c) => (listedFamilies.has(c.law.family) ? 0 : c.law.family === 'generic' ? 1 : 2)
  const ok = cands.filter((c) => rowOf.get(c.id)?.judged && rowOf.get(c.id).bic <= bar).sort((a, b) => {
    const d = rowOf.get(a.id).bic - rowOf.get(b.id).bic
    return Math.abs(d) > 1e-6 ? d : order(a) - order(b) || LAWS.indexOf(a.law) - LAWS.indexOf(b.law)
  })
  for (const c of ok) {
    const same = (o) => sigma > 0 && maxSeparation(c, o, grid, sigma).z < 0.5
    if (current.some(same)) continue
    const twin = kept.find((k) => sameCurve(k, c, prep, xs))
    if (twin) { twin.also.push(c.law.name); continue }
    if (kept.length >= max || kept.some(same)) continue
    const row = rowOf.get(c.id)
    const ref = current.length ? current.reduce((a, e) => (rowOf.get(e.id).bic < rowOf.get(a.id).bic ? e : a)) : null
    kept.push({ ...c, bic: row.bic, residualSd: row.residualSd, family: familyById(c.law.family).label, also: [],
      // Evidence ratio against the best explanation already listed: above 1 means the rival is ahead.
      ratioVsBest: ref ? Math.exp(-0.5 * (row.bic - rowOf.get(ref.id).bic)) : null,
      vs: ref?.name ?? null,
      separation: ref && sigma > 0 ? maxSeparation(c, ref, grid, sigma) : null })
  }
  return { rivals: kept, tried: cands.length, counts, sigma }
}
