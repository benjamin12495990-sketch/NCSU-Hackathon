// Scores the insulator page's own network on the test records of a crystal-structure dielectric run, for a like-for-like comparison.
//
//   node scripts/dielectric_page_net.mjs gpu/runs/structure/<run folder>
//
// gpu/structure/train_dielectric.py writes test_rows.json in its run folder: the Materials Project records whose reduced formula is
// one of the page's 213 held-out compounds (and that the page's 42 inputs can describe), with log10 of Materials Project's current
// dielectric constant, the crystal network's prediction and the trees' prediction. This trains the page's network exactly as the page
// does (public/model/insulators/nn_data.json, family.json's options, seed 11), and the five-network ensemble family.json's test number
// comes from, then scores both on those records and writes page_net.json beside them.
// The page's network learned from 843 compounds with the 2017 values; the two others learned from about 5,700 Materials Project records.
// So the difference mixes more data with the structure; the trees in the same file (more data, no structure) separate the two.

import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { createFamilyEnsemble, createFamilyTrainer, familyMetrics } from '../src/lib/nnFamily.js'
import { featurise, parse, reducedKey, systemOf } from '../src/lib/insulatorDesign.js'

const run = process.argv[2]
if (!run || !existsSync(join(run, 'test_rows.json'))) {
  console.error('usage: node scripts/dielectric_page_net.mjs <run folder with test_rows.json>')
  process.exit(2)
}
const root = new URL('../', import.meta.url)
const read = (p) => JSON.parse(readFileSync(new URL(p, root), 'utf8'))
const fam = read('public/model/insulators/family.json')
const nn = read('public/model/insulators/nn_data.json')
const rows = JSON.parse(readFileSync(join(run, 'test_rows.json'), 'utf8')).rows

const single = createFamilyTrainer(nn, { ...fam.options })
single.runEpochs(single.totalEpochs)
const ens = createFamilyEnsemble(nn, { ...fam.options, members: fam.members })
ens.runEpochs(ens.totalEpochs)
const own = (net) => familyMetrics(nn.test.X.map((x) => net.predict(x)), nn.test.y).mae

const X = rows.map((r) => featurise(parse(r.formula), r.nsites, r.volume, systemOf(r.space_group)))
const y = rows.map((r) => r.y)
const pred = { page_network: X.map((x) => single.predict(x)), page_ensemble: X.map((x) => ens.predict(x)),
  trees: rows.map((r) => r.trees), cgcnn: rows.map((r) => r.cgcnn) }
const median = (a) => { const s = [...a].sort((p, q) => p - q); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 }
const tail = (p) => { const k = y.map((v, i) => i).filter((i) => y[i] > Math.log10(30)); return { rows: k.length, median_pred_over_true: k.length ? median(k.map((i) => 10 ** (p[i] - y[i]))) : null } }
const scores = Object.fromEntries(Object.entries(pred).map(([k, p]) => [k, { ...familyMetrics(p, y), ...tail(p) }]))

// Paired bootstrap over reduced formulas (seeded; test_rows.json's formula is the cell's, e.g. Ge8): CGCNN minus the page's single network, in mean absolute error.
const byF = new Map()
rows.forEach((r, i) => { const k = reducedKey(parse(r.formula)); if (!byF.has(k)) byF.set(k, []); byF.get(k).push(Math.abs(pred.cgcnn[i] - y[i]) - Math.abs(pred.page_network[i] - y[i])) })
const groups = [...byF.values()]
let s = 42
const rand = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32 }
const boots = []
for (let b = 0; b < 2000; b++) {
  let sum = 0, n = 0
  for (let g = 0; g < groups.length; g++) { const d = groups[Math.floor(rand() * groups.length)]; for (const v of d) { sum += v; n++ } }
  boots.push(sum / n)
}
boots.sort((p, q) => p - q)
const out = {
  about: 'The insulator page\'s network (single seed-11 network, as the page trains it, and family.json\'s five-network ensemble) scored on ' +
    'test_rows.json of this run. Errors in log10 of the dielectric constant against Materials Project\'s current values. Written by scripts/dielectric_page_net.mjs.',
  rows: rows.length, formulas: byF.size,
  check_page_test_mae: { single: own(single), ensemble: own(ens), family_json_ensemble: fam.test.network },
  scores,
  cgcnn_minus_page_network_mae: scores.cgcnn.mae - scores.page_network.mae,
  cgcnn_minus_page_network_95ci: [boots[Math.floor(0.025 * boots.length)], boots[Math.floor(0.975 * boots.length)]],
}
writeFileSync(join(run, 'page_net.json'), JSON.stringify(out, null, 1) + '\n', { flag: 'wx' })
console.log(`page check: single ${out.check_page_test_mae.single.toFixed(4)}, ensemble ${out.check_page_test_mae.ensemble.toFixed(4)} (family.json ${fam.test.network})`)
console.log(`${rows.length} records, ${byF.size} formulas (log10 MAE | high tail median pred/true):`)
for (const [k, v] of Object.entries(scores)) console.log(`  ${k.padEnd(14)} ${v.mae.toFixed(4)}  R2 ${v.r2.toFixed(3)}  | tail ${v.rows} rows ${v.median_pred_over_true?.toFixed(2)}`)
console.log(`CGCNN minus page network: ${out.cgcnn_minus_page_network_mae.toFixed(4)} (95% CI ${out.cgcnn_minus_page_network_95ci.map((v) => v.toFixed(4)).join(' to ')})`)
