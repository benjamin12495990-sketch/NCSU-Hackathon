// Checks that src/lib/insulatorDesign.js rebuilds the insulator network's 42 inputs exactly as domains/insulators/prepare.py does:
// every row of public/model/insulators/compounds.json, featurised in JavaScript, against the same row of public/model/insulators/
// nn_data.json (training rows, then held-out rows, each in the order of the data). Prints the largest difference per input and the
// designer's counts. Exit code 1 on any difference above 1e-5. Usage: node scripts/insulator_check.mjs
import { readFileSync } from 'node:fs'
import { EL, featurise, generate, readCompounds, volumeScale } from '../src/lib/insulatorDesign.js'

const read = (p) => JSON.parse(readFileSync(new URL(`../${p}`, import.meta.url), 'utf8'))
const nn = read('public/model/insulators/nn_data.json')
const data = readCompounds(read('public/model/insulators/compounds.json'))
const parts = { train: data.rows.filter((r) => !r.test), test: data.rows.filter((r) => r.test) }
const worst = nn.features.map(() => 0)
let rows = 0, bad = 0
for (const part of ['train', 'test']) {
  if (parts[part].length !== nn[part].X.length) throw new Error(`${part}: ${parts[part].length} rows vs ${nn[part].X.length}`)
  parts[part].forEach((r, i) => {
    const x = featurise(r.counts, r.nsites, r.volume, r.system)
    let rowBad = false
    x.forEach((v, j) => { const d = Math.abs(v - nn[part].X[i][j]); worst[j] = Math.max(worst[j], d); if (d > 1e-5) rowBad = true })
    if (Math.abs(r.y - nn[part].y[i]) > 1e-6) rowBad = true
    rows++; if (rowBad) { bad++; if (bad <= 5) console.log(`MISMATCH ${part} row ${i} ${r.formula}`) }
  })
}
const top = worst.map((d, j) => [nn.features[j], d]).sort((a, b) => b[1] - a[1]).slice(0, 4)
console.log(`${rows} rows rebuilt, ${bad} with an input more than 1e-5 off. Largest differences: ${top.map(([f, d]) => `${f} ${d.toExponential(1)}`).join(', ')}`)
const g = generate(data)
console.log(`designer: ${g.stats.parents} parents, ${g.stats.swapsTried} swaps tried, ${g.stats.distinct} distinct candidates ` +
  `(${g.candidates.length} new, ${g.checks.length} already calculated by Materials Project); excluded ${JSON.stringify(g.stats.excluded)}`)
// Volume rule on the Materials Project matches: median |ln(guess / MP)| for three rules.
const med = (xs) => { const s = [...xs].sort((a, b) => a - b); return s[Math.floor(s.length / 2)] }
const mpV = (c) => med(c.mp.map((m) => m.volume))
const cubes = (k) => Object.entries(k).reduce((t, [e, n]) => t + n * EL[e][5] ** 3, 0)
const rules = {
  'keep the volume': (c) => c.parent.volume,
  'scale by summed radius cubes': (c) => c.parent.volume * cubes(c.counts) / cubes(c.parent.counts),
  'cube of summed radii (used)': (c) => c.parent.volume * volumeScale(c.parent.counts, c.counts),
}
for (const [name, f] of Object.entries(rules)) console.log(`volume, ${name}: median |ln(guess/MP)| ${med(g.checks.map((c) => Math.abs(Math.log(f(c) / mpV(c))))).toFixed(3)}`)
if (bad) process.exit(1)
