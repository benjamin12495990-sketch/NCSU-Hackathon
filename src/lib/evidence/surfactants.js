// "What backs this" for one surfactant in the surfactant finder (src/components/sim/SurfactantFinder.jsx), as the props of
// EvidenceNotes. Pure functions: every sentence is built from public/pipeline/surfactants.json and the finder's own judgement of the
// row (measured or predicted, out of fold or not, inside the 90% range or not). No score is invented.
import { fmt } from '../pipeline.js'

// What SURFPRO does not record, and why two records of one surfactant can disagree.
export const SURFACTANT_MISSING = {
  items: [
    'purity and isomer mixture',
    'how the CMC was measured (surface tension, conductivity and fluorescence give different values)',
    'added salt and pH',
    'temperature, where a record does not state it',
  ],
  what: 'records of one surfactant',
}

const NAME = { pcmc: 'pCMC', tension: 'surface tension at the CMC' }
const LEAD = { pcmc: 'pCMC', tension: 'Surface tension at the CMC' } // the same names at the start of a sentence
const SHOW = {
  pcmc: (v) => (Number.isFinite(v) ? v.toFixed(2) : '–'),
  tension: (v) => (Number.isFinite(v) ? v.toFixed(1) : '–'),
}
const n = (v) => (Number.isFinite(v) ? v.toLocaleString() : '–')
const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s)
const and = (xs) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}` : xs[0] ?? '')

// One property of one record: measured (with how far its out-of-fold prediction was off, against the 90% range) or predicted
// (with its 90% range, and nothing measured to check it). `c` is { measured, predicted, oof }, as the finder reads the file.
function propertyStatement(p, c, hw, unit) {
  const show = SHOW[p]
  const u = p === 'tension' && unit ? ` ${unit}` : ''
  if (c.measured !== null) {
    const head = `${LEAD[p]} ${show(c.measured)}${u}: measured, as reported in SURFPRO.`
    if (c.predicted === null) return `${head} The file has no prediction for it.`
    const off = Math.abs(c.predicted - c.measured)
    if (!c.oof) return `${head} The prediction in the file (${show(c.predicted)}${u}) is not out of fold, so it does not test the model.`
    return `${head} Its out-of-fold prediction was ${show(c.predicted)}${u}, off by ${show(off)}: ${off <= hw ? 'within' : 'beyond'} the 90% range (±${show(hw)}${u}).`
  }
  if (c.predicted !== null) {
    return `${LEAD[p]}: not measured. Predicted ${show(c.predicted)}${u} by the model trained on all measured records (90% range ` +
      `${show(c.predicted - hw)} to ${show(c.predicted + hw)}${u}); nothing measured checks it.`
  }
  return `${LEAD[p]}: neither measured nor predicted in the file.`
}

// hit: one row of the finder's list ({ r, j }), rank: its place in the list (1 = top), total: how many rows meet the requirements,
// ask: the requirements in use, prep: the finder's prepare() of the file (rows, hw, stat, noTemp), data: surfactants.json.
export function surfactantEvidence({ hit, rank, total, ask, prep, data }) {
  const r = hit.r
  const P = data.properties
  const unit = String(P.tension.unit ?? '').trim()
  const statements = [
    propertyStatement('pcmc', r.pcmc, prep.hw.pcmc, unit),
    propertyStatement('tension', r.tension, prep.hw.tension, unit),
  ]

  // How the finder judged it against the visitor's requirements: on which value, measured or predicted.
  const judged = ['pcmc', 'tension'].filter((p) => hit.j[p]).map((p) => {
    const j = hit.j[p]
    if (j.used === 'measured') return `the measured ${NAME[p]}`
    const u = p === 'tension' && unit ? ` ${unit}` : ''
    return ask.cautious ? `the predicted ${NAME[p]} at the cautious edge of its 90% range (${SHOW[p](j.v)}${u})` : `the predicted ${NAME[p]} itself (Cautious is off)`
  })
  const typeName = ask.type !== 'any' ? `${ask.type} ` : ''
  statements.push(`Row ${n(rank)} of the ${n(total)} ${typeName}surfactants that meet your requirements, judged on ${and(judged)}.`)

  // Its type, and how much of that type was measured.
  const same = prep.rows.filter((x) => x.type === r.type)
  const mP = same.filter((x) => x.pcmc.measured !== null).length
  const mT = same.filter((x) => x.tension.measured !== null).length
  statements.push(
    `SURFPRO classes it as ${r.type}: ${n(same.length)} of the ${n(prep.rows.length)} surfactants in the file, ${n(mP)} of them with a measured ` +
    `pCMC and ${n(mT)} with a measured surface tension.`,
  )
  const others = prep.noTemp - 1
  statements.push(r.temp === null
    ? `SURFPRO gives no temperature for it${others > 0 ? ` (nor for ${n(others)} other ${others === 1 ? 'surfactant' : 'surfactants'})` : ''}, so the model was given ` +
      'the median temperature of its training records instead.'
    : `Its CMC temperature in SURFPRO is ${r.temp} °C, an input to the model.`)

  // Provenance: the model, how it was checked, the data, and when the table was exported.
  const p = data.params ?? {}
  const folds = /GroupKFold\((\d+)\)/.exec(P.pcmc.folds ?? '')?.[1]
  const st = prep.stat
  const provenance = [
    ['Model', `${cap(data.kind) ?? 'Not stated'}${Number.isFinite(p.n_estimators) ? `, ${p.n_estimators} trees of depth ${p.max_depth} per property` : ''}. ` +
      `A compact model for this finder, separate from the pipeline's network and tree models.`],
    ['Checked on', `Out of fold${folds ? `, ${folds} folds grouped by measurement reference` : ''}: a typical miss of ${fmt(P.pcmc.cv_mae)} pCMC ` +
      `(${fmt(P.pcmc.mean_baseline_mae)} for always guessing the average) and ${fmt(P.tension.cv_mae)} ${unit} (${fmt(P.tension.mean_baseline_mae)}). ` +
      `The 90% range held for ${n(st.pcmc.within)} of ${n(st.pcmc.checked)} measured pCMC values and ${n(st.tension.within)} of ` +
      `${n(st.tension.checked)} surface tensions; it was set from these same misses.`],
    ['Data', `SURFPRO, Zenodo record 15861809, CC BY 4.0. ${n(prep.rows.length)} surfactants: ${n(st.pcmc.n)} with a measured pCMC and ` +
      `${n(st.tension.n)} with a measured surface tension.`],
  ]
  if (data.generated) provenance.push(['Exported', `${data.generated}, by the pipeline's exporter, from the full SURFPRO data.`])
  return { statements, missing: SURFACTANT_MISSING, provenance }
}
