import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { generate, readCompounds } from './insulatorDesign.js'
import { CHUNKS, candidateCell, cellVolume, chunkOf, chunkPath, composition, countsAt, newStyleId, swapLabel, viewerCell } from './insulatorStructure.js'

const read = (p) => JSON.parse(readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8'))
const g = generate(readCompounds(read('public/model/insulators/compounds.json')))
const chunks = Array.from({ length: CHUNKS }, (_, k) => read(`public/${chunkPath(k)}`))

// Every candidate whose parent has a shipped structure, with that structure (looked up the way the page does).
const pairs = g.candidates.flatMap((c) => {
  const s = chunks[chunkOf(c.parent.id)].structures[c.parent.id]
  return s ? [{ c, s }] : []
})

// The four promises of the picture, checked on one candidate.
function checkCell(c, s) {
  const built = candidateCell(s, c)
  assert.deepEqual(composition(built.E), countsAt(c.counts, c.nsites), `${c.formula} from ${c.parent.id}: composition`)
  assert.ok(Math.abs(built.volume / (c.parent.volume * c.scale) - 1) < 1e-6, `${c.formula}: volume ${built.volume} vs ${c.parent.volume * c.scale}`)
  assert.equal(built.E.length, s.E.length)
  s.E.forEach((e, i) => {
    if (e === c.from) assert.equal(built.E[i], c.to, `${c.formula}: site ${i} was ${c.from}`)
    else assert.equal(built.E[i], e, `${c.formula}: site ${i} unchanged`)
    assert.deepEqual(built.X[i], s.X[i], 'positions are fractional and kept')
  })
  assert.equal(built.swapped.length, s.E.filter((e) => e === c.from).length)
  // Uniform scaling: every lattice vector grows by the same factor, so the angles are kept.
  built.L.forEach((row, i) => row.forEach((v, j) => assert.ok(Math.abs(v - s.L[i][j] * built.factor) < 1e-12)))
  return built
}

test('a hand-made cell: Sr on both Ba sites of a two-formula-unit BaO, scaled to the guessed volume', () => {
  const s = { id: 'mp-x', sg: 'P1', L: [[4, 0, 0], [0, 4, 0], [0, 0, 8]], X: [[0, 0, 0], [0.5, 0.5, 0.5], [0.5, 0.5, 0], [0, 0, 0.5]], E: ['Ba', 'Ba', 'O', 'O'] }
  const c = { formula: 'SrO', counts: { Sr: 1, O: 1 }, nsites: 4, from: 'Ba', to: 'Sr', scale: 0.8, volume: 130 * 0.8, parent: { id: 'mp-x', volume: 130 } }
  const built = checkCell(c, s)
  assert.deepEqual(built.E, ['Sr', 'Sr', 'O', 'O'])
  assert.ok(Math.abs(built.storedVolume - 128) < 1e-12)
  assert.ok(Math.abs(built.factor - Math.cbrt(104 / 128)) < 1e-12)
  // The viewer's cell: the swapped-in atoms first and labelled, positions moved with them.
  const v = viewerCell(built, c)
  assert.deepEqual(v.E, [swapLabel(c), swapLabel(c), 'O', 'O'])
  assert.deepEqual(v.X, s.X)
  assert.equal(swapLabel(c), 'Sr (in place of Ba)')
})

test('the viewer cell puts the swapped atoms first without moving any atom', () => {
  const s = { L: [[3, 0, 0], [0, 3, 0], [0, 0, 3]], X: [[0, 0, 0], [0.5, 0.5, 0.5], [0.1, 0.2, 0.3]], E: ['O', 'Ti', 'O'] }
  const c = { formula: 'ZrO2', counts: { Zr: 1, O: 2 }, nsites: 3, from: 'Ti', to: 'Zr', scale: 1.2, volume: 27 * 1.2, parent: { volume: 27 } }
  const v = viewerCell(checkCell(c, s), c)
  assert.deepEqual(v.E, ['Zr (in place of Ti)', 'O', 'O'])
  assert.deepEqual(v.X, [[0.5, 0.5, 0.5], [0, 0, 0], [0.1, 0.2, 0.3]])
})

test('every candidate built from its parent\'s shipped structure: composition, volume, swapped and kept sites', () => {
  assert.ok(pairs.length > 2500, `${pairs.length} of ${g.candidates.length} candidates have a structure`)
  for (const { c, s } of pairs) checkCell(c, s)
})

test('the shipped structures: one per parent at most, valid, wrapped, rounded, with the parent\'s formula and sites', () => {
  const parents = new Map(g.candidates.map((c) => [c.parent.id, c.parent]))
  const seen = new Set()
  chunks.forEach((ch, k) => {
    assert.match(ch.about, /Materials Project/)
    assert.match(ch.about, /CC BY 4\.0 https:\/\/creativecommons\.org\/licenses\/by\/4\.0\//)
    for (const [old, s] of Object.entries({ ...ch.structures, ...ch.skipped })) {
      assert.equal(chunkOf(old), k, `${old} is in the chunk the page looks in`)
      assert.ok(!seen.has(old), `${old} once`)
      seen.add(old)
    }
    for (const [old, s] of Object.entries(ch.structures)) {
      const p = parents.get(old)
      assert.ok(p, `${old} is a parent of a candidate`)
      assert.equal(s.id, newStyleId(old), `${old}: id ${s.id}`)
      assert.equal(s.E.length, p.nsites)
      assert.equal(s.X.length, p.nsites)
      assert.deepEqual(composition(s.E), countsAt(p.counts, p.nsites), `${old} composition`)
      assert.ok(Math.abs(cellVolume(s.L)) > 1)
      for (const x of s.X) for (const v of x) assert.ok(v >= 0 && v < 1 && Math.abs(v * 1e4 - Math.round(v * 1e4)) < 1e-6, `${old} coordinate ${v}`)
    }
  })
  // Every parent is either shipped or listed as skipped with its reason.
  assert.deepEqual([...seen].sort(), [...parents.keys()].sort())
})

test('ids and chunks', () => {
  assert.equal(newStyleId('mp-441'), 'mp-aaaaaaqz') // as the API answered on 2026-12-05
  assert.equal(newStyleId('mp-1394'), 'mp-aaaaacbq')
  assert.equal(newStyleId('mvc-12'), null)
  const k = chunkOf('mp-441')
  assert.ok(Number.isInteger(k) && k >= 0 && k < CHUNKS)
  assert.equal(chunkOf('mp-441'), k)
  assert.deepEqual(countsAt({ Ba: 1, Ti: 1, O: 3 }, 10), { Ba: 2, Ti: 2, O: 6 })
  assert.equal(countsAt({ Ba: 1, O: 1 }, 3), null)
})
