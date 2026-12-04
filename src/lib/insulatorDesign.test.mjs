import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { EL, OX, TOXIC, backtest, balancedStates, conformalQ, estimate, formulaOf, generate, outside, parse, readCompounds, reducedKey, relatives, trainingRange, volumeScale } from './insulatorDesign.js'

const read = (p) => JSON.parse(readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8'))
const nn = read('public/model/insulators/nn_data.json')
const data = readCompounds(read('public/model/insulators/compounds.json'))
const g = generate(data)

test('the inputs rebuilt in JavaScript match nn_data.json on every row, training and held out', () => {
  for (const part of ['train', 'test']) {
    const rows = data.rows.filter((r) => r.test === (part === 'test'))
    assert.equal(rows.length, nn[part].X.length, part)
    rows.forEach((r, i) => {
      r.x.forEach((v, j) => assert.ok(Math.abs(v - nn[part].X[i][j]) < 1e-5, `${part} ${i} ${r.formula} ${nn.features[j]}: ${v} vs ${nn[part].X[i][j]}`))
      assert.ok(Math.abs(r.y - nn[part].y[i]) < 1e-6)
    })
  }
})

test('charge balance with common oxidation states', () => {
  assert.deepEqual(balancedStates({ Ba: 1, Ti: 1, O: 3 }), [{ Ba: 2, Ti: 4, O: -2 }])
  assert.equal(balancedStates({ Fe: 1, Si: 1 }).length, 0) // an intermetallic
  assert.ok(balancedStates({ Tl: 1, Al: 1, F: 4 }).some((st) => st.Tl === 1))
  const ids = new Set(g.candidates.map((c) => `${c.parent.formula}:${c.from}>${c.to}`))
  for (const bad of ['AlTlF4:Tl>B', 'SnCl2:Sn>C', 'Si3N4:N>Bi', 'AlTlF4:Tl>In']) assert.ok(!ids.has(bad), bad)
  assert.ok(g.stats.excluded.chargeChanged > 0 && g.stats.excluded.unbalanced > 0)
})

test('formulas are read as prepare.py reads them', () => {
  assert.deepEqual(parse('Ba(SbO3)2'), { Ba: 1, Sb: 2, O: 6 })
  assert.equal(reducedKey(parse('Mg(HO)2')), 'H2Mg1O2')
  assert.equal(formulaOf({ Ba: 2, Ti: 2, O: 6 }), 'BaTiO3')
  assert.throws(() => parse('Ba Ti'))
})

test('every candidate is one same-group swap of a known compound, new, without hydrogen, with the anion kept the anion', () => {
  const known = new Set(data.rows.map((r) => r.key))
  assert.ok(g.candidates.length > 1000 && g.checks.length > 100, `${g.candidates.length} candidates, ${g.checks.length} checks`)
  for (const c of [...g.candidates, ...g.checks]) {
    assert.ok(!known.has(c.key), `${c.formula} is not new`)
    assert.ok(!c.counts.H && !c.parent.counts.H)
    assert.equal(EL[c.from][2], EL[c.to][2], `${c.from} and ${c.to} share a group`)
    assert.ok(c.parent.counts[c.from] && !c.parent.counts[c.to] && c.counts[c.to] === c.parent.counts[c.from])
    assert.equal(c.nsites, c.parent.nsites)
    assert.equal(c.system, c.parent.system)
    for (const e of Object.keys(c.parent.counts).filter((k) => k !== c.from)) {
      assert.equal(Math.sign(EL[c.to][3] - EL[e][3]), Math.sign(EL[c.from][3] - EL[e][3]), `${c.formula} from ${c.parent.formula}: ${c.to} vs ${e}`)
      assert.notEqual(EL[c.to][3], EL[e][3])
    }
    assert.ok(Math.abs(c.volume - c.parent.volume * volumeScale(c.parent.counts, c.counts)) < 1e-9)
    // Charges balance in the parent with the old element in a state the new one commonly takes, so the candidate balances too.
    assert.ok(balancedStates(c.parent.counts).some((st) => OX[c.to].includes(st[c.from])), `${c.formula} from ${c.parent.formula}`)
    assert.ok(balancedStates(c.counts).length > 0, `${c.formula} balances`)
  }
  // One entry per reduced formula, sites and crystal system; checks are exactly the ones Materials Project calculated.
  const ids = [...g.candidates, ...g.checks].map((c) => c.id)
  assert.equal(new Set(ids).size, ids.length)
  assert.ok(g.candidates.every((c) => !data.mp.has(c.id)) && g.checks.every((c) => data.mp.get(c.id) === c.mp))
  // Same input, same output.
  assert.deepEqual(generate(data).candidates.map((c) => c.id), g.candidates.map((c) => c.id))
})

test('the toxic-element switch leaves out every compound with one of those elements', () => {
  const safe = generate(data, { allowed: (el) => !TOXIC.includes(el) })
  assert.ok(safe.candidates.length > 0 && safe.candidates.length < g.candidates.length)
  assert.ok(safe.candidates.every((c) => Object.keys(c.counts).every((el) => !TOXIC.includes(el))))
  assert.ok(safe.stats.excluded.notAllowed > 0)
})

test('the volume guess beats keeping the parent volume on the compounds Materials Project calculated', () => {
  const med = (xs) => { const s = [...xs].sort((a, b) => a - b); return s[Math.floor(s.length / 2)] }
  const mpV = (c) => med(c.mp.map((m) => m.volume))
  const used = med(g.checks.map((c) => Math.abs(Math.log(c.volume / mpV(c)))))
  const kept = med(g.checks.map((c) => Math.abs(Math.log(c.parent.volume / mpV(c)))))
  assert.ok(used < kept && used < 0.06, `guess ${used} vs keeping ${kept}`)
})

test('a network that rates every compound alike makes the estimate the parent value, and the back-test says so', () => {
  const flat = () => 1.234
  const c = g.checks[0]
  assert.ok(Math.abs(estimate(c, flat) - c.parent.y) < 1e-12)
  const bt = backtest(g.checks, flat)
  assert.equal(bt.n, g.checks.length)
  assert.ok(Math.abs(bt.medianErr - bt.medianParentErr) < 1e-12)
  assert.equal(bt.closerThanParent, 0)
  assert.equal(bt.direction.estimate, 0)
  assert.ok(bt.direction.moved > 0 && bt.direction.heavier > bt.direction.moved / 2)
})

test('the interval rule, the training range and the relatives', () => {
  assert.equal(conformalQ([0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1.0]), 1.0)
  assert.equal(conformalQ(Array.from({ length: 99 }, (_, i) => i + 1)), 90)
  const range = trainingRange(nn.train.X)
  assert.equal(nn.train.X.filter((x) => outside(x, range).length).length, 0)
  assert.ok(g.candidates.some((c) => outside(c.x, range).length > 0), 'some candidates leave the training range')
  const c = g.candidates.find((k) => k.parent.formula === 'BaTiO3') ?? g.candidates[0]
  const rel = relatives(c, data.rows)
  assert.ok(rel.length > 0)
  for (const { r } of rel) assert.ok(r.nsites === c.nsites && r.system === c.system)
})
