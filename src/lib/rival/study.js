// The sentences the page writes about the simulation study (scripts/rival_simulation.mjs), built from its summary file so that
// the page cannot drift from the numbers. The wording follows the table in docs/AGENTS.md: "clearly better" only when the whole
// 95% interval is on one side of zero, and for each scenario only when its own interval is; "no clear difference" otherwise.

const pts = (v) => (100 * v).toFixed(0)
const pt1 = (v) => (100 * v).toFixed(1) // differences and their intervals: one decimal, so that a bound is never rounded past its value
const iv = (p) => `${pt1(p.diff)} percentage points [${pt1(p.lo)}, ${pt1(p.hi)}]`

// summary: a summary file of the study. The page passes research/rival_models/after_endsfirst/simulation_summary.json, the study's
// fourth run, on the code the page ships (the first run is in the folder above it, the second and third in after_review/ and
// after_units/; research/rival_models/README.md compares them). posthoc: a summary that carries the check added after the first results were seen (the same file), or null.
// fair: the summary of the second study, fixed in advance (research/rival_models/interior/, PREREGISTRATION.md), or null.
export function studyText(summary, posthoc = null, fair = null) {
  const p = summary.pooled['designed-minus-even-after-2']
  const N = p.perScenario.length, K = p.perScenario.filter((q) => q.lo > 0).length
  const setting = `In simulation (${N} sets of rival laws with the true one listed, ${summary.scenarios[0]?.runs ?? '?'} runs each), `
  const what = `after two added measurements the true law held at least 95% of the evidence in ${iv(p)} more of the runs`
  let head
  const even = 'evenly spaced ones taken in a random order' // the study's baseline; the ends-first baseline comes next
  if (p.lo > 0 && K === N) head = `${setting}the proposed measurements were clearly better than ${even}, in each of the ${N} scenarios: ${what}.`
  else if (p.lo > 0) head = `${setting}pooled over the scenarios the proposed measurements were clearly better than ${even}: ${what}. One scenario at a time they were clearly better in ${K} of ${N}.`
  else if (p.hi < 0) head = `${setting}the proposed measurements were clearly worse than ${even}: ${what}.`
  else head = `${setting}there was no clear difference between the proposed measurements and ${even}: ${what}.`

  const p4 = summary.pooled['designed-minus-even-after-4'], pr = summary.pooled['designed-minus-random-after-2']
  let more = ''
  // The baseline a person who knows the system might use: both ends of the range first. It was added after the other results were
  // seen, so it is post-hoc, and the wording follows its own interval, pooled and one scenario at a time.
  const pe = summary.pooled['designed-minus-ends-after-2']
  if (pe) {
    const NE = pe.perScenario.length, better = pe.perScenario.filter((q) => q.lo > 0).length, worse = pe.perScenario.filter((q) => q.hi < 0).length
    const base = 'a baseline that measured both ends of the range first (added after the results above were seen: post-hoc)'
    const per = pe.lo > 0 && better === NE ? `, in each of the ${NE} scenarios`
      : `; one scenario at a time clearly better in ${better} of ${NE}${worse ? ` and clearly worse in ${worse} of ${NE}` : ''}`
    const verdict = pe.lo > 0 ? 'clearly better' : pe.hi < 0 ? 'clearly worse' : 'not clearly different'
    more += ` Against ${base}, the proposed measurements were ${verdict} pooled after two added measurements: the difference was ${iv(pe)}${per}.`
    if (Math.abs(pe.diff) < Math.abs(p.diff) / 2) more += ' So most of the gain over evenly spaced points in a random order is the value of measuring the two ends of the range, which a person can do without the page.'
  }
  if (p4) more += ` After four added measurements the difference was ${iv(p4)}${Math.abs(p4.diff) < 0.05 ? ': four evenly spaced points, ends included, nearly catch up' : ''}.`
  if (pr) more += ` Against points drawn at random the difference after two was ${iv(pr)}.`
  const fq = fair?.pooled['designed-minus-gap-after-3']
  if (fq) {
    // The second study, fixed in advance: set-ups where both ends of the range were already measured (the only ones that passed the
    // screen for "the ends are not the obvious choice"; none that began at one end did), against the largest-gap rule.
    const NF = fq.perScenario.length, bf = fq.perScenario.filter((q) => q.lo > 0).length, wf = fq.perScenario.filter((q) => q.hi < 0).length
    const verdict = fq.lo > 0 ? 'clearly better' : fq.hi < 0 ? 'clearly worse' : 'not clearly different'
    const size = fq.lo > 0 ? (fq.lo >= fair.practical ? `, by at least the ${pts(fair.practical)} points set in advance as worth following` : `, but by less than the ${pts(fair.practical)} points set in advance as worth following`) : ''
    more += ` A second test, fixed in advance, used ${NF} set-ups where both ends of the range were already measured, so the ends were not the obvious next choice (the only kind that passed a screen made for that; none that began at one end did). Against a rule that measures the point farthest from every measurement so far, the proposed measurements were ${verdict} pooled after three added measurements: the difference was ${iv(fq)}${size}; one scenario at a time clearly better in ${bf} of ${NF}${wf ? ` and clearly worse in ${wf} of ${NF}` : ''}.`
  }
  const cal = summary.scenarios.filter((q) => !q.misspecified && q.calibration).map((q) => q.calibration.happened - q.calibration.stated)
  if (cal.length) more += ` The stated chance that one measurement decides differed from what happened by ${pts(Math.min(...cal))} to ${pts(Math.max(...cal))} points (positive: it understated); the true law was fixed in each scenario, so this is not a proper test of that number.`

  const un = summary.scenarios.find((q) => q.misspecified)
  if (un) more += ` When the true law was not listed, one of the wrong laws reached 95% in ${pts(un.after[1].designed.wrong)}% of runs after one proposed measurement; the check for a pattern in the misses flagged it in ${pts(un.after[1].designed.leaderFlagged)}% of runs at that point and in ${pts(un.after[4].designed.leaderFlagged)}% after four.`
  const hit = posthoc?.scenarios.find((q) => q.misspecified)?.surprise
  if (hit) {
    const falseAlarm = Math.max(...posthoc.scenarios.filter((q) => !q.misspecified && q.surprise).map((q) => q.surprise.designed.any))
    more += ` A check added after those results were seen (post-hoc), which flags a result outside the 99% range of every listed explanation, fired on the first proposed measurement in ${pts(hit.designed.first)}% of those runs and on at least one of four in ${pts(hit.designed.any)}%; with the true law listed it fired in at most ${pts(falseAlarm)}% of runs${hit.designed.any <= falseAlarm ? ', so in this scenario it did not help' : ''}.`
  }
  return `${head}${more} These are simulated measurements with a known law and bell-shaped scatter; no comparison on laboratory data has been made.`
}
