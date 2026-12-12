// The experiment plan a researcher takes to the lab: the ranked candidates of one design run, with what the model said about each,
// the measured mixes it leans on, and blank fields for what the lab finds. Two forms: a JSON record (everything, for the project's
// files) and a CSV sheet (one row per candidate, opens in a spreadsheet, with empty columns to fill in at the bench).
//
// Nothing here is computed again: every number is copied from the design result the page already shows (src/lib/design.js) and from
// the model's own test metrics (public/model/metrics.json). The plan is made in the browser and saved as a file; it is sent nowhere.

import { candidateEvidence } from './evidence.js'
import { OTHER_SPLITS } from './otherSplits.js'

export const PLAN_FORMAT = 'formulation-designer-experiment-plan'
// 2: each candidate carries the page's evidence statements, and the lab record has the batched amounts and the curing temperature.
export const PLAN_VERSION = 2

// What the lab writes down for each mix. Empty in a new plan. The recipe above it is what was INTENDED; batched_amounts_kg_m3 is
// what actually went into the mixer, which is what a measurement must be compared with.
const labRecord = (ingredients) => ({ batch_date: null, batched_amounts_kg_m3: Object.fromEntries(ingredients.map((i) => [i, null])),
  specimen_shape_and_size: null, curing: null, curing_temperature_c: null, slump_mm: null, test_age_days: null, measured_strength_mpa: null, notes: null })

const num = (x, digits) => (typeof x === 'number' && Number.isFinite(x) ? Number(x.toFixed(digits)) : null)

function recipeRecord(mix, ingredients) {
  return Object.fromEntries(ingredients.map((ingredient, i) => [ingredient, { amount: num(mix[i], 1), unit: 'kg/m3' }]))
}

function candidateRecord(c, rank, ingredients, result, metrics) {
  return {
    rank,
    name: c.name,
    status: 'proposed experiment: a prediction, not a tested mix',
    recipe_is: 'the intended amounts; record what was actually batched in lab_record.batched_amounts_kg_m3',
    recipe: recipeRecord(c.mix, ingredients),
    water_binder_ratio: num(c.waterBinder, 3),
    predicted: { expected_strength_mpa: num(c.strength, 1), cautious_lower_estimate_mpa: num(c.low, 1) },
    estimated_embodied_co2e: { amount: num(c.co2, 1), unit: 'kg CO2e/m3',
      vs_best_measured_mix_percent: c.vsBaseline == null ? null : num(c.vsBaseline * 100, 1) },
    support: {
      neighbours_passed: Boolean(c.supported),
      largest_single_ingredient_difference_from_a_tested_mix_kg: num(c.gap, 1),
      nearest_measured_mixes: (c.neighbours ?? []).map((n) => ({
        distance: num(n.distance, 3), measured_strength_mpa: num(n.strength, 1), measured_at_age_days: n.age,
        recipe: recipeRecord(n.mix, ingredients),
      })),
    },
    evidence: candidateEvidence(c, result, metrics).statements,
    lab_record: labRecord(ingredients),
  }
}

// result: what design() returned plus the page's settings (src/App.jsx). ctx: { ingredients, metrics, fingerprints, createdAt }.
export function makeExperimentPlan(result, ctx) {
  const { ingredients, metrics = {}, fingerprints = null } = ctx
  const createdAt = ctx.createdAt ?? new Date().toISOString()
  const cover = metrics.lower_estimate_coverage
  const known = fingerprints && Object.values(fingerprints).some(Boolean) ? fingerprints : null
  return {
    format: PLAN_FORMAT,
    format_version: PLAN_VERSION,
    created_at: createdAt,
    status: 'Proposed experiments. Every candidate is an untested prediction; only the mixes marked measured were made in a lab.',
    model: {
      dataset: metrics.dataset ?? null,
      trained_at: metrics.trained_at ?? null,
      expected_strength_model: metrics.model ?? null,
      cautious_lower_estimate_model: metrics.lower_model ?? null,
      split: metrics.split ?? null,
      // SHA-256 of the two model files this page loaded, so a plan can be tied to the exact models that made it.
      // null when the browser could not compute it (the page was not opened from localhost or https), and for a list
      // made on the server, which runs its own copy of the models.
      file_sha256: result.source === 'server' ? null : known,
      release_id: null,
      release_note: 'These models ship with the app and have no reviewed release id yet (docs/MODEL_RELEASE_CONTRACT.md).',
      held_out_test: {
        results: metrics.test_rows ?? null, mixes: metrics.test_mixes ?? null,
        expected_strength_mean_error_mpa: metrics.test_mae_MPa ?? null,
        share_of_results_at_or_above_the_cautious_estimate: cover ?? null,
        share_aimed_for: 0.9,
        // The figures above come from one split by mix; the same model on eight other splits (research/nn_vs_trees.json).
        other_splits: { count: OTHER_SPLITS.n, mean_error_mpa: OTHER_SPLITS.mean, min_mean_error_mpa: OTHER_SPLITS.min, max_mean_error_mpa: OTHER_SPLITS.max },
      },
    },
    decision: {
      target_property: 'compressive strength',
      requested_strength_mpa: result.asked ?? null,
      design_strength_mpa: result.targetMPa,
      age_days: result.ageDays,
      cautious_estimate_must_reach_the_target: result.cautious ?? null,
      nearby_lab_results_required: result.onlySupported ?? null,
      slag_allowed: result.allowSlag ?? null,
      fly_ash_allowed: result.allowFlyAsh ?? null,
      environment: result.req ?? null,
      environment_limits: result.limits ?? null,
      candidates_ranked_by: 'lowest estimated embodied CO2e first',
      generated: result.source === 'server' ? 'on the server' : 'in this browser',
      // The search is seeded: the same settings, seed and models give the same list again.
      random_seed: result.seed ?? null,
      search: result.stats ?? null,
    },
    how_to_read_the_uncertainty: [
      'The cautious estimate is a separate model trained to sit below 9 lab results in 10.',
      cover == null ? 'Its measured share on held-out mixes is not available in this app.'
        : `On the held-out mixes it sat below ${Math.round(cover * 100)} in 100, an average over past mixes of every kind.`,
      'That share is not the chance that one candidate here passes. The search picks low-CO2 mixes, where the models may miss more often.',
      '"Neighbours passed" means at least 2 of the 3 nearest tested mixes are close and reached the design strength at this age or younger.',
    ],
    best_measured_comparison: result.baseline ? {
      status: 'measured in a lab (a mix in the dataset)',
      name: result.baseline.name,
      recipe: recipeRecord(result.baseline.mix, ingredients),
      measured_strength_mpa: num(result.baseline.strength, 1),
      measured_at_age_days: result.baseline.age,
      estimated_embodied_co2e: { amount: num(result.baseline.co2, 1), unit: 'kg CO2e/m3' },
    } : null,
    co2_note: 'CO2 totals use one fixed factor per ingredient, shown in the app. A plant\'s own supplier values will differ.',
    candidates: (result.top ?? []).map((c, i) => candidateRecord(c, i + 1, ingredients, result, metrics)),
    lab_note: 'Record the batch and test conditions for every mix (lab_record) before comparing measurements with these predictions.',
  }
}

const csvCell = (v) => {
  if (v === null || v === undefined) return ''
  let s = String(v)
  if (/^[=+\-@\t\r]/.test(s) && typeof v !== 'number') s = `'${s}`   // a text cell must never be read as a spreadsheet formula
  return /[",\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s
}

// One row per candidate, then the best measured mix for comparison. The last columns are empty: they are the lab's.
export function planToCsv(plan) {
  const ing = plan.candidates[0] ? Object.keys(plan.candidates[0].recipe) : plan.best_measured_comparison ? Object.keys(plan.best_measured_comparison.recipe) : []
  // No header holds a comma, so a plain split on commas reads the first line.
  const head = ['rank', 'mix', 'kind', ...ing.map((i) => `${i} (kg/m3)`), 'water / binder', 'design strength (MPa)', 'age (days)',
    'estimate held to the design strength', 'predicted expected strength (MPa)', 'predicted cautious estimate (MPa)', 'estimated CO2e (kg/m3)',
    'neighbours passed', 'nearest measured strengths (MPa; this age or younger)', 'plan created (UTC)',
    'batch date', ...ing.map((i) => `batched ${i} (kg/m3)`), 'specimen shape and size', 'curing', 'curing temperature (C)', 'slump (mm)',
    'test age (days)', 'measured strength (MPa)', 'notes']
  const lab = 8 + ing.length   // the lab's columns (batch date, the batched amounts and seven more), all empty for a proposed mix
  const d = plan.decision
  const held = d.cautious_estimate_must_reach_the_target === false ? 'expected' : d.cautious_estimate_must_reach_the_target === true ? 'cautious' : ''
  const rows = plan.candidates.map((c) => [c.rank, c.name, 'prediction', ...ing.map((i) => c.recipe[i].amount), c.water_binder_ratio,
    d.design_strength_mpa, d.age_days, held, c.predicted.expected_strength_mpa, c.predicted.cautious_lower_estimate_mpa, c.estimated_embodied_co2e.amount,
    c.support.neighbours_passed ? 'yes' : 'no', c.support.nearest_measured_mixes.map((n) => n.measured_strength_mpa).join(' / '), plan.created_at,
    ...Array(lab).fill('')])
  const b = plan.best_measured_comparison
  if (b) {
    rows.push(['', b.name, 'measured (dataset)', ...ing.map((i) => b.recipe[i].amount), '', d.design_strength_mpa, d.age_days, '', '', '',
      b.estimated_embodied_co2e.amount, '', '', plan.created_at, ...Array(lab - 3).fill(''), b.measured_at_age_days, b.measured_strength_mpa,
      'lab result already in the dataset'])
  }
  return [head, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n'
}

export const planFileName = (plan, ext) => `experiment-plan-${plan.created_at.replaceAll(':', '-').replace(/\.\d+Z$/, 'Z')}.${ext}`

function saveText(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 10000)   // not at once: some browsers cancel a download whose address is withdrawn early
}

export function downloadExperimentPlan(result, ctx, kind = 'json') {
  const plan = makeExperimentPlan(result, ctx)
  if (kind === 'csv') saveText(planFileName(plan, 'csv'), '\uFEFF' + planToCsv(plan), 'text/csv;charset=utf-8')   // BOM: Excel reads UTF-8
  else saveText(planFileName(plan, 'json'), JSON.stringify(plan, null, 2) + '\n', 'application/json')
  return plan
}
