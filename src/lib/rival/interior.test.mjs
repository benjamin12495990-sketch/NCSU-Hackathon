// The fair-test script (scripts/rival_interior.mjs): its candidate list is typed by hand, so check the typing, and check the one rule
// that is new, the largest-gap baseline. No simulated run is made here.
import test from 'node:test'
import assert from 'node:assert/strict'
import { compile } from './expr.js'
import { candidateGrid } from './design.js'
import { lawById, symbolOf } from './library.js'
import { CANDIDATES, STRATEGIES, bootstrap, gapPick, label } from '../../../scripts/rival_interior.mjs'

test('22 candidates, each one a real law pair with the right parameter names and a sensible start', () => {
  assert.equal(CANDIDATES.length, 22)
  assert.equal(new Set(CANDIDATES.map((c) => c.id)).size, 22)
  for (const c of CANDIDATES) {
    const law = lawById(c.truth.law)
    assert.ok(law, c.id)
    assert.deepEqual(compile(law.eq, [symbolOf(law)]).params.slice().sort(), Object.keys(c.truth.theta).sort(), c.id)
    assert.ok(c.rivals.includes(c.truth.law), `${c.id}: the true law is on the list`)
    for (const id of c.rivals) assert.ok(lawById(id), `${c.id}: ${id}`)
    assert.equal(c.start.length, 6, c.id)
    assert.ok(c.start.every((x) => x >= c.range.lo && x <= c.range.hi), `${c.id}: start inside the range`)
    assert.ok(c.range.hi > c.range.lo && c.noise.sd > 0, c.id)
    const f = compile(law.eq, [symbolOf(law)])
    const v = f.value([c.start[0]], f.params.map((p) => c.truth.theta[p]))
    assert.ok(Number.isFinite(v) && (!c.logScale || v > 0), `${c.id}: true curve has a value (positive on a log scale) at the first point`)
  }
  assert.deepEqual(STRATEGIES, ['designed', 'gap', 'ends', 'even', 'random'])
})

test('largest gap: far end from a low cluster, the middle once both ends are measured, ties to the lower x', () => {
  const g = candidateGrid(0, 30)
  assert.equal(gapPick([0, 0.5, 1, 1.5, 2, 2.5], g), 30)
  assert.equal(gapPick([0, 0.5, 1, 27, 28.5, 30], g), 14)
  assert.equal(gapPick([0, 30], g), 15)
  const tie = gapPick([0, 15, 30], g) // two equal gaps: the lower one (the grid is rounded to a tenth, so 7.4 or 7.5)
  assert.ok(tie > 7.3 && tie <= 7.5, String(tie))
  assert.equal(gapPick([10, 20], candidateGrid(0, 30)), 0) // the lower end and the upper end are equally far: the lower
})

test('the bootstrap is reproducible and its labels follow the report rule', () => {
  const diffs = [[[1, 1, 0, 1, 1, 1], [1, 0, 1, 1, 1, 1]], [[0, 0, 1, 0, 0, 0]]] // two pairs; the first has two layouts
  let s = 1
  const mk = () => () => { s = (s * 16807) % 2147483647; return s / 2147483647 }
  s = 1; const a = bootstrap(diffs, mk(), true, 200)
  s = 1; const b = bootstrap(diffs, mk(), true, 200)
  assert.deepEqual(a, b)
  assert.equal(label(0.1, 0.3), 'clearly better')
  assert.equal(label(-0.3, -0.1), 'clearly worse')
  assert.equal(label(-0.1, 0.3), 'no clear difference')
})
