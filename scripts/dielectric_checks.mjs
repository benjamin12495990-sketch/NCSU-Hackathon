// The test set of the dielectric follow-up (gpu/structure/followup_dielectric.py), fixed before any of its training.
//
//   node scripts/dielectric_checks.mjs > gpu/structure/dielectric_checks.json
//
// The insulator designer's own back-test: every designed compound (one same-group swap away from a known compound) that Materials
// Project has already calculated, with the same reduced formula, number of sites and crystal system (generate().checks in
// src/lib/insulatorDesign.js; 263). The truth is the median of those records' values, as on the page. A check is usable when the page
// has its parent's structure (public/model/insulators/structures/, the structure the designer's 3D view draws), and that structure has
// the parent's composition at its number of sites, and the swapped element is on it. Usable checks are the follow-up's test set; the
// others are listed with the reason. Every check's formula is asserted to be kept out of training by dielectric_holdout.json.

import { readFileSync } from 'node:fs'
import { generate, readCompounds } from '../src/lib/insulatorDesign.js'
import { chunkOf, composition, countsAt } from '../src/lib/insulatorStructure.js'

const root = new URL('../', import.meta.url)
const read = (p) => JSON.parse(readFileSync(new URL(p, root), 'utf8'))
const data = readCompounds(read('public/model/insulators/compounds.json'))
const g = generate(data)
const chunks = Array.from({ length: 8 }, (_, k) => read(`public/model/insulators/structures/s${k}.json`).structures)
const hold = read('gpu/structure/dielectric_holdout.json')
const excluded = new Set([...hold.test_formulas, ...hold.backtest_formulas])
const gcd = (a, b) => (b ? gcd(b, a % b) : a)
const trainKey = (counts) => { // train_structure.reduced_formula's form: BaO3Ti
  const els = Object.keys(counts).sort()
  const n = els.map((e) => Math.round(counts[e]))
  const d = n.reduce(gcd)
  return els.map((e, i) => `${e}${n[i] / d > 1 ? n[i] / d : ''}`).join('')
}
const median = (a) => { const s = [...a].sort((p, q) => p - q); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 }
const same = (a, b) => Object.keys(a).length === Object.keys(b).length && Object.keys(a).every((k) => a[k] === b[k])

const checks = g.checks.map((c) => {
  if (!excluded.has(trainKey(c.counts))) throw new Error(`${c.formula} is not kept out of training by dielectric_holdout.json`)
  const s = chunks[chunkOf(c.parent.id)][c.parent.id]
  let reason = null
  if (!s) reason = 'no stored parent structure'
  else if (!same(composition(s.E), countsAt(c.parent.counts, c.parent.nsites) ?? {})) reason = 'stored structure has another composition'
  else if (!s.E.includes(c.from)) reason = 'swapped element not on the stored structure'
  return {
    id: c.id, formula: c.formula, train_key: trainKey(c.counts), from: c.from, to: c.to, scale: c.scale, volume: c.volume,
    nsites: c.nsites, system: c.system,
    parent: { formula: c.parent.formula, id: c.parent.id, nsites: c.parent.nsites, volume: c.parent.volume, sg: c.parent.sg, y: c.parent.y },
    truth: median(c.mp.map((m) => m.y)), mp: c.mp.map((m) => m.id), usable: !reason, reason,
  }
})
const usable = checks.filter((c) => c.usable)
process.stdout.write(JSON.stringify({
  about: 'The test set of the dielectric follow-up, fixed before its training: the insulator designer\'s back-test checks (designed ' +
    'compounds Materials Project has calculated in the same formula, sites and crystal system), with their parent and the truth (median ' +
    'log10 value of the matching records). usable: the page stores the parent\'s structure with its composition, so the candidate can be ' +
    'built as the designer builds it. Written by scripts/dielectric_checks.mjs from public/model/insulators/.',
  counts: { checks: checks.length, usable: usable.length, usable_formulas: new Set(usable.map((c) => c.train_key)).size,
    usable_above_30: usable.filter((c) => c.truth > Math.log10(30)).length,
    not_usable: Object.fromEntries([...new Set(checks.filter((c) => !c.usable).map((c) => c.reason))].map((r) => [r, checks.filter((c) => c.reason === r).length])) },
  checks,
}, null, 1) + '\n')
