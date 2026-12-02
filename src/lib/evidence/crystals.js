import { fmt } from '../pipeline.js'
import { FEATURES, NOUN, heldOutText, missingFor, sourceFor } from './results.js'

// "What backs this" for the crystal selected in the crystal finder (CrystalFinder.jsx). Built only from the crystal tasks of
// index.json and their rows files (crystal_<target>.json), as prepared by src/components/sim/crystalScreen.js: every label is a
// DFT calculation in JARVIS-DFT, every crystal comes from a chemical system held out of training, and "recommended" is the
// registry's model for each property (the blend where the export recommends none). No score is invented.

const isNum = (v) => typeof v === 'number' && Number.isFinite(v)
const lower = (s) => s.charAt(0).toLowerCase() + s.slice(1)
const verb = (n, one, many) => (n === 1 ? one : many)
const list = (items, last = 'and') => (items.length > 1 ? `${items.slice(0, -1).join(', ')} ${last} ${items[items.length - 1]}` : items[0] ?? '')
const uniq = (xs) => [...new Set(xs.filter((x) => x !== null && x !== undefined && x !== ''))]
const pct = (c) => (isNum(c) ? `${fmt(c * 100, 3)}%` : '–')

// A value of the rows files in the units people read (the moduli are log10 GPa in the files), as the finder shows it.
const shown = (p, v) => (isNum(v) ? fmt(p.convert ? 10 ** v : v, 3) : '–')
const withUnit = (p, text) => (p.unit ? `${text} ${p.unit}` : text)
const SHORT = { network: 'network average', trees: 'strongest trees', blend: 'blend' }
// The DFT functional named in the export's unit text of a property.
const functional = (p) => /TBmBJ/i.exec(p.unitText ?? '')?.[0] ?? /OptB88vdW/i.exec(p.unitText ?? '')?.[0] ?? null

export const CRYSTAL_MISSING = missingFor('crystals')

// crystal: one crystal of prepare().crystals ({jid, formula, system, v: {property: {y, network, trees, blend}}}); props: prepare().props;
// crystals: every crystal of the export (for the ones with the same formula); focus: the properties the visitor set a limit on;
// generated: when the export was written (index.json).
export function crystalEvidence({ crystal, props, crystals = [], focus = [], rehearsal = false, generated = null }) {
  const have = props.filter((p) => crystal.v[p.key])
  const lacking = props.filter((p) => !crystal.v[p.key])
  const n = have.length
  const fs = uniq(have.map(functional))
  const statements = []

  statements.push(
    `DFT-calculated, never measured: ${n === 1 ? 'its one value here is a JARVIS-DFT calculation' : n === 2 ? 'both its values here are JARVIS-DFT calculations' : `all ${n} of its values here are JARVIS-DFT calculations`}`
    + `${fs.length ? ` (${verb(fs.length, 'functional', 'functionals')}: ${list(fs)})` : ''}.`
    + `${lacking.length ? ` The export has no ${list(lacking.map((p) => lower(p.label)), 'or')} for it.` : ''}`,
  )
  statements.push(heldOutText({ kind: 'crystal' }, { split: uniq(have.map((p) => p.split)).join('; ') }, crystal.system || ''))

  if (rehearsal) {
    statements.push('Rehearsal: the code ran on a tiny test run, so the predictions for this crystal mean nothing.')
  } else if (n > 0) {
    // The recommended model of each property, its prediction with the 90% range, and whether the DFT-calculated value is inside.
    const checks = have.map((p) => {
      const v = crystal.v[p.key]
      const pred = v[p.rec]
      const hw = p.hw[p.rec]
      return { p, pred, hw, y: v.y, inside: isNum(pred) && isNum(hw) && Math.abs(pred - v.y) <= hw }
    })
    const k = checks.filter((c) => c.inside).length
    const fallback = have.some((p) => !p.recKnown) ? ' (the blend where the export recommends none)' : ''
    statements.push(n === 1
      ? `The 90% range of the recommended model${fallback} ${k ? 'holds' : 'does not hold'} its DFT-calculated ${lower(have[0].label)}.`
      : `The 90% range of the recommended model${fallback} holds its DFT-calculated value for ${k === n ? (n === 2 ? 'both' : `all ${n}`) + ' of its properties' : `${k === 0 ? 'none' : k} of its ${n} properties`}.`)
    const clause = (c) => `${lower(c.p.label)}: the ${SHORT[c.p.rec]} predicts ${withUnit(c.p, shown(c.p, c.pred))} (90% range ${shown(c.p, c.pred - c.hw)} to `
      + `${withUnit(c.p, shown(c.p, c.pred + c.hw))}), DFT-calculated ${withUnit(c.p, shown(c.p, c.y))}`
    const outside = checks.filter((c) => !c.inside)
    if (outside.length) statements.push(`Outside the range: ${outside.map(clause).join('; ')}.`)
    else {
      const first = checks.find((c) => focus.includes(c.p)) ?? checks[0]
      const text = clause(first)
      statements.push(`${text[0].toUpperCase()}${text.slice(1)}.`)
    }
  }

  const notes = uniq(have.map((p) => p.task?.exploratory))
  if (notes.length) statements.push(`Exploratory: ${notes.join('; ')}.`)

  // Other entries of the export with the same formula: separate JARVIS calculations, each with its own structure and values.
  const twins = crystal.formula ? crystals.filter((c) => c !== crystal && c.formula === crystal.formula) : []
  if (twins.length) {
    statements.push(`${twins.length} other held-out ${verb(twins.length, 'crystal', 'crystals')} in this export ${verb(twins.length, 'has', 'have')} the formula `
      + `${crystal.formula}, as ${verb(twins.length, 'a separate JARVIS entry', 'separate JARVIS entries')} (${twins.slice(0, 3).map((c) => c.jid).join(', ')}${twins.length > 3 ? ', …' : ''}).`)
  }

  const runs = uniq(have.map((p) => p.task?.n_runs)).sort((a, b) => a - b)
  const runText = runs.length === 1 ? `${runs[0]}` : runs.length > 1 ? `${runs[0]} to ${runs[runs.length - 1]}` : ''
  const feats = uniq(have.map((p) => FEATURES[p.task?.strongest_trees] ?? null))
  const model = n === 0 ? 'No property of this crystal is in the export.'
    : `Recommended by the registry: ${have.map((p) => `${lower(p.label)}, ${p.recKnown ? NOUN[p.rec] : 'none (the blend is used)'}`).join('; ')}. `
      + `Network: a crystal-graph network reading each atom and its neighbours${runText ? `, averaged over ${runText} runs` : ''}. `
      + `Trees: tree ensembles on ${feats.length ? list(feats, 'or') : 'hand-built features'}. Blend: half of each.`

  const err = (p, e) => (!isNum(e) ? '–' : p.convert ? `${fmt(e)} log10 ${p.unit} (×${fmt(10 ** e, 3)})` : withUnit(p, fmt(e)))
  const half = (p, h) => (!isNum(h) ? '–' : p.convert ? `±${fmt(h)} (×${fmt(10 ** h, 3)})` : `±${fmt(h)}`)
  const checked = rehearsal ? 'Rehearsal export: the code ran on a tiny test run, so no error or coverage is stated.'
    : `Test crystals of held-out chemical systems (ranges calibrated on separate validation crystals). Recommended model's mean absolute error, `
      + `90% range and share of test crystals inside it: ${have.map((p) => `${lower(p.label)} ${err(p, p.task?.mae?.[p.rec])}, `
        + `${half(p, p.hw[p.rec])}, ${pct(p.coverage[p.rec])}`).join('; ')}.`

  const runsOf = uniq(have.map((p) => `${p.task?.trained ?? 'date not recorded'}, run folder ${p.task?.folder ?? 'not recorded'}`))
  const trained = `${runsOf.length === 1 ? runsOf[0] : have.map((p) => `${lower(p.label)}: ${p.task?.trained ?? 'not recorded'} (${p.task?.folder ?? 'folder not recorded'})`).join('; ')}`
    + `${generated ? `; exported to the site ${generated}` : ''}.`

  return {
    statements,
    missing: CRYSTAL_MISSING,
    provenance: [
      ['Model', model],
      ['Checked on', checked],
      ['Data', sourceFor('crystals').text],
      ['Trained', trained],
    ],
  }
}
