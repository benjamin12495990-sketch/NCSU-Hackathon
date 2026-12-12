// What the page can honestly say about one generated mix, as plain statements built only from the design result and the model's
// own metrics. Used by the evidence panel on the page and by the experiment plan, so both say the same thing. No score is invented:
// every sentence is a count, a measured value or a fact about the data.

import { FREEZE_AIR } from './otherSplits.js'

// Conditions that change real strength but are not in the model's data (the UCI set records seven amounts and the age only).
export const NOT_IN_DATA = [
  'curing temperature and humidity',
  'cement type and strength class',
  'aggregate type, size and grading',
  'mixing, compaction, and specimen shape and size',
]

const f1 = (x) => (Number.isFinite(x) ? x.toFixed(1) : '–')

// c: one row of design().top; result: the design result with the page's settings; metrics: public/model/metrics.json.
export function candidateEvidence(c, result, metrics) {
  const closeWithin = metrics?.low_confidence_distance
  const target = result.targetMPa
  const neighbours = (c.neighbours ?? []).map((n) => ({
    ...n,
    close: Number.isFinite(closeWithin) && n.distance <= closeWithin,
    reached: n.strength >= target,
  }))
  const backing = neighbours.filter((n) => n.close && n.reached).length
  const statements = [
    `Predicted, not tested: expected ${f1(c.strength)} MPa, cautious estimate ${f1(c.low)} MPa at ${result.ageDays} days.`,
    backing >= 2
      ? `${backing} of the ${neighbours.length} nearest tested mixes are close to it and reached ${target} MPa in the lab by ${result.ageDays} days or sooner.`
      : `Not backed by nearby lab results: ${backing === 0 ? 'none' : 'only 1'} of the ${neighbours.length} nearest tested mixes ${backing === 1 ? 'is' : 'are'} close to it and reached ${target} MPa by ${result.ageDays} days.`,
    `On the ingredient where it differs most, it is ${Math.round(c.gap)} kg away from the closest tested mix.`,
    'Each amount is inside the range the labs tested, one ingredient at a time; the combination can still be unlike any tested mix.',
  ]
  if (result.limits?.maxWaterBinder != null) {
    statements.push(`Water / binder ${c.waterBinder.toFixed(2)}, within the cap of ${result.limits.maxWaterBinder} set by your environment.`)
  }
  if (result.req?.freeze?.on) statements.push(FREEZE_AIR)
  statements.push(`Not in the model's data: ${NOT_IN_DATA.join('; ')}. Two batches of the same recipe can differ for these reasons.`)
  return { statements, neighbours, backing, closeWithin }
}
