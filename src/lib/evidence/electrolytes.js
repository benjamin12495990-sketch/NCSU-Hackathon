// "What backs this" for the solid-electrolyte designer (src/components/sim/ElectrolyteDesigner.jsx): the props of the shared
// EvidenceNotes block, as plain statements built only from public/pipeline/electrolyte_model.json and what the page computed from
// it. No score is invented: every sentence is a count, a measured value or a fact about the data. Pure functions, no React.
import { fmt } from '../pipeline.js'

// Conditions that change a pellet's measured conductivity but are not in the records (they hold a composition, a source and a value).
export const MISSING = {
  items: [
    'synthesis route and sintering',
    'density and porosity of the pellet',
    'phase, grain boundaries and impurities',
    'how conductivity was measured (bulk or total, electrodes, frequency range)',
    'any temperature other than near room temperature',
  ],
  what: 'samples of one composition',
}

const NB = ' ' // keeps a number with its unit on one line
const SUP = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' }
// Conductivity 10^log S/cm as text, with the page's rounding (two figures): -2.68 -> "2.1 × 10⁻³ S/cm", -3 -> "10⁻³ S/cm".
export function sigmaText(log) {
  if (!Number.isFinite(log)) return '–'
  let e = Math.floor(log)
  let m = Number((10 ** (log - e)).toPrecision(2))
  if (m >= 10) { m = 1; e += 1 }
  if (e === 0) return `${m}${NB}S/cm`
  return `${m === 1 ? '' : `${m}${NB}×${NB}`}10${[...String(e)].map((ch) => SUP[ch]).join('')}${NB}S/cm`
}
// The share of atoms two compositions differ in, from their L1 distance (the page's "differs" column).
const share = (d) => `${Number(((d / 2) * 100).toFixed(1))}%`
const plural = (n, one, many) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`
const verb = (n, one, many) => (n === 1 ? one : many)
const factor = (log) => Number((10 ** log).toPrecision(2)).toLocaleString('en-US')
const small = (n) => ['none', 'one', 'two', 'three'][n] ?? String(n)
// "All 5 of its nearest measured compositions" or "2 of its 5 nearest measured compositions".
const closeCount = (k, n, other = '') => (k === n && n > 1 ? `All ${n} of its nearest ${other}measured compositions`
  : `${k === 0 ? 'None' : k} of its ${n} nearest ${other}measured compositions`)
// The share a neighbour differs in, said so that a neighbour just past the closeness rule never reads as exactly on it.
const shareBeside = (d, close) => (d > close && share(d) === share(close) ? `just over ${share(close)}` : share(d))

// Where a set of records comes from: "OBELiX", or "OBELiX (3) and McHaffie et al. 2025 (1)". Most records first.
function sources(rows) {
  const c = new Map()
  for (const r of rows) {
    const s = String(r?.source ?? '').trim() || 'an unrecorded source'
    c.set(s, (c.get(s) ?? 0) + 1)
  }
  const list = [...c].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
  if (list.length === 1) return list[0][0]
  const parts = list.map(([s, n]) => `${s} (${n})`)
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`
}

// How many of the nearest measured compositions are close (L1 at most `close`), and the range of their measured values.
function neighbourFacts(near, close) {
  const ys = near.map((n) => n.u.medY).sort((a, b) => a - b)
  return { nClose: near.filter((n) => n.d <= close).length, rows: near.flatMap((n) => n.u.rows), lo: ys[0], hi: ys[ys.length - 1] }
}

function neighboursMeasured(near, f) {
  if (!near.length) return null
  const range = f.lo === f.hi ? sigmaText(f.lo) : `${sigmaText(f.lo)} to ${sigmaText(f.hi)}`
  return `The ${near.length} nearest hold ${plural(f.rows.length, 'measurement', 'measurements')}, from ${sources(f.rows)}; their medians run ${f.lo === f.hi ? 'at' : 'from'} ${range}.`
}

// A new composition the page made by nudging a measured one (generate() in the page): c has pred, seed, how and near.
//   rules: { hw, target, close: CLOSE_L1, same: SAME_L1 } (log10 S/cm, and the page's L1 thresholds)
export function newEvidence(c, { hw, target, close, same }) {
  const near = c.near ?? []
  const s = c.seed
  const lo = c.pred - hw
  const t = sigmaText(target)
  const reach = lo >= target ? `even the cautious estimate reaches your target of ${t}`
    : c.pred >= target ? `the expected value reaches your target of ${t}, the cautious estimate does not`
      : `neither reaches your target of ${t}`
  const f = neighbourFacts(near, close)
  const three = near.slice(0, 3)
  const backed = three.filter((n) => n.d <= close && n.u.medY >= target).length
  const statements = [
    `Predicted, not measured: expected ${sigmaText(c.pred)}, cautious lower estimate ${sigmaText(lo)}; ${reach}.`,
    `The measured composition it was made from measured ${sigmaText(s.medY)} (${s.ys.length > 1 ? `median of ${s.ys.length} records` : 'one record'}, from ${sources(s.rows)}).`,
  ]
  if (near.length) {
    statements.push(
      `No measured composition is the same: the nearest differs in ${shareBeside(near[0].d, close)} of the atoms, and the page counts under ${share(same)} as the same composition.`,
      `${closeCount(f.nClose, near.length)} ${verb(f.nClose, 'is', 'are')} close, meaning at most ${share(close)} of the atoms differ.`,
      `Of its ${small(three.length)} nearest, ${backed === three.length && backed > 1 ? `all ${small(backed)} are` : `${small(backed)} ${verb(backed, 'is', 'are')}`} close and reached your target ` +
        'in the lab (the table\'s "Measured neighbours reach it" needs two).',
      neighboursMeasured(near, f),
    )
  }
  return statements.filter(Boolean)
}

// A measured composition (u: a group of records with the same fractions, from prepare() in the page) and its nearest other ones.
export function measuredEvidence(u, near, { hw, target, close, same }) {
  const n = u.ys.length
  // Records the source gives only as a bound ("below 1e-10 S/cm", which OBELiX writes as 1e-15): the model trains on the bound (DEC-033).
  const limits = u.rows.filter((r) => r?.censored).length
  if (limits > 0 && limits === u.rows.length) {
    const st = [
      `Not a measured value: the source reports ${limits === 1 ? 'this record' : `all ${limits} records`} only as below ${sigmaText(-10)} ` +
        `(OBELiX writes ${limits === 1 ? 'it' : 'them'} as ${sigmaText(-15)}); the model trains on that bound. ` +
        (target > -10 ? `Either way it is below your target of ${sigmaText(target)}.` : `Whether it reaches your target of ${sigmaText(target)} is not known.`),
      `${limits === 1 ? 'Its record comes' : `Its ${limits} records come`} from ${sources(u.rows)}.`,
    ]
    if (u.medOof !== null) {
      st.push(`The model's out-of-fold prediction for it is ${sigmaText(u.medOof)}, ${u.medOof <= -10 ? 'consistent with' : 'above'} that bound.`)
    }
    return st
  }
  const statements = [
    `Measured, not predicted: ${sigmaText(u.medY)}${n > 1 ? `, the median of ${n} measurements from ${sigmaText(u.ys[0])} to ${sigmaText(u.ys[n - 1])}` : ''}; ` +
      `${u.medY >= target ? 'at or above' : 'below'} your target of ${sigmaText(target)}.`,
    `${n === 1 ? 'Its record comes' : `Its ${n} records come`} from ${sources(u.rows)}.`,
  ]
  if (limits > 0) {
    statements.push(`${limits} of these ${n} records ${limits === 1 ? 'is' : 'are'} only a bound (below ${sigmaText(-10)}), counted at the bound.`)
  }
  if (u.medOof === null) {
    statements.push('The export has no out-of-fold prediction for it, so the model was not tested on it.')
  } else {
    const miss = Math.abs(u.medOof - u.medY)
    statements.push(
      `The model's out-of-fold prediction for it is ${sigmaText(u.medOof)}${u.oofVaries ? ' (median)' : ''}, ` +
        `${miss < 0.005 ? 'on the measured value' : `${fmt(miss, 3)} log units too ${u.medOof < u.medY ? 'low' : 'high'}`}; ` +
        `the measured value is ${miss <= hw ? 'inside' : 'outside'} that prediction's 90% range.`,
      u.leaky
        ? `That is not a clean test: the data writes this composition ${u.spellings.length} ways and they fell in different folds, so the trees behind it had trained on another spelling.`
        : 'That is a clean test: the trees behind it never trained on this measurement, nor on any other sharing its composition string or its paper.',
    )
  }
  if (near.length) {
    const f = neighbourFacts(near, close)
    const same0 = near.filter((x) => x.d < same).length
    statements.push(
      `${closeCount(f.nClose, near.length, 'other ')} ${verb(f.nClose, 'is', 'are')} close (at most ${share(close)} of the atoms differ)` +
        (same0 > 0 ? `; ${same0} ${verb(same0, 'is', 'are')} within ${share(same)}, which the page counts as the same composition.` : `; the nearest differs in ${shareBeside(near[0].d, close)}.`),
      neighboursMeasured(near, f),
    )
  }
  return statements.filter(Boolean).slice(0, 6)
}

// "GroupKFold(5) on ..." -> 5; null when the folds text does not say.
const foldCount = (text) => {
  const m = /GroupKFold\((\d+)\)/.exec(String(text ?? ''))
  return m ? Number(m[1]) : null
}
const NUMBER_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten']
const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1)

// Which model, how it was checked, on what data, and when the file was written. `checks`: { n, worst } from the page's own
// comparison of its tree walk with the exporter's predictions.
export function provenance(model, checks) {
  const cv = model.cv ?? {}
  const p = model.params ?? {}
  const rows = (model.records ?? []).filter((r) => Number.isFinite(r?.y))
  const k = foldCount(cv.folds)
  const folds = k === null
    ? `Cross-validated (${cv.folds ?? 'folds not recorded'}).`
    : `${capital(NUMBER_WORDS[k] ?? String(k))}-fold cross-validation that keeps measurements sharing a composition string or a paper in one fold${/added row/.test(cv.folds) ? '; added McHaffie rows join the fold of a paper they share' : ''}.`
  const out = [
    ['Model', `${capital(model.kind ?? 'gradient-boosted trees')}${Number.isFinite(p.n_estimators) ? `, ${p.n_estimators} trees of depth ${p.max_depth}` : ''}, ` +
      `on element fractions over ${model.elements?.length ?? '–'} elements only. Trained on all ${rows.length.toLocaleString('en-US')} measurements in the file: ${sources(rows)}.`],
    ['Checked on', `${folds} Out of fold, the expected value missed by ${fmt(cv.mae, 3)} log₁₀(S/cm) on average (a factor of about ${factor(cv.mae)}); ` +
      `${Number.isFinite(cv.mean_baseline_mae) ? `always guessing the average missed by ${fmt(cv.mean_baseline_mae, 3)}. ` : ''}` +
      `90% range: ±${fmt(cv.interval90_half_width, 3)} (a factor of about ${factor(cv.interval90_half_width)}).`],
    ['Data', 'OBELiX: Therrien et al., doi:10.1039/D5DD00441A, CC BY 4.0. McHaffie, Laskowski, Iton, Bienz and See, Experimental Li-Ion ' +
      'Conductivity and Crystal Structure Database and Predictions, Caltech Data (2025), doi:10.22002/23mvv-6gk43, CC0 1.0.'],
  ]
  if (model.generated) {
    const check = checks?.n > 0
      ? (checks.worst < 1e-6
        ? ` On its ${checks.n} check compositions the page's own walk of the trees matches the exporter's predictions to within ${checks.worst === 0 ? '0' : checks.worst.toExponential(1)} log units.`
        : ` Warning: on its ${checks.n} check compositions the page's predictions differ from the exporter's by up to ${checks.worst.toExponential(1)} log units.`)
      : ''
    out.push(['Exported', `Model file written ${model.generated}.${check}`])
  }
  return out
}
