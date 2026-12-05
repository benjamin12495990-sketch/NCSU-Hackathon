// Which compounds the crystal-structure dielectric run (gpu/structure/train_dielectric.py) must keep out of training.
//
//   node scripts/dielectric_holdout.mjs > gpu/structure/dielectric_holdout.json
//
// test:     the reduced formulas of the insulator page's 213 held-out compounds, so the new network is scored on the same compounds
//           as the page's network (whose test error is the 0.121 log10 on the page).
// backtest: every reduced formula the insulator designer can propose (its candidates and its checks), so its back-test against
//           Materials Project stays independent if the new network is ever used to score candidates.
// Formulas are written as train_structure.reduced_formula writes them: elements in sorted order, reduced counts, no 1s ('BaO3Ti').

import { readFileSync } from 'node:fs'
import { generate, readCompounds } from '../src/lib/insulatorDesign.js'

const doc = JSON.parse(readFileSync(new URL('../public/model/insulators/compounds.json', import.meta.url), 'utf8'))
const data = readCompounds(doc)
const g = generate(data)
const gcd = (a, b) => (b ? gcd(b, a % b) : a)
const key = (counts) => {
  const els = Object.keys(counts).sort()
  const n = els.map((e) => Math.round(counts[e]))
  const d = n.reduce(gcd)
  return els.map((e, i) => `${e}${n[i] / d > 1 ? n[i] / d : ''}`).join('')
}
const test = [...new Set(data.rows.filter((r) => r.test).map((r) => key(r.counts)))].sort()
const testSet = new Set(test)
const backtest = [...new Set([...g.candidates, ...g.checks].map((c) => key(c.counts)))].filter((k) => !testSet.has(k)).sort()
process.stdout.write(JSON.stringify({
  about: 'Reduced formulas kept out of training by gpu/structure/train_dielectric.py. test: the insulator page\'s held-out compounds ' +
    '(public/model/insulators/compounds.json, test = 1). backtest: every formula the insulator designer can propose (candidates and ' +
    'checks of src/lib/insulatorDesign.js generate()), minus those already in test. Written by scripts/dielectric_holdout.mjs.',
  test_formulas: test,
  backtest_formulas: backtest,
}, null, 1) + '\n')
