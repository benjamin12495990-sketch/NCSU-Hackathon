#!/usr/bin/env node
// Scores one pilot batch by the pre-registered rules (pilot/README.md, step 5). Refuses to score unless the sealed predictions
// match the public commitment, and unless the scoring code is the code the commitment recorded.
//
//   node pilot/score_pilot.mjs --commitment pilot/commitments/<batch>.json --sealed pilot/private/<batch>/predictions.sealed.csv \
//        --measured pilot/private/<batch>/measurements.csv --out pilot/private/<batch>/score.json
//   phase 2 adds: --goal max|min --target <value> --repeatability <value>   (all three fixed at kickoff, in the protocol)
//
// Optional: --deviations <file> (the batch's deviation log, quoted whole in the output);
//           --allow-changed-script (scores with changed scoring code, and says so in the output and on screen).
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { scoringCodeHashes } from './commit_predictions.mjs'
import { parseCsv, score, sha256, validateMeasurements, validatePredictions } from './pilot_lib.mjs'

function args(argv) {
  const a = { 'allow-changed-script': false }
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i].replace(/^--/, '')
    if (k === 'allow-changed-script') a[k] = true
    else { a[k] = argv[i + 1]; i++ }
  }
  for (const k of ['commitment', 'sealed', 'measured', 'out']) if (!a[k]) throw new Error(`missing --${k}`)
  return a
}

export function scoreBatch(a) {
  const rec = JSON.parse(readFileSync(a.commitment, 'utf8'))
  const sealedBytes = readFileSync(a.sealed)
  const got = sha256(sealedBytes)
  if (got !== rec.predictions_sha256) {
    throw new Error(`the sealed predictions do not match the commitment (SHA-256 ${got}, committed ${rec.predictions_sha256}). `
      + 'Was the file opened and re-saved? Use the copy written by commit_predictions.mjs.')
  }
  const now = scoringCodeHashes()
  const changed = Object.keys(rec.scoring_code_sha256).filter((f) => rec.scoring_code_sha256[f] !== now[f])
  if (changed.length && !a['allow-changed-script']) {
    throw new Error(`the scoring code changed since the commitment (${changed.join(', ')}). Score with the committed version `
      + '(git checkout the commit that added the commitment), or pass --allow-changed-script to record it as a deviation.')
  }
  const preds = validatePredictions(parseCsv(sealedBytes.toString('utf8')), rec.phase)
  if (preds.length !== rec.n_samples) throw new Error(`the commitment says ${rec.n_samples} samples, the sealed file has ${preds.length}`)
  const meas = validateMeasurements(parseCsv(readFileSync(a.measured, 'utf8')))
  const opts = { phase: rec.phase, goal: a.goal, target: Number(a.target), repeatability: Number(a.repeatability) }
  const result = score(preds, meas, opts)
  return {
    batch: rec.batch, property: rec.property, unit: rec.unit, model_commit: rec.model_commit,
    hash_check: { predictions_sha256: got, matches_commitment: true },
    scoring_code: { committed: rec.scoring_code_sha256, used: now, changed },
    deviations: a.deviations ? readFileSync(a.deviations, 'utf8') : null,
    scored_utc: new Date().toISOString(), ...result,
  }
}

function report(r) {
  const f = (x) => (Number.isFinite(x) ? x.toFixed(3) : String(x))
  const lines = [`batch ${r.batch}: ${r.property} (${r.unit}), phase ${r.phase}`,
    `  predictions match the public commitment (SHA-256 ${r.hash_check.predictions_sha256.slice(0, 16)}...)`]
  if (r.scoring_code.changed.length) lines.push(`  DEVIATION: scoring code changed since the commitment: ${r.scoring_code.changed.join(', ')}`)
  if (r.dropped.length) lines.push(`  dropped: ${r.dropped.map((d) => `${d.code} (${d.reason})`).join('; ')}`)
  if (r.notMeasured.length) lines.push(`  not measured: ${r.notMeasured.join(', ')}`)
  const c = r.coverage
  const pct = (x) => `${Math.round(100 * x)}%`
  if (c.assessable) {
    lines.push(`  coverage: ${c.inside} of ${c.n} measured values inside their validated 90% interval; fail at ${c.failAtOrBelow} or fewer -> ${c.pass ? 'PASS' : 'FAIL'}`)
    lines.push(`    a calibrated interval fails this test ${pct(c.falseFailChanceIfCalibrated)} of the time; one that truly holds 60% fails it ${pct(c.catchChanceIfTrue60)} of the time`)
  } else {
    lines.push(`  coverage: NOT ASSESSABLE: ${c.n} measured samples have a validated interval, the test needs ${c.minSamples} (${c.inside} of ${c.n} inside)`)
  }
  if (c.notValidated.n) lines.push(`    interval not validated, outside the coverage test: ${c.notValidated.inside} of ${c.notValidated.n} inside (reported only)`)
  if (c.flaggedOutsideTraining.n) lines.push(`    flagged in advance as outside training: ${c.flaggedOutsideTraining.inside} of ${c.flaggedOutsideTraining.n} inside`)
  const v = r.vsRule
  lines.push(`  error: model ${f(v.maeModel)} vs simple rule ${f(v.maeRule)} ${r.unit}; difference ${f(v.diff)} (95% ${f(v.ci95[0])} to ${f(v.ci95[1])})`)
  lines.push(`    ${v.betterClaim ? 'the model is better than the rule (whole interval below 0)' : 'no claim that the model is better than the rule'}`)
  if (r.gate1) lines.push(`  GATE 1: ${r.gate1.status.toUpperCase()} (${r.gate1.why})`)
  if (r.gate2) lines.push(`  GATE 2: ${r.gate2.pass ? 'PASS' : 'FAIL'} (${r.gate2.why}); ${r.gate2.note}`)
  return lines.join('\n')
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const a = args(process.argv.slice(2))
    const r = scoreBatch(a)
    writeFileSync(a.out, JSON.stringify(r, null, 1) + '\n', { flag: 'wx' })
    console.log(report(r))
    console.log(`written: ${a.out}`)
  } catch (e) {
    console.error(`not scored: ${e.message}`)
    process.exit(1)
  }
}
