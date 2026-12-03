import { fmt, signed, interval } from '../pipeline.js'

// "What backs this" for the pipeline pages (src/components/sim/EvidenceNotes.jsx), built only from the exported files in
// public/pipeline/ (index.json task entries and the rows files). Every statement is a count, a value or a fact the export gives;
// no score is invented. This file holds what every page shares (the conditions each family's data leaves out, the data sources,
// the model and check descriptions) and the evidence for one row of a results table (PipelineResults.jsx, its Picked view).
// crystals.js (the crystal finder) and chemistry.js (the property finder) build on it.

const isNum = (v) => typeof v === 'number' && Number.isFinite(v)
const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s)
const count = (n) => (isNum(n) ? n.toLocaleString() : '–')
const pct = (c) => (isNum(c) ? `${fmt(c * 100, 3)}%` : '–')
const verb = (n, one, many) => (n === 1 ? one : many)

// Conditions each family's data does not record, keyed by the menu id of the family (index.json `site`). `what` ends the sentence
// "Two … that look the same here can differ for these reasons."
export const MISSING = {
  crystals: {
    items: ['temperature (the calculations describe a perfect crystal at 0 K)', 'defects, disorder, grain boundaries and impurities',
      'whether the crystal can actually be made', 'the gap between the chosen DFT functional and experiment'],
    what: 'crystals with the same formula',
  },
  chemistry: {
    items: ['temperature (most values are near 25 °C, but the temperature is not stated per row)', 'pH and ionisation',
      'the solid form: polymorph, hydrate or salt', 'how solubility was measured (kinetic or equilibrium)'],
    what: 'measurements of one compound',
  },
  electrolytes: { items: ['synthesis route and sintering', 'density and porosity of the pellet', 'how conductivity was measured'], what: 'samples' },
  corrosives: { items: ['exposure time', 'flow and aeration', 'heat treatment and surface finish'], what: 'samples' },
  cleaning: { items: ['purity and isomer mixture', 'measurement method', 'added salt and pH'], what: 'samples' },
  materials: { items: ['heat treatment and grain size', 'test load and dwell time', 'test temperature'], what: 'samples' },
  polymers: { items: ['molecular weight', 'heating rate or frequency of the Tg measurement', 'thermal history'], what: 'samples' },
  insulators: { items: ['frequency and temperature (the values are DFT-calculated static constants)', 'defects and porosity'], what: 'samples' },
  concrete: { items: ['curing temperature and humidity', 'cement type', 'aggregate grading'], what: 'samples' },
}
export const missingFor = (site) => MISSING[site] ?? null

// Citation and licence of each family's data, as docs/DATA_SOURCES.md lists them. `short` names the source inside a sentence.
export const SOURCES = {
  crystals: { short: 'JARVIS-DFT', text: 'JARVIS-DFT dft_3d (2025-09-24), Choudhary et al., figshare, doi:10.6084/m9.figshare.6815699; CC BY 4.0. Calculations with density functional theory, not measurements.' },
  chemistry: { short: 'AqSolDB', text: 'AqSolDB: Sorkun, Khetan and Er, Scientific Data 6, 143 (2019); CC0. Measured aqueous solubilities.' },
  materials: { short: 'the MPEA alloy dataset', text: 'Borg et al., "Expanded dataset of mechanical properties and observed phases of multi-principal element alloys", Scientific Data 7, 430 (2020); Apache License 2.0. Added training rows (pipeline models only): dax-ti titanium alloys, Salvador et al., Zenodo (2022), doi:10.5281/zenodo.6089749; CC BY 4.0.' },
  polymers: { short: 'the polymer dataset of Bhati et al.', text: 'Bhati, Afzal, Chew, Browning and Halls (Schrödinger), Zenodo (2026), doi:10.5281/zenodo.19242815, experimental_dataset.csv; CC BY 4.0. Added training rows (pipeline models only): Brierley-Croft et al. 2025, doi:10.5518/1596 (Leeds/Victrex PAEK); CC BY 4.0. PolyMetriX curated Tg, Kunchapu and Jablonka, doi:10.5281/zenodo.15210035, rows not from PoLyInfo; CC BY 4.0. OpenPoly benchmark, Wang et al. (2025), github.com/WangGroupFDU/Openpoly_benchmark; MIT.' },
  insulators: { short: 'the Petousis et al. dielectric set', text: 'Petousis et al., doi:10.18126/racd-go9m (Foundry-ML dielectric_constant_v1-1); CC BY 4.0. DFT-calculated, not measured.' },
  cleaning: { short: 'SURFPRO', text: 'SURFPRO, Zenodo record 15861809; CC BY 4.0.' },
  electrolytes: { short: 'OBELiX and McHaffie et al.', text: 'OBELiX: Therrien et al., doi:10.1039/D5DD00441A; CC BY 4.0. Added rows: McHaffie, Laskowski, Iton, Bienz and See, Caltech Data (2025), doi:10.22002/23mvv-6gk43; CC0 1.0.' },
  corrosives: { short: 'NIST CORR-DATA', text: 'NIST CORR-DATA (NIST Standard Reference Data); NIST Open Data terms. Historical point values of mixed quality.' },
  concrete: { short: 'the UCI concrete dataset', text: 'I-Cheng Yeh, Concrete Compressive Strength, UCI Machine Learning Repository (1998), doi:10.24432/C5PK67; CC BY 4.0.' },
}
export const sourceFor = (site) => SOURCES[site] ?? null
// The source of one row: its own label's source when the export carries one (rows added from other datasets say where they came
// from), else the family's main source.
export const rowSource = (site, lab) => (typeof lab?.source === 'string' && lab.source.trim() ? lab.source.trim() : sourceFor(site)?.short)
// A row the source gives only as a bound (lab.censored, DEC-033: OBELiX's "below 1e-10 S/cm", written there as 1e-15). The models
// train and are scored at the bound, so the row's value is the bound, not a measurement.
export function boundTexts({ lab, row, task, words, source }) {
  const m = modelKey(task?.recommended) ?? 'blend'
  const p = row?.[m]
  return [
    `Not a measured value: ${source ?? 'the source'} gives only a bound, ${String(lab.censored)}. The models train and are scored at that bound, ${words.value(row?.y)}.`,
    isNum(p) ? `${cap(NOUN[m])} predicts ${words.value(p)}, ${p <= row.y ? 'at or below' : 'above'} the bound; the true value lies somewhere below it.`
      : `${cap(NOUN[m])} has no prediction for this row in the export.`,
  ]
}

// How a value of each task is written in a sentence: a word before it (`prefix`), a unit after it, the unit of its errors (`err`)
// and, for a log10 target, the plain value behind it. Used only while the export's unit text still says the same (`when`), so a
// changed export is never given the wrong unit; otherwise the numbers are said to be in the target's units.
const VALUE = {
  alloys: { when: /\bHV\b/, unit: 'HV', err: 'HV' },
  polymers: { when: /,\s*K\s*$/, prefix: 'Tg', unit: 'K', err: 'K' },
  chemistry: { when: /log10\s*\(?\s*mol\s*\/\s*L/i, prefix: 'logS', err: 'log10 units', plain: { label: 'solubility', unit: 'mol/L' } },
  insulators: { when: /log10.*dielectric constant/i, prefix: 'log10 value', err: 'log10 units', plain: { label: 'dielectric constant', unit: '' } },
  corrosion: { when: /log10\s*\(\s*mm\s*\/\s*yr/i, prefix: 'log10 rate', err: 'log10 units', plain: { label: 'rate', unit: 'mm/yr' } },
  electrolytes: { when: /log10\s*\(\s*S\s*\/\s*cm/i, prefix: 'log10 conductivity', err: 'log10 units', plain: { label: 'conductivity', unit: 'S/cm' } },
  cleaning_pcmc: { when: /pCMC\s*=\s*-\s*log10/i, prefix: 'pCMC', err: 'log10 units', plain: { label: 'critical micelle concentration', unit: 'mol/L', neg: true } },
  cleaning_tension: { when: /mN\s*\/\s*m/i, unit: 'mN/m', err: 'mN/m' },
  concrete: { when: /\bMPa\b/, unit: 'MPa', err: 'MPa' },
  bulk_modulus_kv: { when: /log10\s*\(.*GPa/i, prefix: 'log10 value', err: 'log10 units', plain: { label: 'bulk modulus', unit: 'GPa' } },
  shear_modulus_gv: { when: /log10\s*\(.*GPa/i, prefix: 'log10 value', err: 'log10 units', plain: { label: 'shear modulus', unit: 'GPa' } },
  formation_energy_peratom: { when: /eV\s*\/\s*atom/i, unit: 'eV/atom', err: 'eV/atom' },
  optb88vdw_bandgap: { when: /\beV\b/, unit: 'eV', err: 'eV' },
  mbj_bandgap: { when: /\beV\b/, unit: 'eV', err: 'eV' },
}

// A number in running text, never in e-notation: plain decimals from 0.001 up to a billion, "2.16 × 10⁻³" outside that.
const SUP = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' }
export function plainNum(x, sig = 3) {
  if (!isNum(x)) return '–'
  if (x === 0) return '0'
  const a = Math.abs(x)
  if (a >= 1e-3 && a < 1e9) return fmt(x, sig)
  const [m, e] = x.toExponential(sig - 1).split('e')
  return `${Number(m)} × 10${[...String(Number(e))].map((c) => SUP[c]).join('')}`
}

// The words for the values of one task: value(v) "logS -2.665", range(a, b) "-4.152 to -0.818", plain(v) "solubility about
// 2.16 × 10⁻³ mol/L", err(e) "0.7298 log10 units (×5.37)".
export function valueWords(task, unitText) {
  const unit = String(unitText ?? task?.unit ?? '')
  const known = VALUE[task?.name]
  const w = known && known.when.test(unit) ? known : null
  const isLog = /log10/i.test(unit)
  const tail = (s) => (w?.unit ? `${s} ${w.unit}` : s)
  return {
    known: !!w,
    isLog,
    value: (v) => (isNum(v) ? tail(`${w?.prefix ? `${w.prefix} ` : ''}${fmt(v)}`) : '–'),
    num: (v) => (isNum(v) ? tail(fmt(v)) : '–'),
    range: (a, b) => tail(`${fmt(a)} to ${fmt(b)}`),
    plain: (v) => {
      if (!w?.plain || !isNum(v)) return ''
      const x = 10 ** (w.plain.neg ? -v : v)
      return isNum(x) && x > 0 ? `${w.plain.label} about ${plainNum(x)}${w.plain.unit ? ` ${w.plain.unit}` : ''}` : ''
    },
    err: (e) => (isNum(e) ? `${fmt(e)} ${w ? w.err : 'in the target’s units'}${isLog ? ` (×${fmt(10 ** e, 3)})` : ''}` : '–'),
    half: (h) => (isNum(h) ? `±${fmt(h)}${isLog ? ` (×${fmt(10 ** h, 3)} either way)` : ''}` : '–'),
  }
}

// AqSolDB's reliability groups. The AqSolDB README does not define them; the project checked their meaning against the SD and
// Occurrences columns of the source CSV (domains/chemistry/work/result.json, e_reliable_rows_G3_G5.label_meaning_checked_in_csv).
export const RELIABILITY = {
  G1: 'a single measurement, not cross-checked',
  G2: 'two measurements with a standard deviation of 0.5 log units or more',
  G3: 'two measurements with a standard deviation of 0.5 log units or less',
  G4: 'three or more measurements with a standard deviation above 0.5 log units',
  G5: 'three or more measurements with a standard deviation below 0.5 log units',
}

// "; its AqSolDB reliability group, G1, means a single measurement, not cross-checked" for a row label that carries one.
export function reliabilityText(label) {
  const rg = typeof label?.reliability_group === 'string' ? label.reliability_group : null
  if (!rg) return ''
  return `; its AqSolDB reliability group, ${rg}, ${RELIABILITY[rg] ? `means ${RELIABILITY[rg]}` : 'is not one the project has checked'}`
}

// "measured 3.1, 3.6, 4.5, 2.9 and 2 more": the values of some rows, for a sentence.
export const valuesText = (truthWord, rows, max = 4) =>
  `${truthWord} ${rows.slice(0, max).map((r) => fmt(r.y)).join(', ')}${rows.length > max ? ` and ${count(rows.length - max)} more` : ''}`

// The model the pages use for "recommended": the registry's, if it is one of the three exported predictions.
export const modelKey = (rec) => (typeof rec !== 'string' ? null : rec.startsWith('network') ? 'network' : rec === 'trees' || rec === 'blend' ? rec : null)
export const NOUN = { network: 'the network average', trees: 'the strongest trees', blend: 'the blend' }
export const runsOf = (task) => (isNum(task?.n_runs) ? task.n_runs : isNum(task?.single_network?.n_runs) ? task.single_network.n_runs : null)

// The crystal trees' feature sets (gpu/structure/baseline_trees.py), in plain words.
export const FEATURES = {
  rich: 'composition, cell and neighbour-geometry statistics',
  'comp+cell': 'composition and cell statistics',
  composition: 'element fractions only',
}

// The export's network-against-trees comparison in the project's wording (docs/AGENTS.md): "clearly better" only when the export
// says so, with the difference and its 95% interval; a claim for the network average comes with the count for one network at a time.
export function versusText(task) {
  const c = task?.network_vs_trees
  if (!c || !isNum(c.diff)) return ''
  const n = runsOf(task)
  const sn = task.single_network
  const ex = task.exploratory ? ', exploratory' : ''
  const diff = `${c.first ?? 'network'} minus ${c.second ?? 'trees'}: ${signed(c.diff)} ${interval(c.ci95)}${ex}`
  if (c.better === 'network') {
    const one = sn && isNum(sn.clearly_better) && isNum(sn.n_runs) ? `; one network at a time is clearly better in ${sn.clearly_better} of ${sn.n_runs}` : ''
    return `This run: the average of ${n ?? 'several'} networks is clearly better than the strongest trees (${diff})${one}.`
  }
  if (c.better === 'trees') return `This run: the strongest trees are clearly better than the network average (${diff}).`
  return `This run: no clear difference between the network average and the strongest trees (${diff}).`
}

// "Model": which model is recommended and what the networks and the trees are, for one task. `run` is 'real', 'rehearsal' or
// 'unknown' (index.json not read yet): only a real run gets the comparison.
export function modelText(task, run) {
  const rec = modelKey(task?.recommended)
  const n = runsOf(task)
  const crystal = task?.kind === 'crystal'
  const parts = [
    rec ? `Recommended by the project's recipe: ${NOUN[rec]}.`
      : 'The export recommends no model for this task; the pages fall back on the blend.',
    crystal
      ? `Network: a crystal-graph network reading each atom and its neighbours${n ? `, averaged over ${n} runs` : ''}. Trees: tree ensembles on ${FEATURES[task.strongest_trees] ?? 'hand-built features'}. Blend: half of each.`
      : `Network average: the mean of ${n ?? 'several'} small neural networks from different random starts. Strongest trees: the best of several tuned tree ensembles. Blend: half of each.`,
  ]
  if (run === 'real') parts.push(versusText(task))
  return parts.filter(Boolean).join(' ')
}

// The export's split text, shortened for a sentence: the "(rule of <script>)" notes are dropped and only the part before the first
// semicolon outside brackets is kept. The results section above the rows prints the whole text.
export function splitWords(text) {
  let s = String(text ?? '').replace(/\s*\([^()]*\brule of\b[^()]*\)/g, '').trim()
  let depth = 0
  for (let i = 0; i < s.length; i += 1) {
    if (s[i] === '(') depth += 1
    else if (s[i] === ')') depth = Math.max(0, depth - 1)
    else if (s[i] === ';' && depth === 0) { s = s.slice(0, i).trim(); break }
  }
  return s
}

// How the rows were held out, in a clause: "predicted out of fold, by models trained without its group (split: …)".
export function heldOutText(task, data, extra = '') {
  const split = data?.split ? ` (split: ${splitWords(data.split)})` : ''
  if (task?.kind === 'crystal') return `Held out of training: no crystal of its chemical system${extra ? `, ${extra},` : ''} trained these models${split}.`
  if (task?.mode === 'cv') return `Held out of training: predicted out of fold, by models trained without its group${extra ? ` (${extra})` : ''}${split}.`
  if (task?.mode === 'fixed') return `Held out of training: a row of the fixed test set${split}.`
  return `Held out of training${split}.`
}

// "Checked on": the split, the recommended model's mean absolute error beside always predicting the average, and its 90% range
// with how often that range held.
export function checkedText(task, data, rehearsal) {
  if (rehearsal) return 'Rehearsal export: the code ran on a tiny test run, so no error or coverage is stated.'
  const w = valueWords(task, data?.unit)
  const m = modelKey(task?.recommended) ?? 'blend'
  const mae = task?.mae ?? {}
  const iv = (data?.interval90 ?? task?.interval90)?.[m] ?? {}
  const cv = task?.mode === 'cv'
  const crystal = task?.kind === 'crystal'
  const how = crystal ? `${count(task.rows)} test crystals from ${count(task.groups)} chemical systems kept out of training`
    : cv ? `all ${count(task.rows)} rows, cross-validated by group (each predicted by models trained without its group)`
      : task?.mode === 'fixed' ? `the ${count(task.rows)} rows of a fixed test set` : `${count(task?.rows)} held-out rows`
  const band = cv ? ' on average over the folds' : crystal ? ', calibrated on separate validation crystals' : ''
  return `${cap(how)}. ${cap(NOUN[m])}: mean absolute error ${w.err(mae[m])}, against ${fmt(mae.mean)} for always predicting the average. `
    + `Its 90% range, ${w.half(iv.half_width)}${band}, held for ${pct(iv.coverage)} of them.${task?.exploratory ? ` Exploratory: ${task.exploratory}.` : ''}`
}

export const trainedText = (task, data) =>
  `${task?.trained ?? 'Date not recorded'}, run folder ${task?.folder ?? 'not recorded'}${data?.generated ? `; exported to the site ${data.generated}` : ''}.`

// The recommended model's prediction for one row, its 90% range and whether the value in the data falls inside it. For a
// cross-validated task the range uses the average of the folds' half-widths (the band the results plot draws).
export function recommendedText({ task, row, iv, words, truthWord }) {
  const rec = modelKey(task?.recommended)
  const m = rec ?? 'blend'
  const p = row?.[m]
  const hw = iv?.[m]?.half_width
  if (!isNum(p) || !isNum(row?.y)) return `${cap(NOUN[m])} has no prediction for this row in the export.`
  const who = rec ? `The recommended model, ${NOUN[m]},` : 'The export recommends no model; the blend'
  const head = `${who} predicts ${words.num(p)} (miss ${signed(p - row.y)})`
  if (!isNum(hw)) return `${head}; the export gives no 90% range for it.`
  const cv = task?.mode === 'cv'
  const inside = Math.abs(p - row.y) <= hw
  return `${head}, with a 90% range of ${words.range(p - hw, p + hw)}${cv ? ' (± the average of the folds’ half-widths)' : ''}; `
    + `the ${truthWord} value is ${inside ? 'inside' : 'outside'} that range.`
}

// "What backs this" for the selected row of a results table (PipelineResults.jsx). `rows` are the rows of the same file, for the
// count of rows held out together with this one; `run` is 'real', 'rehearsal' or 'unknown'.
export function pickedEvidence({ row, task, data, rows = [], truthWord, run }) {
  const site = task?.site
  const rehearsal = run === 'rehearsal'
  const words = valueWords(task, data?.unit)
  const crystal = task?.kind === 'crystal'
  const lab = row?.label ?? {}
  const source = rowSource(site, lab)
  const plain = words.plain(row?.y)
  const bound = Boolean(lab.censored)
  const statements = [
    bound ? boundTexts({ lab, row, task, words, source })[0] : truthWord === 'DFT-calculated'
      ? `DFT-calculated, not measured: ${words.value(row?.y)}${plain ? ` (${plain})` : ''} is a calculation${source ? ` in ${source}` : ''}, not a laboratory value.`
      : `Measured, not predicted: ${words.value(row?.y)}${plain ? ` (${plain})` : ''} is the value${source ? ` ${source} records` : ' in the data'}${reliabilityText(lab)}.`,
    heldOutText(task, data, crystal ? row?.system || '' : ''),
  ]
  if (rehearsal) {
    statements.push('Rehearsal: the code ran on a tiny test run, so the predictions for this row mean nothing.')
  } else {
    statements.push(bound ? boundTexts({ lab, row, task, words, source })[1] : recommendedText({ task, row, iv: data?.interval90 ?? task?.interval90, words, truthWord }))
    // Rows held out with this one: same chemical system (crystals) or same group (cross-validated tables).
    const key = crystal ? 'system' : 'group'
    const own = crystal ? row?.system : row?.group
    if (own !== undefined && own !== null && own !== '') {
      const mates = rows.filter((r) => r !== row && String(crystal ? r.system : r.group) === String(own))
      const shown = data?.rows_shown ?? rows.length
      const sampled = isNum(data?.rows_total) && shown < data.rows_total
      const where = sampled ? `among the ${count(shown)} ${crystal ? 'crystals' : 'rows'} on the site` : 'in this file'
      const vals = valuesText(truthWord, mates)
      const k = mates.length
      if (crystal) {
        statements.push(k > 0
          ? `${count(k)} other test ${verb(k, 'crystal', 'crystals')} of the ${own} system, held out with it, ${verb(k, 'is', 'are')} ${where}: ${vals}.`
          : `No other test crystal of the ${own} system is ${where}.`)
      } else if (task?.mode === 'cv') {
        statements.push(k > 0
          ? `${count(k)} other ${verb(k, 'row', 'rows')} of its ${key} ${verb(k, 'is', 'are')} ${where}, held out with it: ${vals}.`
          : `No other row of its ${key} is ${where}.`)
      }
    }
  }
  if (task?.exploratory) statements.push(`Exploratory: ${task.exploratory}.`)
  return {
    statements,
    missing: missingFor(site),
    provenance: [
      ['Model', modelText(task, run)],
      ['Checked on', checkedText(task, data, rehearsal)],
      ['Data', sourceFor(site)?.text ?? 'Not listed in docs/DATA_SOURCES.md.'],
      ['Trained', trainedText(task, data)],
    ],
  }
}
