// "What backs this" for the family pages (src/components/FamilyPage.jsx: alloys, polymers, insulators) and the alloy generator
// (src/components/AlloyGenerator.jsx), as the props of EvidenceNotes. Pure functions: every sentence is built from
// public/model/<family>/family.json and nn_data.json, public/model/insulators/heldout.json, public/model/materials/alloys.json, the
// generator's own result (src/lib/alloyGen.js) and the network the visitor trained in this browser. No score is invented.

// What each family's data does not record, and why two samples that look the same here can differ.
export const FAMILY_MISSING = {
  materials: {
    items: [
      'heat treatment time and temperature beyond the coarse route label',
      'grain size',
      'test load and dwell time of the Vickers test',
      'test temperature (a few records are hot hardness)',
    ],
    what: 'samples of one composition',
  },
  polymers: {
    items: [
      'molecular weight and dispersity',
      'how Tg was measured (DSC heating rate, DMA frequency)',
      'tacticity and thermal history',
      'copolymer sequence (only the ratio is known)',
    ],
    what: 'samples of one polymer',
  },
  insulators: {
    items: [
      'frequency and temperature (the values are DFT-calculated static constants of a perfect crystal)',
      'defects, porosity and grain boundaries',
    ],
    what: 'crystals with the same formula',
  },
}

// Citation and licence of each family's data, as recorded in docs/DATA_SOURCES.md.
const DATA = {
  materials: 'Borg et al., Scientific Data 7, 430 (2020), the MPEA dataset; Apache License 2.0.',
  polymers: 'Bhati, Afzal, Chew, Browning and Halls, Zenodo (2026), doi:10.5281/zenodo.19242815, file experimental_dataset.csv; CC BY 4.0.',
  insulators: 'Petousis et al., doi:10.18126/racd-go9m (Foundry-ML dielectric_constant_v1-1); CC BY 4.0.',
}

// What each family's network predicts, in running text.
const TARGET = { materials: 'Vickers hardness', polymers: 'the glass-transition temperature Tg', insulators: 'log10 of the dielectric constant' }

const hv = (v) => `${Math.round(v)} HV`
const per100 = (x) => `${Math.round(x * 100)} in 100`

// How a family writes a value, an error and its 90% range (the same rules as displayFor in FamilyPage.jsx): as is with its unit,
// or, for a log10 target, 10^y with the range as a factor.
function shows(fam) {
  const pow = fam.display?.kind === 'pow10'
  const d = fam.display?.digits ?? 1
  const unit = fam.unit ? ` ${fam.unit}` : ''
  return {
    pow,
    value: (v) => (pow ? (10 ** v).toFixed(d) : `${v.toFixed(d)}${unit}`),
    error: (e) => (pow ? `${e.toFixed(3)} log10 (a factor of ${(10 ** e).toFixed(2)})` : `${e.toFixed(1)}${unit}`),
    width: (q) => (pow ? `×/÷ ${(10 ** q).toFixed(2)}` : `±${q.toFixed(1)}${unit}`),
  }
}

// The model, how it was checked, the data and the training run, for any of the three families.
// live: { mae } of the network trained in this browser on the held-out rows, or null before training; band: the live 90% interval
// ({ q, coverage }) or null; info: { seconds, weights } of the training run, or null; generator: true for the alloy generator.
export function familyProvenance({ family, fam, nnData, live = null, band = null, info = null, generator = false }) {
  const s = shows(fam)
  const o = fam.options ?? {}
  const layers = [nnData.features.length, ...(o.hidden ?? []), 1].join(', ')
  const target = TARGET[family] ?? fam.target
  const model = `A small neural network (layers ${layers}) that starts from random numbers and trains here in your browser ` +
    `(seed ${o.seed}, ${o.epochs} passes) on the ${fam.data.train} training rows, predicting ${target} from ${fam.data.inputs} input numbers.` +
    (generator ? ' The generator asks it for every composition it draws.' : ' Nothing pre-trained is downloaded.')
  const iv = fam.interval
  const held = Number.isFinite(iv.inside) && Number.isFinite(iv.rows) ? `${iv.inside} of ${iv.rows}` : per100(iv.coverage)
  const checked = [
    `The ${fam.data.test} held-out rows (${fam.data.splitRule}): `,
    live ? `this browser's network missed by ${s.error(live.mae)} on average, ` : '',
    `the five networks averaged in Node by ${s.error(fam.test.network)}`,
    fam.wholeSystems ? ` (${s.error(fam.wholeSystems.network)} on alloy systems they never saw)` : '',
    `. The ${s.width(iv.q)} range from the results file held for ${held}`,
    iv.coverageAbove30 != null ? ` (${per100(iv.coverageAbove30)} of the ${iv.rowsAbove30} above 30)` : '',
    iv.homopolymerCoverage != null ? ` (${per100(iv.homopolymerCoverage)} on homopolymers)` : '',
    band ? `; measured live, ${s.width(band.q)} held for ${per100(band.coverage)}.` : '.',
  ].join('')
  const kind = fam.kind === 'CALCULATED' ? 'calculated by DFT, not measured' : 'measured in labs, collected from published papers'
  const provenance = [
    ['Model', model],
    ['Checked on', checked],
    ['Data', `${DATA[family] ?? fam.data.citation} ${fam.data.rows.toLocaleString()} rows, ${fam.data.groups.toLocaleString()} ` +
      `${String(fam.data.groupWord).split(' (')[0]}; ${kind}.`],
  ]
  if (info) provenance.push(['Trained', `In this browser in ${info.seconds.toFixed(1)} s, ${info.weights.toLocaleString()} weights. Training again from scratch gives a slightly different network.`])
  return provenance
}

// One candidate of the alloy generator. c: a candidate from generateAsync (src/lib/alloyGen.js); rank: its place in the list;
// settings: the request it was made for; q, qSource: the 90% half-width it used and where that came from; rules: the generator's
// constants ({ notNew, tooFar, neighbours, supportNeeded }); familiar: the gap (HV) above which a candidate is ranked last.
export function alloyCandidateStatements({ c, rank, settings, q, qSource, rules, familiar }) {
  const target = settings.targetHV
  const statements = [
    `Candidate ${rank}, ${c.composition} (at.%) made by ${c.proc}: predicted only, never made or measured.`,
    `The network trained in this browser predicts ${hv(c.predicted)}. With the 90% range of ±${hv(q)}, ${qSource}, the lower edge is ` +
      `${hv(c.cautious)}${target != null ? `, ${c.cautious >= target ? 'at or above' : 'below'} your target of ${hv(target)}` : ''}.`,
    `The nearest tested alloy is ${c.nearest.formula} (${c.nearest.proc}, measured ${hv(c.nearest.hv)}${c.nearest.n > 1 ? `, mean of ${c.nearest.n}` : ''}), ` +
      `at a distance of ${c.distance.toFixed(3)}: ${c.tier}. The generator keeps only distances from ${rules.notNew.toFixed(2)} to ${rules.tooFar.toFixed(2)}; ` +
      `the prediction is ${hv(Math.abs(c.gapHV))} ${c.gapHV >= 0 ? 'above' : 'below'} that measured value.`,
  ]
  const by = settings.routeMustBeTested ? ` by ${settings.proc}` : ''
  statements.push(target == null
    ? `No target was set, so its ${rules.neighbours} nearest distinct tested compositions were not counted against one.`
    : `${c.neighboursReached} of its ${rules.neighbours} nearest distinct tested compositions measured ${hv(target)} or more${by}; ` +
      (settings.onlySupported ? `the generator asks for at least ${rules.supportNeeded}.` : `the rule that asks for ${rules.supportNeeded} is switched off.`))
  statements.push(c.routeTestedInSet
    ? `Its element set was made by ${c.proc} in the tested data (routes tested: ${c.setRoutes.join(', ')}).`
    : `Its element set was never made by ${c.proc} (tested only as ${c.setRoutes.join(', ')}), so the network has not seen this set by this route.`)
  if (c.farAbove) statements.push(`The network rates it more than ${hv(familiar)} above its nearest tested alloy, so it is ranked after the others.`)
  return statements
}

// One held-out compound of the insulators ranking. row: { formula, id, y (log10, calculated), pred (log10, this browser's network) };
// rank, ranked: its place among the ranked compounds and how many there are; atLeast: the visitor's threshold; revealed: whether the
// calculated values are shown; sameFormula: how many held-out rows share its formula.
export function insulatorStatements({ row, rank, ranked, atLeast, revealed, sameFormula, fam }) {
  const q = fam.interval.q
  const lo = 10 ** (row.pred - q), hi = 10 ** (row.pred + q), pred = 10 ** row.pred, calc = 10 ** row.y
  const statements = [
    `${row.formula} (${row.id}) is an existing compound from the dataset, held out of training: the split is by formula, so the network never ` +
      `trained on it${sameFormula > 1 ? ` (${sameFormula} held-out rows share this formula)` : ''}.`,
    `Predicted ${pred.toFixed(1)} by the network trained in this browser; the results-file 90% range (×/÷ ${(10 ** q).toFixed(2)}) runs from ` +
      `${lo.toFixed(1)} to ${hi.toFixed(1)}.`,
    `Rank ${rank} of the ${ranked} held-out compounds whose lower edge is at least ${atLeast}.`,
  ]
  if (!revealed) {
    statements.push('Its DFT-calculated value stays hidden until you press Reveal, so the ranking can be judged first.')
  } else {
    const inside = calc >= lo && calc <= hi
    statements.push(`Its DFT-calculated value is ${calc.toFixed(1)}: ${inside ? 'inside' : calc > hi ? 'above' : 'below'} that range; the prediction is ` +
      `${(pred / calc).toFixed(2)} times the calculated value.`)
  }
  if (fam.interval.coverageAbove30 != null && (revealed ? calc > 30 : hi > 30)) {
    statements.push(`${revealed ? 'Its calculated value is' : 'Its range reaches'} above 30, where the range held for only ` +
      `${per100(fam.interval.coverageAbove30)} of the ${fam.interval.rowsAbove30} held-out compounds calculated there.`)
  }
  return statements
}

// One held-out row of the polymers (or any family's) nn_data.json test set. i: its index; pred: the prediction of this browser's
// network; nnData: the family's nn_data.json; fam: its family.json.
export function heldoutRowStatements({ i, pred, nnData, fam }) {
  const s = shows(fam)
  const T = nnData.test
  const x = T.X[i], y = T.y[i], g = T.g[i]
  const col = (name) => nnData.features.indexOf(name)
  const at = (name) => (col(name) >= 0 ? x[col(name)] : null)
  const mix = at('mix_4x(1-x)'), xa = at('x_a'), foxOn = at('fox_available'), fox = at('fox_tg_from_train')
  const homo = heldoutRowKind(nnData, i) === 'homopolymer'
  const inTest = T.g.filter((v) => v === g).length
  const inTrain = nnData.train.g.filter((v) => v === g).length
  const lo = pred - fam.interval.q, hi = pred + fam.interval.q
  const kind = mix === null ? 'A held-out row' : homo ? 'A homopolymer' : `A binary copolymer at composition x = ${xa.toFixed(2)} (mole fraction assumed)`
  const statements = [
    `${kind} (group ${g}). The split keeps whole groups apart: ${inTest} held-out ${inTest === 1 ? 'row' : 'rows'} and ` +
      `${inTrain === 0 ? 'no' : inTrain} training ${inTrain === 1 ? 'row belongs' : 'rows belong'} to this group.`,
    `Value in the data: ${s.value(y)}, ${fam.kind === 'CALCULATED' ? 'calculated by DFT' : 'measured (a literature value; the method is not recorded)'}.`,
    `Predicted ${s.value(pred)} by the network trained in this browser, off by ${s.error(Math.abs(pred - y))}. With the results-file 90% range ` +
      `(${s.width(fam.interval.q)}) that is ${s.value(lo)} to ${s.value(hi)}, and the value in the data is ${y >= lo && y <= hi ? 'inside' : 'outside'} it.`,
  ]
  if (foxOn !== null) {
    statements.push(foxOn === 1 && Number.isFinite(fox)
      ? `One of its inputs is a Fox-equation estimate from the training homopolymers: ${s.value(fox)}.`
      : 'No Fox-equation estimate was available for it: the homopolymer Tg of its monomers is not among the training rows.')
  }
  const sub = mix === null ? null : (fam.subsets ?? []).find((t) => t.name === (homo ? 'Homopolymers' : 'True copolymers'))
  if (sub) {
    statements.push(`On the ${sub.rows} held-out ${homo ? 'homopolymers' : 'true copolymers'} the five networks averaged in Node missed by ` +
      `${s.error(sub.network)}, and the 90% range held for ${per100(sub.coverage)}.`)
  }
  return statements
}

// A short name for one held-out row, for a list to pick from: homopolymer or copolymer where the inputs say which.
export function heldoutRowKind(nnData, i) {
  const c = nnData.features.indexOf('mix_4x(1-x)')
  if (c < 0) return null
  return nnData.test.X[i][c] === 0 ? 'homopolymer' : 'copolymer'
}
