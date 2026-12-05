// Scores the insulator page's own network on the test records of a crystal-structure dielectric run, for a like-for-like comparison.
//
//   node scripts/dielectric_page_net.mjs gpu/runs/structure/<run folder>                 -> <run folder>/page_net.json
//   node scripts/dielectric_page_net.mjs <run of seed 11> <run of seed 12> <run of seed 13> -> dielectric_compare_3runs.json beside them
//
// gpu/structure/train_dielectric.py writes test_rows.json in its run folder: the Materials Project records whose reduced formula is
// one of the page's 213 held-out compounds (and that the page's 42 inputs can describe), with log10 of Materials Project's current
// dielectric constant, the crystal network's prediction and the trees' prediction. This trains the page's network exactly as the page
// does (public/model/insulators/nn_data.json, family.json's options, seed 11), and the five-network ensemble family.json's test number
// comes from, then scores both on those records and writes page_net.json beside them.
// The page's network learned from 843 compounds with the 2017 values; the two others learned from about 5,700 Materials Project records.
// So the difference mixes more data with the structure; the trees in the same file (more data, no structure) separate the two.
// With several runs (seeds), each run is scored, and so is the average of their predictions (cgcnn_mean): the verdict in gpu/README.md
// uses cgcnn_mean. Every comparison uses the same 2,000 bootstrap resamples of reduced formulas (seed 42).

import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { createFamilyEnsemble, createFamilyTrainer, familyMetrics } from '../src/lib/nnFamily.js'
import { featurise, parse, reducedKey, systemOf } from '../src/lib/insulatorDesign.js'

const runs = process.argv.slice(2)
if (!runs.length || runs.some((r) => !existsSync(join(r, 'test_rows.json')))) {
  console.error('usage: node scripts/dielectric_page_net.mjs <run folder with test_rows.json> [more run folders: other seeds]')
  process.exit(2)
}
const root = new URL('../', import.meta.url)
const read = (p) => JSON.parse(readFileSync(new URL(p, root), 'utf8'))
const fam = read('public/model/insulators/family.json')
const nn = read('public/model/insulators/nn_data.json')
const runRows = runs.map((r) => JSON.parse(readFileSync(join(r, 'test_rows.json'), 'utf8')).rows)
const rows = runRows[0]
for (const [k, rr] of runRows.entries()) {  // the same records in the same order, and the same trees, in every run
  if (rr.length !== rows.length || rr.some((r, i) => r.jid !== rows[i].jid || Math.abs(r.trees - rows[i].trees) > 1e-9)) {
    console.error(`${runs[k]} has other test records or other tree predictions than ${runs[0]}`)
    process.exit(1)
  }
}

const single = createFamilyTrainer(nn, { ...fam.options })
single.runEpochs(single.totalEpochs)
const ens = createFamilyEnsemble(nn, { ...fam.options, members: fam.members })
ens.runEpochs(ens.totalEpochs)
const own = (net) => familyMetrics(nn.test.X.map((x) => net.predict(x)), nn.test.y).mae

const X = rows.map((r) => featurise(parse(r.formula), r.nsites, r.volume, systemOf(r.space_group)))
const y = rows.map((r) => r.y)
const pred = { page_network: X.map((x) => single.predict(x)), page_ensemble: X.map((x) => ens.predict(x)), trees: rows.map((r) => r.trees) }
const nets = []
runRows.forEach((rr, k) => { const name = runs.length > 1 ? `cgcnn_${basename(runs[k])}` : 'cgcnn'; pred[name] = rr.map((r) => r.cgcnn); nets.push(name) })
if (runs.length > 1) { pred.cgcnn_mean = rows.map((_, i) => runRows.reduce((t, rr) => t + rr[i].cgcnn, 0) / runRows.length); nets.push('cgcnn_mean') }
const median = (a) => { const s = [...a].sort((p, q) => p - q); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 }
const tail = (p) => { const k = y.map((v, i) => i).filter((i) => y[i] > Math.log10(30)); return { rows: k.length, median_pred_over_true: k.length ? median(k.map((i) => 10 ** (p[i] - y[i]))) : null } }
const scores = Object.fromEntries(Object.entries(pred).map(([k, p]) => [k, { ...familyMetrics(p, y), ...tail(p) }]))

// Paired bootstrap over reduced formulas (test_rows.json's formula is the cell's, e.g. Ge8), the same resamples for every comparison:
// mean absolute error of a minus that of b, and its 95% interval.
const keys = rows.map((r) => reducedKey(parse(r.formula)))
const uniq = [...new Set(keys)]
const members = uniq.map((u) => keys.flatMap((k, i) => (k === u ? [i] : [])))
const picks = []
let s = 42
const rand = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32 }
for (let b = 0; b < 2000; b++) picks.push(Array.from({ length: uniq.length }, () => Math.floor(rand() * uniq.length)))
const compare = (a, b) => {
  const d = y.map((v, i) => Math.abs(pred[a][i] - v) - Math.abs(pred[b][i] - v))
  const boots = picks.map((pk) => { let sum = 0, n = 0; for (const g of pk) for (const i of members[g]) { sum += d[i]; n++ } return sum / n }).sort((p, q) => p - q)
  const lo = boots[Math.floor(0.025 * boots.length)], hi = boots[Math.floor(0.975 * boots.length)]
  return { difference: scores[a].mae - scores[b].mae, ci95: [lo, hi], verdict: hi < 0 ? 'better' : lo > 0 ? 'worse' : 'not distinguishable' }
}
const comparisons = Object.fromEntries(nets.flatMap((n) => [[`${n} vs page_network`, compare(n, 'page_network')], [`${n} vs trees`, compare(n, 'trees')]]))
const out = {
  about: 'The insulator page\'s network (single seed-11 network, as the page trains it, and family.json\'s five-network ensemble) and the crystal ' +
    'network run(s) scored on the same test records (test_rows.json). Errors in log10 of the dielectric constant against Materials Project\'s ' +
    'current values. A negative difference favours the first model. Written by scripts/dielectric_page_net.mjs.',
  runs: runs.map((r) => basename(r)), rows: rows.length, formulas: uniq.length,
  check_page_test_mae: { single: own(single), ensemble: own(ens), family_json_ensemble: fam.test.network },
  scores, comparisons,
}
const target = runs.length > 1 ? join(dirname(runs[0]), `dielectric_compare_${runs.length}runs.json`) : join(runs[0], 'page_net.json')
writeFileSync(target, JSON.stringify(out, null, 1) + '\n', { flag: 'wx' })
console.log(`page check: single ${out.check_page_test_mae.single.toFixed(4)}, ensemble ${out.check_page_test_mae.ensemble.toFixed(4)} (family.json ${fam.test.network})`)
console.log(`${rows.length} records, ${uniq.length} formulas (log10 MAE | high tail median pred/true):`)
for (const [k, v] of Object.entries(scores)) console.log(`  ${k.padEnd(40)} ${v.mae.toFixed(4)}  R2 ${v.r2.toFixed(3)}  | tail ${v.rows} rows ${v.median_pred_over_true?.toFixed(2)}`)
for (const [k, v] of Object.entries(comparisons)) console.log(`  ${k.padEnd(52)} ${v.difference >= 0 ? '+' : ''}${v.difference.toFixed(4)} (95% CI ${v.ci95.map((x) => x.toFixed(4)).join(' to ')}): ${v.verdict}`)
console.log(`wrote ${target}`)
