import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mm, plateLoss } from './corrosionPlate.js'

test('loss is rate times years, at the prediction and at the cautious upper estimate', () => {
  const r = plateLoss(Math.log10(0.1), 1, 10, 6)
  assert.ok(Math.abs(r.loss - 1) < 1e-12)
  assert.ok(Math.abs(r.lossHi - 10) < 1e-9)
  assert.ok(Math.abs(r.left - 5) < 1e-12)
  assert.equal(r.leftHi, 0)
  assert.equal(r.through, false)
  assert.equal(r.throughHi, true)
  assert.ok(Math.abs(r.yearsThrough - 60) < 1e-9)
  assert.ok(Math.abs(r.yearsThroughHi - 6) < 1e-9)
})

test('caption numbers', () => {
  assert.equal(mm(0.012345), '0.012')
  assert.equal(mm(3.456), '3.5')
  assert.equal(mm(1234.5), '1,235')
  assert.equal(mm(0), '0')
})
