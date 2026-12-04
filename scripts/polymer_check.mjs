// Checks for the copolymer generator on the polymer page (node scripts/polymer_check.mjs).
// Part 1: src/lib/polymerDesign.js rebuilds EVERY row of public/model/polymers/nn_data.json (514 train, 152 test) from
//         public/model/polymers/monomers.json, and reports the largest absolute difference for each of the 56 inputs.
// Part 2: trains the page's network (createFamilyTrainer with family.json's options, seed 11: the same weights the page gets), runs
//         the generator for a few requests, asserts its rules on every candidate, and prints the top candidates with their evidence
//         and how far the network's prediction sits from the Fox-equation estimate.
import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { designContext, features, generate, isNew, outOfRange, judge, NOT_NEW } from '../src/lib/polymerDesign.js'
import { createFamilyTrainer } from '../src/lib/nnFamily.js'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const read = (p) => JSON.parse(readFileSync(join(root, p), 'utf8'))
const data = read('public/model/polymers/monomers.json')
const nn = read('public/model/polymers/nn_data.json')
const fam = read('public/model/polymers/family.json')
let failures = 0
const fail = (msg) => { failures++; console.log('FAIL', msg) }
const TOL = 1e-5

// ---- Part 1: parity ----------------------------------------------------------------------------
console.log('Part 1: rebuild every row of public/model/polymers/nn_data.json from monomers.json')
const ctx = designContext(data, nn)
const trainRows = ctx.rows.filter((r) => r.split === 'train'), testRows = ctx.rows.filter((r) => r.split === 'test')
if (trainRows.length !== nn.train.X.length || testRows.length !== nn.test.X.length) {
  fail(`row counts: monomers.json ${trainRows.length}/${testRows.length}, nn_data.json ${nn.train.X.length}/${nn.test.X.length}`)
}
const worst = new Array(nn.features.length).fill(0)
const worstAt = new Array(nn.features.length).fill('')
let rebuilt = 0, exact = 0
const notRebuilt = []
for (const [side, rows] of [['train', trainRows], ['test', testRows]]) {
  rows.forEach((r, k) => {
    const ref = nn[side]
    if (ref.y[k] !== r.tg || ref.g[k] !== r.g) { notRebuilt.push(`${side} ${k}: Tg or group differs`); return }
    const x = features(ctx, r.a, r.b, r.xa, r.g)
    let same = true
    x.forEach((v, c) => {
      const d = Math.abs(v - ref.X[k][c])
      if (d !== 0) same = false
      if (d > worst[c]) { worst[c] = d; worstAt[c] = `${side} row ${k}` }
    })
    rebuilt++
    if (same) exact++
  })
}
console.log(`  rebuilt ${rebuilt} of ${nn.train.X.length + nn.test.X.length} rows; ${exact} identical in every input`)
if (notRebuilt.length) { fail(`${notRebuilt.length} rows not rebuilt`); notRebuilt.forEach((s) => console.log('   ', s)) }
console.log('  largest absolute difference per input:')
nn.features.forEach((f, c) => console.log(`    ${f.padEnd(26)} ${worst[c].toExponential(2)}${worst[c] > 0 ? `  (${worstAt[c]})` : ''}`))
const maxAll = Math.max(...worst)
console.log(`  overall maximum: ${maxAll.toExponential(2)} (tolerance ${TOL})`)
if (maxAll > TOL) fail(`parity: ${maxAll} > ${TOL}`)

// ---- Part 2: the generator with the page's network ---------------------------------------------
console.log('\nPart 2: generator with the page\'s network (family.json options, seed 11)')
const t0 = Date.now()
const net = createFamilyTrainer(nn, { ...fam.options })
while (!net.done) net.runEpochs(10)
const predict = (row) => net.predict(row)
let mae = 0
nn.test.X.forEach((x, i) => { mae += Math.abs(predict(x) - nn.test.y[i]) / nn.test.y.length })
const mixCol = nn.features.indexOf('mix_4x(1-x)'), foxCol = nn.features.indexOf('fox_tg_from_train'), foxOn = nn.features.indexOf('fox_available')
const copoTest = nn.test.X.map((x, i) => i).filter((i) => nn.test.X[i][mixCol] > 0)
const maeOf = (idx, f) => idx.reduce((s, i) => s + Math.abs(f(i) - nn.test.y[i]), 0) / idx.length
const foxTest = copoTest.filter((i) => nn.test.X[i][foxOn] === 1)
console.log(`  trained in ${((Date.now() - t0) / 1000).toFixed(1)} s; held-out MAE ${mae.toFixed(2)} K on ${nn.test.y.length} rows; ` +
  `${maeOf(copoTest, (i) => predict(nn.test.X[i])).toFixed(2)} K on the ${copoTest.length} held-out true copolymers`)
console.log(`  on the ${foxTest.length} held-out copolymers with a Fox estimate: network ${maeOf(foxTest, (i) => predict(nn.test.X[i])).toFixed(2)} K, ` +
  `Fox equation alone ${maeOf(foxTest, (i) => nn.test.X[i][foxCol]).toFixed(2)} K`)
const q = fam.interval.q
const outsideTol = fam.subsets.find((t) => t.name === 'True copolymers').network
console.log(`  far limit ${ctx.far.limit.toFixed(2)} (${Math.round(100 * 0.95)}th percentile of ${ctx.far.rows} training copolymer rows' distance to another pair; median ${ctx.far.median.toFixed(2)}, max ${ctx.far.max.toFixed(2)}); outside tolerance ${outsideTol} K`)
const requests = [
  { target: 330, direction: 'near', scope: 'copolymer' },
  { target: 300, direction: 'atLeast', scope: 'copolymer' },
  { target: 300, direction: 'atMost', scope: 'copolymer' },
  { target: 360, direction: 'near', scope: 'all' },
  { target: 420, direction: 'atLeast', scope: 'all' },
]
const fmt = (c) => {
  const nb = c.nearest.map((n) => `${ctx.monomers[n.row.a].name}/${ctx.monomers[n.row.b].name} x=${n.row.xa.toFixed(2)} ${n.row.tg.toFixed(0)} K (d ${n.distance.toFixed(2)}, ID ${n.row.ids.join('+')}, ${n.row.split})`).join('; ')
  const homo = c.homo.map((h, k) => `${c.names[k]}: ${h.length ? h.map((t) => `${t.tg.toFixed(0)} K${t.inFox ? '' : ' (not in Fox)'}`).join(', ') : 'none'}`).join(' | ')
  return `tier ${c.tier}${c.far ? ' FAR' : ''}${c.outside ? ' OUTSIDE' : ''} (near ${c.nearTrain.toFixed(2)}) ${c.names[0]} ${Math.round(c.x * 100)}% + ${c.names[1]} ${Math.round((1 - c.x) * 100)}%: predicted ${c.pred.toFixed(1)} K ` +
    `(90%: ${c.lower.toFixed(0)} to ${c.upper.toFixed(0)} K), Fox ${c.fox == null ? 'n/a' : c.fox.toFixed(1)} K\n        nearest: ${nb}\n        homopolymer Tg: ${homo}`
}
for (const s of requests) {
  const a = generate(ctx, { ...s, limit: 10, outsideTol }, predict, q)
  const b = generate(ctx, { ...s, limit: 10, outsideTol }, predict, q)
  if (JSON.stringify(a.candidates.map((c) => [c.key, c.x, c.pred])) !== JSON.stringify(b.candidates.map((c) => [c.key, c.x, c.pred]))) fail('not deterministic')
  const st = a.stats
  console.log(`\n  ${s.direction} ${s.target} K, scope ${s.scope}: ${st.pairs} pairs (tiers ${JSON.stringify(st.byTier)}), ${st.tried} ratios; ` +
    `excluded ${JSON.stringify(st.excluded)}; kept ${st.keptRatios} ratios in ${st.keptPairs} pairs ${JSON.stringify(st.keptByTier)}, flagged ${JSON.stringify(st.flaggedByTier)}; ` +
    `predictions of in-range new ratios ${st.predRange ? st.predRange.map((v) => v.toFixed(0)).join(' to ') : 'none'} K`)
  console.log(`    most common reasons for out of range: ${st.reasons.slice(0, 4).map((r) => `${r.feature} (${r.n})`).join(', ')}`)
  for (const c of a.candidates) {
    // Rules on every candidate.
    if (!isNew(ctx, c.a, c.b, c.x)) fail(`${c.key} x=${c.x} is not new`)
    if (ctx.pairRows.get(c.key)?.some((r) => Math.abs(r.xa - c.x) < NOT_NEW - 1e-9)) fail(`${c.key} x=${c.x} within ${NOT_NEW} of a measured ratio`)
    if (outOfRange(ctx, c.row).length) fail(`${c.key} has inputs outside the training range`)
    if (JSON.stringify(features(ctx, c.a, c.b, c.x)) !== JSON.stringify(c.row)) fail(`${c.key} inputs not reproducible`)
    if (!judge(c.pred, q, s.target, s.direction).passes) fail(`${c.key} does not meet the target`)
    if (c.a === c.b) fail('a homopolymer was proposed')
  }
  a.candidates.slice(0, 3).forEach((c, i) => console.log(`    ${i + 1}. ${fmt(c)}`))
}

// How far the network sits from the Fox estimate on the candidates that have one (all kept ratios of the copolymer scope).
const all = generate(ctx, { target: 0, direction: 'atLeast', scope: 'copolymer', limit: 100000, outsideTol }, predict, 0)
const withFox = all.candidates.filter((c) => c.fox != null)
if (withFox.length) {
  const diffs = withFox.map((c) => c.pred - c.fox).sort((p, r) => p - r)
  console.log(`\n  best ratio of each pair (scope copolymer, ${all.candidates.length} pairs): ${withFox.length} have a Fox estimate; ` +
    `network minus Fox: median ${diffs[diffs.length >> 1].toFixed(1)} K, range ${diffs[0].toFixed(1)} to ${diffs.at(-1).toFixed(1)} K`)
}

console.log(failures ? `\n${failures} check(s) FAILED` : '\nAll checks passed.')
process.exit(failures ? 1 : 0)
