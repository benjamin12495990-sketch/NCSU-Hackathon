import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { changedLabel, nearestWithStructure, nudgedCell, orderedCell, structureFor } from './electrolyteCell.js'

const data = JSON.parse(readFileSync(new URL('../../public/model/electrolytes/structures.json', import.meta.url), 'utf8'))
const model = JSON.parse(readFileSync(new URL('../../public/pipeline/electrolyte_model.json', import.meta.url), 'utf8'))

test('every exported structure is a valid cell whose volume is positive', () => {
  for (const [id, s] of Object.entries(data.structures)) {
    assert.equal(s.X.length, s.E.length, id)
    const [a, b, c] = s.L
    const vol = a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])
    assert.ok(vol > 1, `${id} volume ${vol}`)
    assert.ok(['Match', 'Close Match'].includes(s.match), `${id} match ${s.match}`)
  }
})

test('most OBELiX records in the designer have a structure; McHaffie rows have none', () => {
  const ob = model.records.filter((r) => r.source === 'OBELiX')
  const withS = ob.filter((r) => data.structures[r.id])
  assert.ok(withS.length / ob.length > 0.4, `${withS.length} of ${ob.length}`)
  assert.equal(model.records.filter((r) => r.source !== 'OBELiX' && data.structures[r.id]).length, 0)
  assert.deepEqual(structureFor(['nope', withS[0].id], data)?.id, withS[0].id)
  assert.equal(structureFor(['nope'], data), null)
})

test('a swap relabels every atom of the old element; a move relabels the nearest whole number', () => {
  const [id, s] = Object.entries(data.structures).find(([, t]) => !t.P && t.E.filter((e) => e === 'O').length >= 6)
  const nO = s.E.filter((e) => e === 'O').length
  const sw = nudgedCell(s, { kind: 'swap', from: 'O', to: 'S' }, 'k')
  assert.equal(sw.changed, nO, id)
  assert.equal(sw.cell.E.filter((e) => e === changedLabel('O', 'S')).length, nO)
  const mv = nudgedCell(s, { kind: 'move', from: 'O', to: 'S', share: 0.05 }, 'k')
  assert.equal(mv.changed, Math.min(nO, Math.round(0.05 * s.E.length)))
  assert.deepEqual(nudgedCell(s, { kind: 'move', from: 'O', to: 'S', share: 0.05 }, 'k').cell.E, mv.cell.E)
  assert.equal(nudgedCell(s, null).changed, 0)
  assert.deepEqual(nudgedCell(s, null).cell.E, s.E)
})

test('disordered positions are filled in proportion: the drawn cell has the composition of the structure file', () => {
  const count = (E) => E.reduce((m, e) => ({ ...m, [e]: (m[e] ?? 0) + 1 }), {})
  // Li7BiO6 (jqc): 8 Li positions 0.875 filled -> 7 Li.
  assert.deepEqual(count(orderedCell(data.structures.jqc).E), { Li: 7, Bi: 1, O: 6 })
  // LGPS (j8q): 4 positions shared Ge/P half and half -> 2 Ge and 2 P, so Ge 2 and P 4 in all, as in Li20Ge2P4S24.
  const lgps = count(orderedCell(data.structures.j8q).E)
  assert.equal(lgps.Ge, 2)
  assert.equal(lgps.P, 4)
  assert.equal(lgps.S, 24)
  assert.ok(Math.abs(lgps.Li - 20.056) <= 2, `Li ${lgps.Li}`)
  // Across all structures, every element is drawn within one atom per disordered group of the occupancy-weighted count.
  for (const [id, s] of Object.entries(data.structures)) {
    const o = orderedCell(s)
    const want = {}
    s.E.forEach((e, i) => { const sig = s.P?.[i]; if (sig) for (const t of sig.split('|')) { const [el, v] = t.split(':'); want[el] = (want[el] ?? 0) + Number(v) } else want[e] = (want[e] ?? 0) + 1 })
    const got = count(o.E)
    for (const el of Object.keys(want)) assert.ok(Math.abs((got[el] ?? 0) - want[el]) <= o.groups.length + 1e-9, `${id} ${el}: ${got[el]} vs ${want[el]}`)
    assert.deepEqual(orderedCell(s).E, o.E, `${id} is reproducible`)
  }
})

test('a composition without a structure gets the nearest one that has one, with the share of atoms that differ', () => {
  const pool = model.records.map((r) => ({ f: r.fractions, ids: [r.id], name: r.composition }))
  const mch = model.records.find((r) => r.source !== 'OBELiX')
  const near = nearestWithStructure(mch.fractions, pool, data)
  assert.ok(near && data.structures[near.id])
  assert.ok(near.differ > 0 && near.differ <= 1)
  const ob = model.records.find((r) => data.structures[r.id])
  assert.equal(nearestWithStructure(ob.fractions, pool, data).differ, 0)
})
