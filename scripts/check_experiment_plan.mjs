// Checks the experiment-plan export (src/lib/experimentPlan.js) on a made-up design result: every number is copied, not recomputed;
// predictions and measurements are labelled; the lab's fields are empty; the CSV has one row per candidate and cannot inject a formula.
//   npm run plan-check
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { makeExperimentPlan, planToCsv, planFileName, PLAN_FORMAT } from '../src/lib/experimentPlan.js'

const ingredients = ['cement', 'slag', 'flyash', 'water', 'superplasticizer', 'coarse', 'fine']
const neighbour = (strength, distance) => ({ mix: [300, 0, 0, 180, 5, 1000, 800], age: 28, strength, distance })
const result = {
  targetMPa: 40, ageDays: 28, asked: 35, cautious: true, onlySupported: false, allowSlag: true, allowFlyAsh: false, seed: 20261120, source: 'client',
  objective: 'strength',   // the page's ranking of OTHER materials; the mixes are always ranked by CO2, so it must not reach the plan
  req: { exposure: 'C1' }, limits: { maxWaterBinder: 0.5, minStrengthMPa: 40 },
  stats: { generated: 1000, removedKnown: 10, overWaterLimit: 3, meetTarget: 50, hiddenUnsupported: 0 },
  baseline: { name: 'B-1', mix: [350, 0, 0, 175, 6, 1000, 780], co2: 320.44, age: 28, strength: 41.26 },
  top: [
    { name: 'C-1', mix: [210.04, 120, 60, 160, 7.5, 980, 800], strength: 44.449, low: 40.21, gap: 12.34, co2: 201.96, waterBinder: 160 / 390.04,
      vsBaseline: 201.96 / 320.44 - 1, supported: true, neighbours: [neighbour(45.1, 0.12), neighbour(42, 0.2), neighbour(38.2, 0.31)] },
    { name: '=SUM(A1)', mix: [230, 100, 40, 165, 6, 990, 810], strength: 43, low: 40, gap: 30, co2: 215, waterBinder: 0.446, vsBaseline: null,
      supported: false, neighbours: [] },
  ],
}
const metrics = { dataset: 'UCI Concrete Compressive Strength (Yeh, 1998)', trained_at: '2026-11-21T00:16:49+00:00', model: 'GBR', lower_model: 'GBR q10',
  split: 'by mix', test_rows: 219, test_mixes: 62, test_mae_MPa: 3.29, lower_estimate_coverage: 0.877, low_confidence_distance: 0.25 }
const fingerprints = { 'model.json': 'a'.repeat(64), 'model_low.json': 'b'.repeat(64) }
const plan = makeExperimentPlan(result, { ingredients, metrics, fingerprints, createdAt: '2026-11-28T12:00:00.000Z' })

assert.equal(plan.format, PLAN_FORMAT)
assert.equal(plan.candidates.length, 2)
const c = plan.candidates[0]
assert.deepEqual(Object.keys(c.recipe), ingredients)
assert.deepEqual(c.recipe.cement, { amount: 210, unit: 'kg/m3' })
assert.equal(c.predicted.expected_strength_mpa, 44.4)            // copied and rounded, never recomputed
assert.equal(c.predicted.cautious_lower_estimate_mpa, 40.2)
assert.equal(c.estimated_embodied_co2e.vs_best_measured_mix_percent, -37)
assert.equal(c.support.neighbours_passed, true)
assert.equal(c.support.nearest_measured_mixes.length, 3)
assert.match(c.status, /prediction/)
assert.ok(Object.entries(c.lab_record).every(([k, v]) => (k === 'batched_amounts_kg_m3' ? Object.values(v).every((x) => x === null) : v === null)),
  'the lab fields start empty')
assert.deepEqual(Object.keys(c.lab_record.batched_amounts_kg_m3), ingredients, 'the lab records what was actually batched, per ingredient')
assert.match(c.recipe_is, /intended/)
assert.match(c.evidence[0], /^Predicted, not tested/)
assert.ok(c.evidence.some((x) => x.startsWith('2 of the 3 nearest tested mixes')), 'the evidence agrees with the neighbour check')
assert.ok(plan.candidates[1].evidence.some((x) => x.startsWith('Not backed')), 'an unbacked candidate says so')
assert.ok(c.evidence.some((x) => x.includes('curing temperature')), 'it says what the data does not record')
assert.ok(c.evidence.some((x) => x.includes('within the cap of 0.5')), 'it names the environment cap when there is one')
assert.notEqual(plan.candidates[0].lab_record, plan.candidates[1].lab_record, 'each candidate has its own lab record')
assert.match(plan.best_measured_comparison.status, /measured/)
assert.equal(plan.decision.requested_strength_mpa, 35)
assert.equal(plan.decision.design_strength_mpa, 40)
assert.equal(plan.decision.candidates_ranked_by, 'lowest estimated embodied CO2e first')
assert.ok(!('objective' in plan.decision), 'the ranking of other materials is not the ranking of these mixes')
assert.deepEqual([plan.decision.slag_allowed, plan.decision.fly_ash_allowed, plan.decision.random_seed], [true, false, 20261120])
assert.equal(plan.created_at, '2026-11-28T12:00:00.000Z')
assert.equal(plan.model.file_sha256, fingerprints)
assert.equal(plan.model.release_id, null)
assert.equal(plan.model.held_out_test.share_of_results_at_or_above_the_cautious_estimate, 0.877)
assert.ok(plan.how_to_read_the_uncertainty.some((s) => s.includes('88 in 100')))
assert.ok(plan.how_to_read_the_uncertainty.some((s) => s.includes('not the chance')))
assert.equal(makeExperimentPlan({ ...result, source: 'server' }, { ingredients, metrics, fingerprints }).model.file_sha256, null)
assert.equal(makeExperimentPlan(result, { ingredients, metrics, fingerprints: { 'model.json': null, 'model_low.json': null } }).model.file_sha256, null,
  'a browser that cannot hash gives one plain null')
assert.match(makeExperimentPlan(result, { ingredients, metrics, createdAt: undefined }).created_at, /^\d{4}-\d\d-\d\dT/)   // an older result without a time still gets one
assert.equal(makeExperimentPlan({ ...result, baseline: null, top: [] }, { ingredients }).candidates.length, 0)   // nothing found: still a valid plan
assert.equal(JSON.parse(JSON.stringify(plan)).candidates[1].estimated_embodied_co2e.vs_best_measured_mix_percent, null)

const csv = planToCsv(plan)
const lines = csv.trimEnd().split('\r\n')
assert.equal(lines.length, 1 + 2 + 1, 'header, two candidates, the measured comparison')
const cols = lines[0].split(',').length
assert.equal(cols, 3 + ingredients.length + 10 + 8 + ingredients.length, 'three labels, the recipe, ten plan columns, the lab columns with the batched amounts')
assert.ok(lines[0].includes('batched cement (kg/m3)') && lines[0].includes('curing temperature (C)'))
assert.ok(lines.every((l) => l.split(',').length === cols), 'every row has the same number of columns')
assert.ok(lines[0].includes('measured strength (MPa)') && lines[0].includes('cement (kg/m3)'))
assert.ok(lines[1].endsWith('2026-11-28T12:00:00.000Z' + ','.repeat(8 + ingredients.length)), 'a candidate row ends with the plan time and empty lab columns')
assert.ok(lines[1].includes(',40,28,cautious,44.4,40.2,'), 'the sheet says which estimate was held to the design strength')
assert.ok(planToCsv(makeExperimentPlan({ ...result, cautious: false }, { ingredients, metrics })).split('\r\n')[1].includes(',40,28,expected,'))
assert.ok(lines[3].includes('2026-11-28T12:00:00.000Z'), 'the measured comparison row carries the same plan time')
assert.ok(lines[2].includes("'=SUM(A1)"), 'a name that looks like a formula is written as text')
assert.ok(lines[3].includes('measured (dataset)') && lines[3].includes('41.3'))
assert.equal(planFileName(plan, 'csv'), 'experiment-plan-2026-11-28T12-00-00Z.csv')
// The byte-order mark must be written as an escape: a literal one is invisible and an editor can strip it without anyone noticing.
const source = readFileSync(new URL('../src/lib/experimentPlan.js', import.meta.url), 'utf8')
assert.ok(!source.includes('\uFEFF') && source.includes("'\\uFEFF' + planToCsv"), 'the byte-order mark is an escape in the source')
console.log(`experiment plan: ${plan.candidates.length} candidates, ${cols} CSV columns, all checks passed`)
