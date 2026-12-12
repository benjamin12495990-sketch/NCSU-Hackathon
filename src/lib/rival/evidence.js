// How the fitted explanations stand against each other, and whether each one is adequate on its own.
//
// Shares of the evidence are Schwarz (BIC) weights: w_m proportional to exp(-BIC_m / 2). With equal prior belief in each listed
// explanation they approximate the probability of each, GIVEN that one of them is right and the scatter is Gaussian. Both are
// assumptions, so the page words its verdict by the size of the ratio (Kass and Raftery 1995) and never as a certainty.

import { chi2Sf, fSf, runsTest } from './stats.js'

export const DECIDED_SHARE = 0.95 // the planner calls a comparison "decided" when one explanation holds this share (19 to 1)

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
// known: true when data.sigma holds real standard deviations (an error column, or a noise level the person typed).
export function judge(entries, data, { known = false } = {}) {
  const n = data.y.length
  const pe = pureError(data)
  const order = data.X.map((row, i) => i).sort((i, j) => data.X[i][0] - data.X[j][0])
  const sumLogSigma = known ? data.sigma.reduce((a, s) => a + Math.log(s), 0) : 0

  const rows = entries.map(({ id, name, fit }) => {
    const row = { id, name, ok: !!fit?.ok, reason: fit?.reason ?? null, judged: false }
    if (!row.ok) return row
    const { S, p, dof } = fit
    row.p = p; row.dof = dof; row.S = S
    row.residualSd = !known && dof > 0 ? Math.sqrt(S / dof) : null // scatter around this curve (when the noise level is not given)
    if (known) {
      row.k = p
      row.logLik = -0.5 * S - sumLogSigma - 0.5 * n * Math.log(2 * Math.PI)
      row.judged = true
      if (dof >= 1) { row.reducedChi2 = S / dof; row.pMisfit = chi2Sf(S, dof); row.misfitTest = 'chi-square' }
    } else {
      row.k = p + 1
      // With the noise level fitted too, a curve through every point has no scatter left to estimate: it cannot be judged.
      if (dof >= 1 && S > 0) {
        row.logLik = -0.5 * n * (Math.log(2 * Math.PI * S / n) + 1)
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
  else if (pe.df >= 4) noise = { sd: pe.sd, source: 'repeats', df: pe.df }
  else if (ranked.length && ranked[0].residualSd > 0) noise = { sd: ranked[0].residualSd, source: 'scatter', df: ranked[0].dof, from: ranked[0].name }

  return { rows, ranked, n, pureError: pe, noise, known, verdict: verdict(ranked) }
}

const ratioText = (r) => (r >= 1000 ? 'more than 1,000' : r >= 100 ? String(Math.round(r)) : r >= 10 ? r.toFixed(0) : r.toFixed(1))

// The sentence the page is allowed to say. Levels follow Kass and Raftery (1995): a ratio under 3 is "not worth more than a bare
// mention", 3 to 20 positive, 20 to 150 strong, above 150 very strong.
export function verdict(ranked) {
  if (!ranked.length) return { level: 'none', sentence: 'No explanation could be judged yet. Add measurements, or check the equations.', ratio: null }
  const top = ranked[0]
  if (ranked.length === 1) {
    return { level: 'single', top: top.id, ratio: null,
      sentence: `Only one explanation is listed, so there is nothing to compare ${top.name} with. Add a rival, or let the page look for some.` }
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
  const caveats = []
  if (top.adequacy === 'poor' || top.adequacy === 'suspect') {
    caveats.push(`${top.name} leads, but it misses the data in a way chance rarely produces (${top.misfitTest} test, p = ${top.pMisfit < 0.001 ? 'under 0.001' : top.pMisfit.toFixed(3)}). Perhaps none of the listed explanations is right.`)
  }
  return { level, sentence, ratio, top: top.id, second: second.id, tied, caveats }
}
