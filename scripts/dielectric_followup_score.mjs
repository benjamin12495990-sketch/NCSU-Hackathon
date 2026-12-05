// Scores the dielectric follow-up (gpu/structure/followup_dielectric.py runs this at its end) under the rule in gpu/README.md section 4.
//
//   node scripts/dielectric_followup_score.mjs gpu/runs/dielectric_followup/predictions.json
//
// For every usable check of gpu/structure/dielectric_checks.json (the designer's back-test), the designer's estimate is the parent's
// value plus the predicted change from parent to candidate (estimate() in src/lib/insulatorDesign.js). Made with the page's network (the
// single seed-11 network the page trains, on the page's 42 inputs) and with the average of the crystal networks (on the candidate built
// as the designer builds it), it is compared with Materials Project's value. Primary: mean absolute error of the two estimates, paired
// bootstrap over reduced formulas (2,000 resamples, seed 42); better only if the 95% interval of (crystal minus page) lies below zero.
// Everything else is reported, not decided on. Writes followup_result.json beside the predictions and, for a full run, an aggregate copy
// (no per-check rows) to gpu/structure/dielectric_followup_result.json for the commit.

import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createFamilyEnsemble, createFamilyTrainer } from '../src/lib/nnFamily.js'
import { estimate, generate, readCompounds } from '../src/lib/insulatorDesign.js'

const file = process.argv[2]
if (!file || !existsSync(file)) {
  console.error('usage: node scripts/dielectric_followup_score.mjs <predictions.json from gpu/structure/followup_dielectric.py>')
  process.exit(2)
}
const root = new URL('../', import.meta.url)
const read = (p) => JSON.parse(readFileSync(new URL(p, root), 'utf8'))
const pred = JSON.parse(readFileSync(file, 'utf8'))
const fam = read('public/model/insulators/family.json')
const nn = read('public/model/insulators/nn_data.json')
const fixed = read('gpu/structure/dielectric_checks.json')

const g = generate(readCompounds(read('public/model/insulators/compounds.json')))
const byId = new Map(g.checks.map((c) => [c.id, c]))
const usable = fixed.checks.filter((c) => c.usable)
const rowOf = new Map(pred.rows.map((r) => [r.id, r]))
if (usable.length !== pred.rows.length || usable.some((c) => !rowOf.has(c.id) || !byId.has(c.id))) {
  console.error('the predictions, dielectric_checks.json and the designer\'s current checks do not list the same checks')
  process.exit(1)
}
for (const f of usable) { // the designer still makes these checks exactly as fixed
  const c = byId.get(f.id)
  if (c.parent.id !== f.parent.id || c.from !== f.from || c.to !== f.to || Math.abs(c.volume - f.volume) > 1e-9 || Math.abs(c.parent.y - f.parent.y) > 1e-12) {
    console.error(`${f.id} differs from dielectric_checks.json`)
    process.exit(1)
  }
}

const single = createFamilyTrainer(nn, { ...fam.options })
single.runEpochs(single.totalEpochs)
const ens = createFamilyEnsemble(nn, { ...fam.options, members: fam.members })
ens.runEpochs(ens.totalEpochs)

const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length
const median = (a) => { const s = [...a].sort((p, q) => p - q); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 }
const nSeeds = pred.seeds.length
const items = usable.map((f) => {
  const c = byId.get(f.id), r = rowOf.get(f.id)
  const child = mean(r.child), parent = mean(r.parent)
  const it = {
    id: f.id, key: f.train_key, truth: f.truth, parentY: c.parent.y,
    page_estimate: estimate(c, single.predict), page_ensemble_estimate: estimate(c, ens.predict),
    crystal_estimate: c.parent.y + child - parent, copy_parent: c.parent.y,
    page_direct: single.predict(c.x), crystal_direct: child, crystal_real: r.real ? mean(r.real) : null,
  }
  for (let s = 0; s < nSeeds; s++) it[`crystal_estimate_seed${pred.seeds[s].seed}`] = c.parent.y + r.child[s] - r.parent[s]
  return it
})
const methods = Object.keys(items[0]).filter((k) => !['id', 'key', 'truth', 'parentY', 'crystal_real'].includes(k))

// Paired bootstrap over reduced formulas; the same resamples for every comparison.
const uniq = [...new Set(items.map((i) => i.key))]
const groupOf = new Map(uniq.map((u, k) => [u, k]))
const members = uniq.map(() => [])
items.forEach((it, i) => members[groupOf.get(it.key)].push(i))
let s = 42
const rand = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32 }
const picks = Array.from({ length: 2000 }, () => Array.from({ length: uniq.length }, () => Math.floor(rand() * uniq.length)))
const err = (m, it) => Math.abs(it[m] - it.truth)
const compare = (a, b, keep = () => true) => {
  const inSet = items.map(keep)
  const d = items.map((it) => err(a, it) - err(b, it))
  const n0 = inSet.filter(Boolean).length
  if (!n0) return null
  const boots = picks.map((pk) => { let sum = 0, n = 0; for (const gi of pk) for (const i of members[gi]) if (inSet[i]) { sum += d[i]; n++ } return n ? sum / n : 0 }).sort((p, q) => p - q)
  const lo = boots[Math.floor(0.025 * boots.length)], hi = boots[Math.floor(0.975 * boots.length)]
  return { rows: n0, difference: mean(d.filter((_, i) => inSet[i])), ci95: [lo, hi], verdict: hi < 0 ? 'better' : lo > 0 ? 'worse' : 'not distinguishable' }
}
const score = (m, keep = () => true) => {
  const it = items.filter(keep)
  return { rows: it.length, mae: mean(it.map((i) => err(m, i))), median_error: median(it.map((i) => err(m, i))),
    median_pred_over_true: median(it.map((i) => 10 ** (i[m] - i.truth))) }
}
const tail = (it) => it.truth > Math.log10(30)
const moved = items.filter((i) => Math.abs(i.truth - i.parentY) > 0.1)
const direction = (m) => moved.filter((i) => Math.sign(i[m] - i.parentY) === Math.sign(i.truth - i.parentY)).length
const withReal = (it) => it.crystal_real !== null
const primary = compare('crystal_estimate', 'page_estimate')
const result = {
  about: 'The dielectric follow-up under the rule in gpu/README.md section 4. Errors in log10 of the dielectric constant against Materials ' +
    'Project\'s value for each check. A negative difference favours the first model. Written by scripts/dielectric_followup_score.mjs.',
  pipeline_check_only: pred.quick,
  verdict: primary.verdict,
  primary: { comparison: 'crystal_estimate minus page_estimate (mean absolute error)', ...primary },
  checks: items.length, formulas: uniq.length, above_30: items.filter(tail).length,
  training: { structures_json_sha256: pred.structures_json_sha256, device: pred.device, epochs: pred.epochs,
    weight_decay_sweep: pred.weight_decay_sweep, chosen_weight_decay: pred.chosen_weight_decay, seeds: pred.seeds },
  scores: Object.fromEntries(methods.map((m) => [m, score(m)])),
  reported_not_decided: {
    crystal_estimate_vs_copy_parent: compare('crystal_estimate', 'copy_parent'),
    page_estimate_vs_copy_parent: compare('page_estimate', 'copy_parent'),
    crystal_direct_vs_page_direct: compare('crystal_direct', 'page_direct'),
    crystal_estimate_vs_page_ensemble_estimate: compare('crystal_estimate', 'page_ensemble_estimate'),
    high_tail: { rows: items.filter(tail).length, crystal_estimate_vs_page_estimate: compare('crystal_estimate', 'page_estimate', tail),
      scores: Object.fromEntries(methods.map((m) => [m, score(m, tail)])) },
    direction_of_change: { moved_more_than_0_1: moved.length, page_estimate: direction('page_estimate'), crystal_estimate: direction('crystal_estimate') },
    built_structure_cost: { rows: items.filter(withReal).length, note: 'crystal network, direct value: error on the designer-built structure minus error on the check\'s own structures',
      ...compare('crystal_direct', 'crystal_real', withReal) },
  },
}
const out = join(dirname(file), 'followup_result.json')
writeFileSync(out, JSON.stringify({ ...result, rows: items }, null, 1) + '\n')
if (!pred.quick) {
  const tracked = fileURLToPath(new URL('gpu/structure/dielectric_followup_result.json', root))
  writeFileSync(tracked, JSON.stringify(result, null, 1) + '\n')
}

const f4 = (v) => (v >= 0 ? '+' : '') + v.toFixed(4)
console.log(`\n${pred.quick ? 'PIPELINE CHECK ONLY (--quick): these numbers decide nothing\n' : ''}${items.length} checks, ${uniq.length} formulas, ${items.filter(tail).length} above 30. Mean absolute error, log10:`)
for (const m of methods) { const v = result.scores[m]; console.log(`  ${m.padEnd(30)} ${v.mae.toFixed(4)}  (median ${v.median_error.toFixed(4)})`) }
console.log(`\nPRIMARY: crystal estimate minus page estimate ${f4(primary.difference)}, 95% interval ${f4(primary.ci95[0])} to ${f4(primary.ci95[1])}: ${primary.verdict.toUpperCase()}`)
const r2 = result.reported_not_decided
const line = (name, c) => console.log(`  ${name.padEnd(44)} ${c ? `${f4(c.difference)} (${f4(c.ci95[0])} to ${f4(c.ci95[1])})` : 'n/a'}`)
console.log('Reported, not decided:')
line('crystal estimate vs copying the parent', r2.crystal_estimate_vs_copy_parent)
line('page estimate vs copying the parent', r2.page_estimate_vs_copy_parent)
line('crystal direct vs page direct', r2.crystal_direct_vs_page_direct)
line(`high tail (${r2.high_tail.rows}): crystal vs page estimate`, r2.high_tail.crystal_estimate_vs_page_estimate)
line('cost of the built structure (crystal direct)', r2.built_structure_cost)
console.log(`  high tail median predicted/true: page ${r2.high_tail.scores.page_estimate.median_pred_over_true.toFixed(2)}, crystal ${r2.high_tail.scores.crystal_estimate.median_pred_over_true.toFixed(2)}`)
console.log(`  direction right where the value moved (${moved.length}): page ${r2.direction_of_change.page_estimate}, crystal ${r2.direction_of_change.crystal_estimate}`)
console.log(`\nwrote ${out}${pred.quick ? '' : ' and gpu/structure/dielectric_followup_result.json (commit that one)'}`)
