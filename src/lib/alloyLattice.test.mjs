import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { alloyBlock, latticeConstant, reportedFor, ruleLabel, siteCounts, vecOf, vecPhase, vecRuleCheck } from './alloyLattice.js'

const data = JSON.parse(readFileSync(new URL('../../public/model/materials/alloys.json', import.meta.url), 'utf8'))
const T = data.table
const cantor4 = { Co: 0.25, Cr: 0.25, Fe: 0.25, Ni: 0.25 }
const alHigh = { Al: 0.2, Co: 0.2, Cr: 0.2, Fe: 0.2, Ni: 0.2 }

test('VEC rule: CoCrFeNi FCC, equiatomic AlCoCrFeNi in the two-phase band, the thresholds are Guo 2011', () => {
  assert.ok(Math.abs(vecOf(cantor4, T) - 8.25) < 1e-12)
  assert.equal(vecPhase(vecOf(cantor4, T)), 'FCC')
  assert.ok(Math.abs(vecOf(alHigh, T) - 7.2) < 1e-12)
  assert.equal(vecPhase(vecOf(alHigh, T)), 'FCC+BCC')
  assert.equal(vecPhase(6.86), 'BCC')
  assert.equal(vecPhase(6.87), 'FCC+BCC')
  assert.equal(vecPhase(8.0), 'FCC')
})

test('cell size from the mean metallic radius is close to measured values for well-known alloys', () => {
  // CoCrFeNi is FCC with a about 3.57 Å (literature); hard spheres in contact give it within 2%.
  const a = latticeConstant('FCC', 0.25 * (125.1 + 124.9 + 124.1 + 124.6))
  assert.ok(Math.abs(a - 3.57) / 3.57 < 0.02, `a = ${a}`)
})

test('site counts follow the composition and sum to the number of sites', () => {
  const { counts, maxErrPct } = siteCounts({ Al: 0.1, Co: 0.225, Cr: 0.225, Fe: 0.225, Ni: 0.225 }, 108)
  assert.equal(Object.values(counts).reduce((a, b) => a + b, 0), 108)
  assert.ok(maxErrPct < 100 / 108, `largest error ${maxErrPct} at.%`) // largest remainder: under one site
  assert.deepEqual(siteCounts(cantor4, 108).counts, { Co: 27, Cr: 27, Fe: 27, Ni: 27 })
})

test('the block is reproducible, element-ordered, and holds every site once', () => {
  const b1 = alloyBlock(cantor4, T, 'FCC', 'Co25 Cr25 Fe25 Ni25'), b2 = alloyBlock(cantor4, T, 'FCC', 'Co25 Cr25 Fe25 Ni25')
  assert.deepEqual(b1.X, b2.X)
  assert.equal(b1.sites, 108)
  assert.deepEqual([...new Set(b1.E)], ['Co', 'Cr', 'Fe', 'Ni'])
  assert.equal(new Set(b1.X.map((x) => x.join(','))).size, 108)
  assert.equal(alloyBlock(alHigh, T, 'BCC', 'x').sites, 128)
  assert.throws(() => alloyBlock(cantor4, T, 'HCP', 'x'))
})

test('the rule against the reported structures of the tested alloys: counted, never FCC for BCC on this data', () => {
  const c = vecRuleCheck(data.rows, T)
  assert.ok(c.n > 100)
  assert.equal(c.agree, c.by.FCC.agree + c.by.BCC.agree + c.by['FCC+BCC'].agree)
  assert.equal(c.crossed, 0)
  assert.ok(c.share > 0.6 && c.share < 0.95, `share ${c.share}`)
})

test('labels the rule does not cover are left out; reported structures are counted per composition', () => {
  assert.equal(ruleLabel('BCC+Laves'), null)
  assert.equal(ruleLabel(''), null)
  assert.equal(ruleLabel(' FCC '), 'FCC')
  const g = data.rows[0].g
  const rep = reportedFor(g, data.rows)
  assert.equal(rep.reduce((s, r) => s + r.n, 0), data.rows.filter((r) => r.g === g).length)
})
