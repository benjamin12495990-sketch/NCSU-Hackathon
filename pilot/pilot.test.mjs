import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { binomCdf, coverageFailAtOrBelow, pairedBootstrap, parseCsv, score, seal, sha256, validateMeasurements, validatePredictions } from './pilot_lib.mjs'
import { scoreBatch } from './score_pilot.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const HEAD = 'sample_code,arm,prediction,low90,high90,rule_prediction,outside_training,interval_validated,note'
const MHEAD = 'sample_code,measured,measured_on,method,dropped,drop_reason'

// n planned samples, prediction 100 +- 5; the rule always says 103. Samples at the indexes in notValidated have interval_validated = no.
const predCsv = (n = 10, notValidated = []) => [HEAD, ...Array.from({ length: n }, (_, i) =>
  `S${i + 1},planned,100,95,105,103,${notValidated.includes(i) ? 'yes,no' : 'no,yes'},`)].join('\n') + '\n'
const measCsv = (ys, dropped = {}) => [MHEAD, ...ys.map((y, i) => (dropped[i] ? `S${i + 1},,2027-01-02,DSC,yes,${dropped[i]}` : `S${i + 1},${y},2027-01-02,DSC,no,`))].join('\n') + '\n'

test('CSV: quotes, commas, comments and CRLF', () => {
  const p = parseCsv('# comment\r\na,b\r\n"x, y","he said ""hi"""\r\n')
  assert.deepEqual(p.header, ['a', 'b'])
  assert.deepEqual(p.records, [{ a: 'x, y', b: 'he said "hi"' }])
  assert.throws(() => parseCsv('a,b\n1\n'), /fields/)
})

test('coverage threshold matches the protocol: 10 samples fail at 6 or fewer, 20 at 14 or fewer', () => {
  assert.equal(coverageFailAtOrBelow(10), 6)
  assert.equal(coverageFailAtOrBelow(20), 14)
  assert.ok(Math.abs(binomCdf(6, 10, 0.9) - 0.0128) < 1e-3)
})

test('predictions are refused when an interval is inverted, a code repeats, or an example row is left in', () => {
  assert.throws(() => validatePredictions(parseCsv(`${HEAD}\nA,planned,100,101,105,99,no,yes,\n`), 1), /low90 <= prediction/)
  assert.throws(() => validatePredictions(parseCsv(`${HEAD}\nA,planned,100,95,105,99,no,yes,\nA,planned,100,95,105,99,no,yes,\n`), 1), /duplicate/)
  assert.throws(() => validatePredictions(parseCsv(`${HEAD}\nEXAMPLE-01,planned,100,95,105,99,no,yes,\n`), 1), /example/)
  assert.throws(() => validatePredictions(parseCsv(`${HEAD}\nA,ours,100,95,105,99,no,yes,\n`), 1), /arm/)
  assert.throws(() => validatePredictions(parseCsv(`${HEAD}\nA,ours,100,95,105,99,no,yes,\n`), 2), /both arms/)
})

test('a dropped sample needs a reason', () => {
  assert.throws(() => validateMeasurements(parseCsv(`${MHEAD}\nS1,,2027-01-02,DSC,yes,\n`)), /drop_reason/)
})

test('the bootstrap is deterministic and its interval excludes 0 when one model is always better', () => {
  const a = Array(10).fill(1), b = Array.from({ length: 10 }, (_, i) => 2 + (i % 3))
  const r1 = pairedBootstrap(a, b), r2 = pairedBootstrap(a, b)
  assert.deepEqual(r1, r2)
  assert.ok(r1.ci95[1] < 0)
})

test('gate 1: 7 of 10 inside and no worse than the rule passes; 6 inside fails', () => {
  const preds = validatePredictions(parseCsv(predCsv()), 1)
  const seven = [100, 101, 99, 102, 98, 104, 96, 110, 90, 111] // 7 inside [95, 105]
  const r = score(preds, validateMeasurements(parseCsv(measCsv(seven))), { phase: 1 })
  assert.equal(r.coverage.inside, 7)
  assert.equal(r.coverage.pass, true)
  assert.ok(r.vsRule.maeModel <= r.vsRule.maeRule)
  assert.equal(r.gate1.pass, true)
  const six = [100, 101, 99, 102, 98, 104, 120, 110, 90, 111]
  const r6 = score(preds, validateMeasurements(parseCsv(measCsv(six))), { phase: 1 })
  assert.equal(r6.coverage.pass, false)
  assert.equal(r6.gate1.pass, false)
})

test('dropped and unmeasured samples are listed and left out; a measurement for an unknown code is refused', () => {
  const preds = validatePredictions(parseCsv(predCsv()), 1)
  const ys = [100, 101, 99, 102, 98, 104, 96, 103]
  const r = score(preds, validateMeasurements(parseCsv(measCsv(ys, { 7: 'pan leaked' }))), { phase: 1 })
  assert.equal(r.n_scored, 7)
  assert.deepEqual(r.dropped, [{ code: 'S8', reason: 'pan leaked' }])
  assert.deepEqual(r.notMeasured, ['S9', 'S10'])
  assert.throws(() => score(preds, validateMeasurements(parseCsv(`${MHEAD}\nZ9,1,2027-01-02,DSC,no,\n`)), { phase: 1 }), /no prediction/)
})

test('gate 2 compares the best measured value of each arm within the repeatability', () => {
  const csv = [HEAD, 'O1,ours,100,95,105,100,no,yes,', 'O2,ours,100,95,105,100,no,yes,', 'L1,lab,100,95,105,100,no,yes,', 'L2,lab,100,95,105,100,no,yes,'].join('\n')
  const preds = validatePredictions(parseCsv(csv), 2)
  const meas = validateMeasurements(parseCsv([MHEAD, 'O1,104,d,m,no,', 'O2,97,d,m,no,', 'L1,105,d,m,no,', 'L2,99,d,m,no,'].join('\n')))
  const max = score(preds, meas, { phase: 2, goal: 'max', target: 103, repeatability: 2 })
  assert.equal(max.gate2.ours.best, 104)
  assert.equal(max.gate2.lab.best, 105)
  assert.equal(max.gate2.pass, true) // 104 >= 105 - 2
  assert.equal(max.gate2.ours.hits, 1)
  assert.equal(score(preds, meas, { phase: 2, goal: 'max', target: 103, repeatability: 0.5 }).gate2.pass, false)
  assert.equal(score(preds, meas, { phase: 2, goal: 'min', target: 98, repeatability: 0 }).gate2.pass, true) // 97 <= 99
})

test('interval_validated must be yes or no; a blank is refused', () => {
  assert.throws(() => validatePredictions(parseCsv(`${HEAD}\nA,planned,100,95,105,99,no,,\n`), 1), /interval_validated: must be yes or no/)
  assert.throws(() => validatePredictions(parseCsv(`${HEAD}\nA,planned,100,95,105,99,no,maybe,\n`), 1), /yes or no/)
  assert.equal(validatePredictions(parseCsv(`${HEAD}\nA,planned,100,95,105,99,yes,NO,\n`), 1)[0].intervalValidated, false)
})

test('samples without a validated interval count against the rule but stay out of the coverage test', () => {
  // 12 samples; the last two (not validated) land far outside their interval and far from the rule too.
  const preds = validatePredictions(parseCsv(predCsv(12, [10, 11])), 1)
  const ys = [100, 101, 99, 102, 98, 104, 96, 110, 90, 111, 130, 70]
  const r = score(preds, validateMeasurements(parseCsv(measCsv(ys))), { phase: 1 })
  assert.equal(r.n_scored, 12)
  assert.deepEqual([r.coverage.n, r.coverage.inside], [10, 7]) // the gate sees the 10 validated samples only
  assert.deepEqual(r.coverage.notValidated, { n: 2, inside: 0 })
  assert.deepEqual(r.coverage.flaggedOutsideTraining, { n: 2, inside: 0 })
  assert.equal(r.coverage.pass, true)
  assert.equal(r.rows.length, 12) // the error comparison uses all 12
  assert.ok(Math.abs(r.vsRule.maeModel - ys.reduce((s, y) => s + Math.abs(100 - y), 0) / 12) < 1e-12)
  assert.equal(r.gate1.status, 'pass')
})

test('fewer than 8 validated samples: coverage is not assessable and gate 1 cannot pass; worse than the rule still fails', () => {
  const preds = validatePredictions(parseCsv(predCsv(10, [7, 8, 9])), 1)
  const good = [100, 101, 99, 102, 98, 104, 96, 100, 100, 100] // all inside, closer than the rule
  const r = score(preds, validateMeasurements(parseCsv(measCsv(good))), { phase: 1 })
  assert.equal(r.coverage.n, 7)
  assert.equal(r.coverage.assessable, false)
  assert.equal(r.coverage.pass, false)
  assert.equal(r.gate1.status, 'not assessable')
  assert.equal(r.gate1.pass, false)
  const worse = [110, 111, 109, 112, 108, 114, 106, 110, 110, 110] // the rule (103) is closer than the model (100)
  assert.equal(score(preds, validateMeasurements(parseCsv(measCsv(worse))), { phase: 1 }).gate1.status, 'fail')
  // exactly 8 validated samples are enough
  const r8 = score(validatePredictions(parseCsv(predCsv(10, [8, 9])), 1), validateMeasurements(parseCsv(measCsv(good))), { phase: 1 })
  assert.deepEqual([r8.coverage.n, r8.coverage.assessable, r8.coverage.failAtOrBelow, r8.gate1.status], [8, true, 4, 'pass'])
})

test('end to end: commit, then score; a re-saved (changed) sealed file is refused', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pilot-test-'))
  const pf = join(dir, 'predictions.csv')
  writeFileSync(pf, predCsv())
  execFileSync(process.execPath, [join(HERE, 'commit_predictions.mjs'), '--batch', 'test-b1', '--phase', '1', '--predictions', pf,
    '--property', 'glass transition', '--unit', 'K', '--model-commit', 'abcdef1', '--out-dir', dir], { stdio: 'pipe' })
  const sealedPath = join(dir, 'predictions.sealed.csv')
  const rec = JSON.parse(readFileSync(join(dir, 'test-b1.json'), 'utf8'))
  assert.equal(rec.predictions_sha256, sha256(readFileSync(sealedPath)))
  assert.equal(rec.n_interval_not_validated, 0)
  assert.match(readFileSync(sealedPath, 'utf8'), /^# pilot predictions, batch test-b1\n# salt [0-9a-f]{32}\n/)
  const mf = join(dir, 'measurements.csv')
  writeFileSync(mf, measCsv([100, 101, 99, 102, 98, 104, 96, 110, 90, 111]))
  const r = scoreBatch({ commitment: join(dir, 'test-b1.json'), sealed: sealedPath, measured: mf })
  assert.equal(r.gate1.pass, true)
  assert.deepEqual(r.scoring_code.changed, [])
  writeFileSync(sealedPath, readFileSync(sealedPath, 'utf8').replace(/\n/g, '\r\n')) // what opening and re-saving can do
  assert.throws(() => scoreBatch({ commitment: join(dir, 'test-b1.json'), sealed: sealedPath, measured: mf }), /do not match/)
  // a second commit of the same batch is refused
  assert.throws(() => execFileSync(process.execPath, [join(HERE, 'commit_predictions.mjs'), '--batch', 'test-b1', '--phase', '1', '--predictions', pf,
    '--property', 'x', '--unit', 'K', '--model-commit', 'abcdef1', '--out-dir', dir], { stdio: 'pipe' }))
})

test('the commit script refuses a predictions file that git would commit', () => {
  const pf = join(HERE, 'predictions_template.csv') // tracked, not ignored
  assert.throws(() => execFileSync(process.execPath, [join(HERE, 'commit_predictions.mjs'), '--batch', 'test-b2', '--phase', '1', '--predictions', pf,
    '--property', 'x', '--unit', 'K', '--model-commit', 'abcdef1', '--out-dir', mkdtempSync(join(tmpdir(), 'pilot-test-'))], { stdio: 'pipe' }), /./)
  assert.equal(seal('a\r\nb', 'x', '0'.repeat(32)), '# pilot predictions, batch x\n# salt 00000000000000000000000000000000\na\nb\n')
})
