#!/usr/bin/env node
// Seals one batch of pilot predictions and writes the public commitment record (pilot/README.md, step 2).
//
//   node pilot/commit_predictions.mjs --batch 2027-01-labA-b1 --phase 1 --predictions pilot/private/2027-01-labA-b1/predictions.csv \
//        --property "glass transition, DSC midpoint" --unit K --model-commit <git commit of the frozen model>
//
// Writes, never overwriting:
//   <predictions>.sealed.csv            the predictions plus a batch line and a random salt line. PRIVATE until scoring.
//   pilot/commitments/<batch>.json      its SHA-256, the row count and the SHA-256 of the scoring code. PUBLIC: commit and push it
//                                       before the lab measures anything.
// Refuses a predictions file inside this repository unless git ignores it (pilot/private/ is ignored), so lab data cannot be
// committed by accident.
import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseCsv, seal, sha256, validatePredictions } from './pilot_lib.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = resolve(HERE, '..')

function args(argv) {
  const a = {}
  for (let i = 0; i < argv.length; i++) {
    if (!argv[i].startsWith('--')) throw new Error(`unexpected argument ${argv[i]}`)
    a[argv[i].slice(2)] = argv[i + 1]
    i++
  }
  for (const k of ['batch', 'phase', 'predictions', 'property', 'unit', 'model-commit']) if (!a[k]) throw new Error(`missing --${k}`)
  if (!/^[A-Za-z0-9._-]{3,80}$/.test(a.batch)) throw new Error('--batch: 3 to 80 letters, digits, dots, dashes or underscores')
  if (!/^[0-9a-f]{7,40}$/.test(a['model-commit'])) throw new Error('--model-commit: a git commit hash (7 to 40 hex characters)')
  a.phase = Number(a.phase)
  return a
}

export function committableInRepo(path) {
  const rel = relative(REPO, resolve(path))
  if (rel.startsWith('..') || isAbsolute(rel)) return false // outside the repository (or on another drive)
  try {
    execFileSync('git', ['-C', REPO, 'check-ignore', '-q', rel], { stdio: 'ignore' })
    return false // ignored
  } catch {
    return true
  }
}

export const scoringCodeHashes = () => Object.fromEntries(['pilot_lib.mjs', 'score_pilot.mjs'].map((f) => [f, sha256(readFileSync(join(HERE, f)))]))

function main() {
  const a = args(process.argv.slice(2))
  if (committableInRepo(a.predictions)) {
    throw new Error(`${a.predictions} is inside the repository and not ignored by git. Put lab files under pilot/private/ or outside the repository.`)
  }
  const text = readFileSync(a.predictions, 'utf8')
  const rows = validatePredictions(parseCsv(text), a.phase)
  const salt = randomBytes(16).toString('hex')
  const sealed = seal(text, a.batch, salt)
  const sealedPath = join(dirname(a.predictions), basename(a.predictions).replace(/\.csv$/i, '') + '.sealed.csv')
  const outDir = a['out-dir'] || join(HERE, 'commitments')
  const recPath = join(outDir, `${a.batch}.json`)
  for (const p of [sealedPath, recPath]) if (existsSync(p)) throw new Error(`${p} exists; a batch is committed once (use a new --batch)`)
  const arms = {}
  for (const r of rows) arms[r.arm] = (arms[r.arm] || 0) + 1
  const record = {
    batch: a.batch, phase: a.phase, property: a.property, unit: a.unit, model_commit: a['model-commit'],
    predictions_sha256: sha256(sealed), n_samples: rows.length, samples_per_arm: arms,
    n_flagged_outside_training: rows.filter((r) => r.outsideTraining).length,
    n_interval_not_validated: rows.filter((r) => !r.intervalValidated).length, // scored, but outside the coverage test (DEC-042)
    scoring_code_sha256: scoringCodeHashes(), created_utc: new Date().toISOString(),
    note: 'The predictions file stays private until the lab has measured every sample. The lab then recomputes its SHA-256 '
      + '(PowerShell: Get-FileHash -Algorithm SHA256 <file>; macOS or Linux: shasum -a 256 <file>) and checks it equals predictions_sha256.',
  }
  writeFileSync(sealedPath, sealed, { flag: 'wx' })
  mkdirSync(outDir, { recursive: true })
  writeFileSync(recPath, JSON.stringify(record, null, 1) + '\n', { flag: 'wx' })
  console.log(`sealed ${rows.length} predictions: ${sealedPath} (private; do not open and re-save it, that changes the hash)`)
  console.log(`commitment: ${recPath}\n  SHA-256 ${record.predictions_sha256}`)
  console.log('Next: commit and push the commitment file only, before the lab measures:')
  console.log(`  git add ${relative(process.cwd(), recPath)} && git commit -m "Pilot commitment ${a.batch}" && git push`)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main()
  } catch (e) {
    console.error(`not committed: ${e.message}`)
    process.exit(1)
  }
}
