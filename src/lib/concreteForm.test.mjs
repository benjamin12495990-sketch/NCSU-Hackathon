// node --test src/lib/concreteForm.test.mjs
import assert from 'node:assert/strict'
import test from 'node:test'
import { changedInputs, checkTarget, inputsOf, runLabel } from './concreteForm.js'

const form = { target: '25', age: 28, cautious: true, onlySupported: true, allowSlag: true, allowFlyAsh: true, req: { humidity: { on: false, level: 1 } } }
const run = inputsOf({ ...form, asked: 25 })

test('a plain number in range is accepted, others are not', () => {
  assert.equal(checkTarget('35').mpa, 35)
  assert.equal(checkTarget('35,5 MPa').mpa, 35.5)
  for (const bad of ['abc', '', '0x23', '3e1', '-5']) assert.equal(checkTarget(bad).problem?.kind, 'format', bad)
  for (const bad of ['4', '81']) assert.equal(checkTarget(bad).problem?.kind, 'range', bad)
})

test('nothing changed means nothing is old', () => assert.deepEqual(changedInputs(run, form), []))

test('every input marks the run old, including a target that is not a number', () => {
  assert.deepEqual(changedInputs(run, { ...form, target: '35' }), ['Strength needed'])
  assert.deepEqual(changedInputs(run, { ...form, target: 'abc' }), ['Strength needed (not a valid number)'])
  assert.deepEqual(changedInputs(run, { ...form, target: '101' }), ['Strength needed (outside 5 to 80 MPa)'])
  assert.deepEqual(changedInputs(run, { ...form, target: '25.0' }), [])   // the same number written differently is not a change
  assert.deepEqual(changedInputs(run, { ...form, age: 7 }), ['Curing days'])
  assert.deepEqual(changedInputs(run, { ...form, allowSlag: false, allowFlyAsh: false }), ['Slag available', 'Fly ash available'])
  assert.deepEqual(changedInputs(run, { ...form, cautious: false }), ['Cautious estimate'])
  assert.deepEqual(changedInputs(run, { ...form, onlySupported: false }), ['Only mixes backed by nearby lab results'])
  assert.deepEqual(changedInputs(run, { ...form, req: { humidity: { on: true, level: 1 } } }), ['Constraints on the generated mix'])
  // the filters for existing materials are not inputs of a design run, so they never make its list old
  assert.deepEqual(changedInputs(run, { ...form, objective: 'mass', field: 'civil', filters: { life: { on: true } } }), [])
})

test('the snapshot is a copy, so editing the form later cannot change it', () => {
  const req = { humidity: { on: false, level: 1 } }
  const snap = inputsOf({ ...form, req, asked: 25 })
  req.humidity.on = true
  assert.equal(snap.req.humidity.on, false)
})

test('the label names the run, and the environment when it raised the brief', () => {
  assert.equal(runLabel({ asked: 25, targetMPa: 25, ageDays: 28 }), 'Results are for 25 MPa at 28 days')
  assert.match(runLabel({ asked: 25, targetMPa: 28, ageDays: 28 }), /designed for 28 MPa, raised by your environment/)
})
