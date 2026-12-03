// "What backs this" for the corrosion designer (src/components/sim/CorrosionDesigner.jsx): the props of the shared EvidenceNotes
// block, as plain statements built only from public/pipeline/corrosion_model.json and what the page computed from it. No score is
// invented: every sentence is a count, a measured value or a fact about the data. Pure functions, no React. Numbers are printed
// with the page's own formatters (passed in as `say`), so a rate reads the same here as in the panel above.
import { fmt } from '../pipeline.js'

// Conditions that change a real corrosion rate and that the records do not hold in a form the model can use. (Exposure time is
// an input where a record gives it, but nearly half of the records do not, and a test length is not a service life.)
export const MISSING = {
  items: [
    'exposure time, where a record gives none (and a test\'s length is not a service life)',
    'flow, agitation and aeration',
    'heat treatment, surface finish and welding (in the records only as free text, which the model does not use)',
    'local attack such as pitting or crevice corrosion (a uniform rate says nothing about it)',
    'how the rate was measured',
  ],
  what: 'records of one material and environment',
}

const NB = '\u00a0'
const plural = (n, one, many) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`
const verb = (n, one, many) => (n === 1 ? one : many)
const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1)
const NUMBER_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten']

// The selected row of the ranked table, as the page's Detail panel has it.
//   item     { row: { mats, pred, st }, j: judge(row, limit, hw), lead: the material named in the panel }
//   env      the environment of the result (prepare() in corrosionInputs.js); ask: the conditions asked for
//   extra    a condition asked for is outside this environment's records
//   ordered  orderRecords() of the material's records here (null when it has none); context: the panel's "what else the data holds"
//   say      { rate(log): a predicted rate beside the limit, measured(log): a measured rate, where(record): its conditions, limit: text }
export function corrosionEvidence({ item, env, ask, hw, extra, ordered, context, say: given }) {
  // A number and its unit stay on one line.
  const say = { ...given, limit: String(given.limit).replace(/ (?=mm\/yr$)/, NB) }
  const { row, j } = item
  const mat = item.lead
  const folded = row.mats.length > 1
  const verdict = j.cautious ? `even the cautious estimate is within your limit of ${say.limit}`
    : j.expected ? `the prediction is within your limit of ${say.limit}, the cautious estimate is not`
      : `the prediction is above your limit of ${say.limit}`
  const statements = [
    `${row.st ? 'Predicted' : 'Predicted, not measured'}: ${say.rate(row.pred)}${NB}mm/yr in ${env.name}, cautious upper estimate ` +
      `${say.rate(row.pred + hw)}${NB}mm/yr; ${verdict}.`,
  ]
  if (row.st && ordered) {
    const st = row.st
    const recs = ordered.list
    const refs = new Set(recs.map((r) => r.ref).filter(Boolean)).size
    const span = st.n === 1 ? say.measured(st.min) : `${say.measured(st.min)} to ${say.measured(st.max)}`
    statements.push(
      `Measured here: CORR-DATA holds ${plural(st.n, 'rate', 'rates')} of ${mat.name} in ${env.name}, ${span}${NB}mm/yr` +
        `${refs > 0 ? `, from ${plural(refs, 'reference', 'references')}` : ''}; ` +
        `${j.within === j.n ? (j.n === 1 ? 'it is within your limit' : 'all are within your limit') : `${j.n - j.within} of ${j.n} ${verb(j.n - j.within, 'is', 'are')} above your limit`}.`,
    )
    const first = recs[0]
    const told = !!first && ((ask.conc !== null && first.conc !== null) || (ask.temp !== null && first.temp !== null) || (ask.hours !== null && first.hours !== null))
    if (ordered.closest && told && st.n > 1) {
      statements.push(`The record closest to your conditions measured ${say.measured(first.y)}${NB}mm/yr at ${say.where(first)}${first.ref ? ` (CORR-DATA reference ${first.ref})` : ''}.`)
    }
    const inside = st.ys.filter((y) => Math.abs(y - row.pred) <= hw).length
    statements.push(
      `${st.n === 1 ? `Its measured rate lies ${inside ? 'inside' : 'outside'}` : inside === st.n ? `All ${st.n} measured rates lie inside` : `${inside} of these ${st.n} measured rates lie inside`} the prediction's 90% range. ` +
        `The model was trained on ${st.n === 1 ? 'that record' : 'these records'}, so this is not a test of it.`,
    )
  } else if (context) {
    const them = folded ? `these ${row.mats.length} materials` : mat.name
    statements.push(
      `Nothing measured stands behind it: CORR-DATA holds no rate of ${them} in ${env.name}` +
        (context.total > 0
          ? `; the model saw ${folded ? 'them' : 'it'} only in ${plural(context.elsewhere.length, 'other environment', 'other environments')} (${plural(context.total, 'record', 'records')}).`
          : '.'),
      context.ys.length > 0
        ? `${capital(plural(context.ys.length, 'measured rate', 'measured rates'))} here ${verb(context.ys.length, 'comes', 'come')} from ` +
          `${plural(context.materials, 'other material', 'other materials')} of ${context.family}: ` +
          `${context.ys.length === 1 ? say.measured(context.ys[0]) : `${say.measured(context.ys[0])} to ${say.measured(context.ys[context.ys.length - 1])}`}${NB}mm/yr, ` +
          `${context.within} of ${context.ys.length} within your limit.`
        : `No other material of ${context.family} has a record here either.`,
    )
  }
  const pooled = `${env.name}, which it pools with the other rare environments`
  const matText = `no input of its own for this material (it is predicted from its ${mat.ownFamily ? 'class and family' : 'class, its family being rare'})`
  statements.push(folded
    ? `The model gives these ${row.mats.length} materials the same inputs (none has one of its own), so it cannot tell them apart; ` +
      `${env.own ? `it has an input of its own for ${env.name}` : `it has none for ${pooled}`}.`
    : mat.own
      ? `The model has an input of its own for ${mat.name}${env.own ? ` and one for ${env.name}` : `, but none for ${pooled}`}.`
      : `The model has ${matText}${env.own ? `, but has one for ${env.name}` : `, nor one for ${pooled}`}.`)
  if (extra) {
    statements.push('A condition you typed is outside this environment\'s records, so the prediction is extrapolated and its 90% range was never checked there.')
  }
  return statements.slice(0, 6)
}

// Which model, how it was checked, on what data, and when the file was written. `prep`: prepare() in corrosionInputs.js, for the
// counts of materials and environments and the page's own comparison of its tree walk with the exporter's predictions.
export function provenance(model, prep) {
  const cv = model.cv ?? {}
  const p = model.params ?? {}
  const m = /GroupKFold\((\d+)\)/.exec(String(cv.folds ?? ''))
  const k = m ? Number(m[1]) : null
  const folds = k === null
    ? `Cross-validated (${cv.folds ?? 'folds not recorded'}).`
    : `${capital(NUMBER_WORDS[k] ?? String(k))}-fold cross-validation${/Reference/.test(cv.folds) ? ` that keeps all rates from one CORR-DATA reference in one fold${/identical record/.test(cv.folds) ? ', and references that repeat one another\'s rows together' : ''}` : ''}.`
  const out = [
    ['Model', `${capital(model.kind ?? 'gradient-boosted trees')}${Number.isFinite(p.n_estimators) ? `, ${p.n_estimators} trees of depth ${p.max_depth}` : ''}, ` +
      'on material, environment, concentration, temperature and test length. ' +
      `Trained on all ${prep.nRecords.toLocaleString('en-US')} measured rates in the file (${prep.materials.length} materials, ${prep.environments.length} environments); ` +
      `inputs of their own for ${prep.nOwnMaterials} materials and ${prep.nOwnEnvironments} environments, the rest pooled.`],
    ['Checked on', `${folds} Out of fold, the prediction missed by ${fmt(cv.mae)} log₁₀(mm/yr) on average (a factor of about ${fmt(10 ** cv.mae, 2)}); ` +
      `${Number.isFinite(cv.mean_baseline_mae) ? `always guessing the average missed by ${fmt(cv.mean_baseline_mae)}. ` : ''}` +
      `90% range: ±${fmt(cv.interval90_half_width)} (a factor of about ${fmt(10 ** cv.interval90_half_width, 2)}).`],
    ['Data', 'NIST CORR-DATA (NIST Standard Reference Data), used under the NIST open data terms. Each measured rate keeps its CORR-DATA reference number.'],
  ]
  if (model.generated) {
    const check = prep.nChecks > 0
      ? (prep.checkWorst < 1e-6
        ? ` On its ${prep.nChecks} check rows the page's own walk of the trees matches the exporter's predictions to within ${prep.checkWorst === 0 ? '0' : prep.checkWorst.toExponential(1)} log units.`
        : ` Warning: on its ${prep.nChecks} check rows the page's predictions differ from the exporter's by up to ${prep.checkWorst.toExponential(1)} log units.`)
      : ''
    out.push(['Exported', `Model file written ${model.generated}.${check}`])
  }
  return out
}
