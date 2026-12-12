// How the fitted explanations stand against each other, and whether each one is adequate on its own.
//
// Shares of the evidence are Schwarz (BIC) weights: w_m proportional to exp(-BIC_m / 2). With equal prior belief in each listed
// explanation they approximate the probability of each, GIVEN that one of them is right and the scatter is Gaussian. Both are
// assumptions, so the page words its verdict by the size of the ratio (Kass and Raftery 1995) and never as a certainty.

import { chi2Sf, fSf, runsTest } from './stats.js'

export const DECIDED_SHARE = 0.95 // the planner calls a comparison "decided" when one explanation holds this share (19 to 1)

// Misses smaller than this fraction of the values are round-off, not scatter (on the log scale: a difference of this size in
// ln y, which is the same fraction of the value). A curve that passes through every point this closely is called exact: its misses
// are held at this floor, so that it leads the comparison and two such curves are separated by how many numbers each one fits,
// not by round-off. Without the floor the scatter estimate is zero and the curve could not be compared at all.
export const EXACT_REL = 1e-6

// Rows measured at the same x are repeats: their spread is noise no curve can explain ("pure error").
export function pureError(data) {
  const groups = new Map()
  data.X.forEach((row, i) => {
    const key = row.map((v) => Number(v).toPrecision(12)).join('|')
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(data.y[i])
  })
  let ss = 0, df = 0
  for (const ys of groups.values()) {
    if (ys.length < 2) continue
    const m = ys.reduce((a, b) => a + b, 0) / ys.length
    for (const v of ys) ss += (v - m) * (v - m)
    df += ys.length - 1
  }
  return { ss, df, groups: groups.size, sd: df > 0 ? Math.sqrt(ss / df) : null }
}

const median = (a) => { const s = a.slice().sort((p, q) => p - q); const h = s.length >> 1; return s.length % 2 ? s[h] : 0.5 * (s[h - 1] + s[h]) }

// entries: [{ id, name, fit }] with fit from fit.js. data: { X, y, sigma } as fitted (y is ln y for a log-scale fit).
// known: true when data.sigma holds real standard deviations (an error column, or a noise level the person typed). log: the fit
// is on ln y. listed: how many explanations the person has in the comparison, including those that could not be fitted.
export function judge(entries, data, { known = false, log = false, listed = entries.length, twins = 0 } = {}) {
  const n = data.y.length
  const yScale = log ? 1 : data.y.reduce((m, v) => Math.max(m, Math.abs(v)), 0)
  const floorS = n * (EXACT_REL * yScale) ** 2
  const pe = pureError(data)
  const order = data.X.map((row, i) => i).sort((i, j) => data.X[i][0] - data.X[j][0])
  const sumLogSigma = known ? data.sigma.reduce((a, s) => a + Math.log(s), 0) : 0

  const rows = entries.map(({ id, name, fit }) => {
    const row = { id, name, ok: !!fit?.ok, reason: fit?.reason ?? null, judged: false }
    if (!row.ok) return row
    const { S, p, dof } = fit
    row.p = p; row.dof = dof; row.S = S; row.n = n
    row.residualSd = !known && dof > 0 ? Math.sqrt(S / dof) : null // scatter around this curve (when the noise level is not given)
    if (known) {
      row.k = p
      row.logLik = -0.5 * S - sumLogSigma - 0.5 * n * Math.log(2 * Math.PI)
      row.judged = true
      if (dof >= 1) { row.reducedChi2 = S / dof; row.pChi2 = row.pMisfit = chi2Sf(S, dof); row.misfitTest = 'chi-square' }
    } else {
      row.k = p + 1
      // With the noise level fitted too, a curve with as many fitted numbers as points has no scatter left to judge it by. A curve
      // with points to spare that still passes through all of them is judged, with its misses held at the round-off floor.
      const Se = Math.max(S, floorS)
      if (dof >= 1 && Se > 0) {
        row.exact = S <= floorS
        if (row.exact) row.residualSd = Math.sqrt(Se / dof)
        row.logLik = -0.5 * n * (Math.log(2 * Math.PI * Se / n) + 1)
        row.judged = true
      } else row.reason = 'saturated'
      if (row.judged && pe.df >= 2 && pe.groups - p >= 1 && pe.ss > 0) {
        const F = ((S - pe.ss) / (pe.groups - p)) / (pe.ss / pe.df)
        row.pMisfit = fSf(Math.max(F, 0), pe.groups - p, pe.df)
        row.misfitTest = 'lack-of-fit F'
      }
    }
    // Pattern in the residuals along x: long stretches of one sign mean the curve bends the wrong way somewhere.
    if (n >= 8) {
      const rt = runsTest(order.map((i) => Math.sign(fit.residuals[i])))
      row.runs = rt
      if (row.pMisfit == null && rt.pFew != null) { row.pMisfit = rt.pFew; row.misfitTest = 'runs' }
      // With a given noise level the chi-square test only asks whether the misses are too LARGE. A noise level entered on the
      // large side then hides a curve that bends the wrong way, which is what the runs test looks for. So both are made, and the
      // smaller p is doubled (Bonferroni), which keeps the chance of a false alarm at or below what one test alone would give.
      else if (known && row.misfitTest === 'chi-square' && rt.pFew != null) {
        if (rt.pFew < row.pMisfit) row.misfitTest = 'runs'
        row.pMisfit = Math.min(1, 2 * Math.min(row.pMisfit, rt.pFew))
        row.misfitDoubled = true
      }
    }
    row.adequacy = row.pMisfit == null ? 'untested' : row.pMisfit < 0.01 ? 'poor' : row.pMisfit < 0.05 ? 'suspect' : 'ok'
    if (row.judged) {
      row.bic = -2 * row.logLik + row.k * Math.log(n)
      row.aicc = n - row.k - 1 > 0 ? -2 * row.logLik + 2 * row.k + (2 * row.k * (row.k + 1)) / (n - row.k - 1) : null
    }
    return row
  })

  const judged = rows.filter((r) => r.judged)
  if (judged.length) {
    const best = Math.min(...judged.map((r) => r.bic))
    let total = 0
    for (const r of judged) { r.deltaBic = r.bic - best; r.share = Math.exp(-0.5 * r.deltaBic); total += r.share }
    for (const r of judged) r.share /= total
  }
  for (const r of rows) if (!r.judged) r.share = 0
  const ranked = judged.slice().sort((a, b) => b.share - a.share)

  // The noise level used to plan the next measurement: what the person gave, else the spread of repeats, else the scatter around
  // the leading curve.
  let noise = null
  if (known) noise = { sd: median(data.sigma), source: 'given' }
  else if (pe.df >= 4 && pe.sd > EXACT_REL * yScale) noise = { sd: pe.sd, source: 'repeats', df: pe.df } // identical repeats say nothing
  else if (ranked.length && ranked[0].residualSd > 0) noise = { sd: ranked[0].residualSd, source: 'scatter', df: ranked[0].dof, from: ranked[0].name }

  return { rows, ranked, n, pureError: pe, noise, known, verdict: verdict(ranked, { listed, twins }) }
}

// A ratio as the page prints it: "1.5", "16", "more than 1,000". The wording of a verdict changes at 3, 20 and 150 to 1, so a
// ratio just under one of those is never printed as the mark itself: 19.52 is "19.5", not "20".
export const RATIO_MARKS = [3, 20, 150]
export function ratioText(r) {
  if (!Number.isFinite(r) || r >= 1000) return 'more than 1,000'
  const digits = r >= 10 ? 0 : 1
  let text = r.toFixed(digits)
  for (const mark of [...RATIO_MARKS, 1000]) {
    if (r < mark && Number(text) >= mark) { const f = 10 ** (digits + 1); text = (Math.floor(r * f) / f).toFixed(digits + 1) }
  }
  return text
}

// A p value as the page prints it: never "1e-144" (no test here is good to more than three decimals), and never "p = under".
export const pText = (p) => (p < 0.001 ? 'p < 0.001' : `p = ${Number(p.toPrecision(2))}`)

// The sentence the page is allowed to say. Levels follow Kass and Raftery (1995): a ratio under 3 is "not worth more than a bare
// mention", 3 to 20 positive, 20 to 150 strong, above 150 very strong.
export function verdict(ranked, { listed = ranked.length, twins = 0 } = {}) {
  if (!ranked.length) return { level: 'none', sentence: 'No explanation could be judged yet. Add measurements, or check the equations.', ratio: null, caveats: [] }
  const top = ranked[0]
  const caveats = []
  if (top.exact) {
    caveats.push(`${top.name} passes through every measurement (to within a millionth of the values), so these numbers do not show how large the scatter of a measurement is. If they are measurements, enter how uncertain one measurement is in step 1; until then the shares and the proposal rest on a scatter of practically zero.`)
  }
  // The leader fails the fit check outright (p under 0.01): whatever the shares say, the measurements are not evidence for it.
  const unfit = top.adequacy === 'poor'
  const check = top.pMisfit == null ? '' : `${top.misfitTest} test, ${pText(top.pMisfit)}${top.misfitDoubled ? ', doubled because two tests were made' : ''}`
  if (ranked.length === 1) {
    if (unfit) caveats.push(`${top.name} misses the measurements in a way chance rarely produces (${check}). Either it is not the right explanation, or a measurement is off, or the errors entered are too small.`)
    return { level: 'single', top: top.id, ratio: null, caveats, unfit,
      sentence: listed > 1
        ? `Only one of the ${listed} explanations in the comparison could be judged, so there is nothing to compare ${top.name} with. Step 2 says why each of the others could not.`
        : twins > 0 ? `The ${twins + 1} explanations listed are the same curve under different names, so there is nothing to compare. Add a rival that is a different equation, or let the page look for some.`
        : `Only one explanation is listed, so there is nothing to compare ${top.name} with. Add a rival, or let the page look for some.` }
  }
  const second = ranked[1]
  const ratio = top.share / Math.max(second.share, 1e-300)
  const tied = ranked.filter((r) => top.share / Math.max(r.share, 1e-300) < 3).length
  const r = ratioText(ratio)
  let level, sentence
  if (ratio < 3) {
    level = 'no-clear-difference'
    sentence = tied > 2
      ? `No clear difference: ${tied} explanations are within 3 to 1 of each other (${top.name} leads ${second.name} by ${r} to 1). These measurements cannot tell them apart.`
      : `No clear difference between ${top.name} and ${second.name} (${r} to 1). These measurements cannot tell them apart.`
  } else if (ratio < 20) {
    level = 'leaning'
    sentence = `${top.name} is ahead of ${second.name} (${r} to 1), but not decisively. One measurement in the right place could still reverse it.`
  } else if (ratio < 150) {
    level = 'strong'
    sentence = `Strong evidence for ${top.name} over ${second.name} (${r} to 1), if one of the listed explanations is right.`
  } else {
    level = 'very-strong'
    sentence = `Very strong evidence for ${top.name} over ${second.name} (${r} to 1), if one of the listed explanations is right.`
  }
  if (unfit) {
    // The ratio still ranks the listed explanations, but a headline of "very strong evidence for" a curve that misses the
    // measurements would be read as a finding. The level is kept (it describes the ratio); the sentence is not.
    sentence = ratio < 3
      ? `${top.name}, the best supported explanation, does not fit these measurements: it misses them in a way chance rarely produces. Nor do the measurements tell it apart from ${second.name} (${r} to 1).`
      : `${top.name} leads ${second.name} by ${r} to 1 among the explanations listed, but it does not fit these measurements: it misses them in a way chance rarely produces. That is not evidence that ${top.name} is right.`
    caveats.push(`The check behind that: ${check}. Either the right explanation is not on the list (try “Find rivals for me”), or a measurement is off, or the errors entered are too small.`)
  } else if (top.adequacy === 'suspect') {
    caveats.push(`${top.name} leads, but it misses the data in a way chance rarely produces (${check}). Perhaps none of the listed explanations is right.`)
  }
  return { level, sentence, ratio, top: top.id, second: second.id, tied, caveats, unfit }
}
