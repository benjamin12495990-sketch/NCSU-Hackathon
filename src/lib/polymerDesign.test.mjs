import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { designContext, features, ordered, round6, generate, generateAsync, isNew, outOfRange, judge, pairSweep, pairsFor, tierOf, groupOfPair, NOT_NEW } from './polymerDesign.js'
import { createFamilyTrainer } from './nnFamily.js'

const read = (p) => JSON.parse(readFileSync(new URL(`../../public/model/polymers/${p}`, import.meta.url), 'utf8'))
const data = read('monomers.json')
const nn = read('nn_data.json')
const fam = read('family.json')
const ctx = designContext(data, nn)
// A short training run of the page's network (same options, fewer passes): enough to give the generator real, deterministic numbers.
const net = createFamilyTrainer(nn, { ...fam.options, epochs: 15 })
while (!net.done) net.runEpochs(5)
const predict = (row) => net.predict(row)
const q = fam.interval.q
const outsideTol = fam.subsets.find((t) => t.name === 'True copolymers').network

test('parity: every 5th row of nn_data.json (train and test) is rebuilt exactly from monomers.json', () => {
  for (const side of ['train', 'test']) {
    const rows = ctx.rows.filter((r) => r.split === side)
    assert.equal(rows.length, nn[side].X.length)
    for (let k = 0; k < rows.length; k += 5) {
      const r = rows[k]
      assert.equal(r.tg, nn[side].y[k])
      assert.equal(r.g, nn[side].g[k])
      assert.deepEqual(features(ctx, r.a, r.b, r.xa, r.g), nn[side].X[k], `${side} row ${k}`)
    }
  }
})

test('round6 gives the same number as toPrecision(6), across magnitudes and signs', () => {
  let seed = 7
  const rand = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648)
  for (let i = 0; i < 100000; i++) {
    const v = (rand() - 0.3) * 10 ** Math.floor(rand() * 14 - 7)
    assert.equal(round6(v), Number(v.toPrecision(6)), String(v))
  }
  for (const v of [0, 1, 0.5, 2.5, 123456.5, 999999.5, 0.0000015, 1e-12, 337.2704280155642, -0.1783]) assert.equal(round6(v), Number(v.toPrecision(6)))
})

test('the pair order does not matter: (b, a, 1 - x) gives the inputs of (a, b, x)', () => {
  const p = pairsFor(ctx, 'copolymer')[3]
  const o = ordered(ctx, p.b, p.a, 0.3)
  assert.equal(o.a, p.a)
  assert.ok(Math.abs(o.x - 0.7) < 1e-12)
  assert.deepEqual(features(ctx, o.a, o.b, round6(o.x)), features(ctx, p.a, p.b, 0.7))
})

test('scopes and tiers: measured pairs only, then the copolymer monomers, then every monomer', () => {
  const m = pairsFor(ctx, 'measured'), c = pairsFor(ctx, 'copolymer'), a = pairsFor(ctx, 'all')
  assert.ok(m.every((p) => p.tier === 1) && c.every((p) => p.tier <= 2))
  assert.equal(m.length, new Set(ctx.copo.map((r) => `${r.a}|${r.b}`)).size)
  assert.equal(a.length, (ctx.monomers.length * (ctx.monomers.length - 1)) / 2)
  assert.ok(a.every((p) => p.a < p.b && tierOf(ctx, p.a, p.b) === p.tier))
})

test('target directions: lower edge for at least, upper edge for at most, the range for near', () => {
  assert.deepEqual([judge(350, 40, 300, 'atLeast').passes, judge(330, 40, 300, 'atLeast').passes], [true, false])
  assert.deepEqual([judge(250, 40, 300, 'atMost').passes, judge(270, 40, 300, 'atMost').passes], [true, false])
  assert.deepEqual([judge(330, 40, 300, 'near').passes, judge(345, 40, 300, 'near').passes], [true, false])
  assert.throws(() => judge(300, 40, 300, 'sideways'))
})

const requests = [
  { target: 330, direction: 'near', scope: 'copolymer' },
  { target: 300, direction: 'atLeast', scope: 'measured' },
  { target: 300, direction: 'atMost', scope: 'copolymer' },
  { target: 360, direction: 'near', scope: 'all' },
]
const runs = requests.map((s) => generate(ctx, { ...s, limit: 100000, outsideTol }, predict, q))

test('novelty: no candidate is a measured pair and ratio, and none is a homopolymer', () => {
  for (const res of runs) {
    assert.ok(res.candidates.length > 0)
    for (const c of res.candidates) {
      assert.notEqual(c.a, c.b)
      assert.ok(isNew(ctx, c.a, c.b, c.x))
      for (const r of ctx.pairRows.get(c.key) ?? []) assert.ok(Math.abs(r.xa - c.x) >= NOT_NEW - 1e-9, `${c.key} at ${c.x} vs measured ${r.xa}`)
      assert.equal(c.tier === 1, ctx.pairRows.has(c.key))
    }
  }
})

test('range limits: every candidate input inside the training range, every prediction inside the training Tg range', () => {
  for (const res of runs) {
    for (const c of res.candidates) {
      assert.deepEqual(outOfRange(ctx, c.row), [])
      assert.deepEqual(features(ctx, c.a, c.b, c.x), c.row)
      assert.ok(c.pred >= ctx.tgRange[0] && c.pred <= ctx.tgRange[1])
      assert.ok(judge(c.pred, q, res.stats.rules.target, res.stats.rules.direction).passes)
    }
  }
  // Every measured copolymer pairs monomers with the same backbone length, so a pair whose backbones differ is out at every ratio.
  const bl = ctx.features.indexOf('absdiff_BackboneLen')
  assert.equal(ctx.range.hi[bl], 0)
  const p = pairsFor(ctx, 'all').find((t) => t.tier === 3 && ctx.monomers[t.a].desc[10] !== ctx.monomers[t.b].desc[10])
  for (const e of pairSweep(ctx, p.a, p.b, predict, q, 300, 'near')) assert.equal(e.status, 'outOfRange')
  // The counts add up: every ratio tried is excluded for one reason or kept.
  for (const res of runs) {
    const s = res.stats, ex = s.excluded
    assert.equal(ex.notNew + ex.outOfRange + ex.predictionOutside + ex.miss + s.keptRatios, s.tried)
    assert.equal(s.tried, s.pairs * s.ratios)
  }
})

test('a new ratio of a measured pair keeps the pair\'s group for its Fox inputs; a new pair has none', () => {
  const measured = pairsFor(ctx, 'measured')[0], fresh = pairsFor(ctx, 'copolymer').find((p) => p.tier === 2)
  assert.ok(groupOfPair(ctx, measured.a, measured.b) >= 0)
  assert.equal(groupOfPair(ctx, fresh.a, fresh.b), -1)
})

test('determinism: the same request gives the same list, in one go or sliced for the browser', async () => {
  const s = { target: 330, direction: 'near', scope: 'copolymer', limit: 10, outsideTol }
  const key = (res) => JSON.stringify(res.candidates.map((c) => [c.key, c.x, c.pred, c.lower, c.upper, c.nearest.map((n) => n.row.i)]))
  const a = generate(ctx, s, predict, q), b = generate(ctx, s, predict, q), c = await generateAsync(ctx, s, predict, q, { sliceMs: 0 })
  assert.equal(key(a), key(b))
  assert.equal(key(a), key(c))
  assert.ok(c.stats.timing.yields > 0)
})
