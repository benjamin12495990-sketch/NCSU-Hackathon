# pilot/: prospective lab pilot (predictions committed before the lab measures)

These are the tools for the pilot protocol in the doc "Lab Pilot: Proposal and Protocol". Each batch of predictions is sealed and
its SHA-256 hash pushed to this public repository before the lab measures anything. After measuring, the batch is scored by the
rules below, which were fixed before any batch exists.

**Lab data never enters git.** Predictions, sealed files, measurements and scores go in `pilot/private/<batch>/`, which git ignores,
or outside the repository. `commit_predictions.mjs` refuses a predictions file that git would commit. Only
`pilot/commitments/<batch>.json` is public. It holds a hash, counts, the property and unit, and no sample codes or compositions.

## Steps for one batch

1. **Freeze the model.** Note the git commit of the model that makes the predictions. Nothing is retrained during a batch.
2. **Write the predictions.** Copy `predictions_template.csv` to `pilot/private/<batch>/predictions.csv`. Write one row per sample:
   - the lab's sample code (no composition);
   - the arm: `planned` in phase 1; `ours` or `lab` in phase 2;
   - the prediction and its 90% interval;
   - the simple rule's prediction (for example, the Fox equation);
   - `outside_training`: `yes` for samples outside the model's training data, declared now.

     For surfactants (surface tension at the CMC or pCMC), use the rule adopted in DEC-040. A sample is outside when fewer than two
     independent sources have measured a similar compound. Put `sample_code,smiles` in a private CSV and copy its `outside_training`
     column across:
     ```bash
     python -m gpu.outside_training flag --family cleaning_tension --input pilot/private/<batch>/candidates.csv \
       --out pilot/private/<batch>/outside_training.csv
     ```
     The command needs RDKit, which is not in the GPU environment, and it refuses to write anywhere git would commit.

     The same file gives the 90% half-width for the trees prediction (DEC-041):
     - **pCMC:** ±1.41 for flagged samples, ±1.18 for the rest. This split interval covered both groups at about 90% in
       cross-validation.
     - **Surface tension:** ±10.2 for every sample. A flagged sample is marked NOT VALIDATED: this interval held only 68% of flagged
       rows in cross-validation, and the split interval narrowly failed its check.

     It also fills `interval_validated` (next item): `no` for flagged surface-tension samples, `yes` for everything else.
   - `interval_validated`: `yes` or `no`, never blank (DEC-042). Write `no` only when a recorded decision says the 90% interval does
     not hold for samples of this kind. Today there is one such case: surface-tension samples flagged outside training (DEC-041).
     Every other sample gets `yes`, including flagged pCMC samples, whose split interval passed its check.

     A `no` sample is still predicted, sealed and measured, and it still counts in the error comparison against the simple rule. It
     is left out of the coverage test, and its coverage is reported separately. The coverage test needs at least 8 measured samples
     with `yes`, so plan at least 10 `yes` samples per batch (room for two drops) and add any `no` samples on top of those.

   Delete the EXAMPLE rows.
3. **Seal and commit:**
   ```bash
   node pilot/commit_predictions.mjs --batch 2027-01-labA-b1 --phase 1 --predictions pilot/private/2027-01-labA-b1/predictions.csv \
     --property "glass transition, DSC midpoint" --unit K --model-commit <commit>
   ```
   This writes `predictions.sealed.csv` beside the input; it stays private. It also writes `pilot/commitments/2027-01-labA-b1.json`.
   Commit and push **only the commitment file**, and send the lab its link. Push it before the lab measures. Do not push while the
   laptop's nightly is running (01:17 to about 02:00 EST); check the remote with `git ls-remote origin main`.
4. **The lab measures** as usual and fills in `measurements_template.csv`. A sample may be dropped only for a reason the lab states
   without having seen the predictions, written in `drop_reason`. Any other deviation goes, dated, in
   `pilot/private/<batch>/deviations.md` before scoring.
5. **Reveal and score.** Send the lab `predictions.sealed.csv`. They check its hash against the commitment: PowerShell
   `Get-FileHash -Algorithm SHA256 <file>`; macOS or Linux `shasum -a 256 <file>`. Opening and re-saving the file (in Excel, for
   example) changes the hash, so keep the copy the script wrote. Then:
   ```bash
   node pilot/score_pilot.mjs --commitment pilot/commitments/<batch>.json --sealed pilot/private/<batch>/predictions.sealed.csv \
     --measured pilot/private/<batch>/measurements.csv --out pilot/private/<batch>/score.json
   # if the batch has a deviation log, add:   --deviations pilot/private/<batch>/deviations.md   (quoted whole in score.json)
   # phase 2 also needs, as fixed at kickoff:  --goal max|min --target <value> --repeatability <value>
   ```
   The script refuses in two cases:
   - the sealed file does not match the public hash;
   - the scoring code (`pilot_lib.mjs`, `score_pilot.mjs`) differs from the code recorded in the commitment. To score anyway,
     check out the commit that added the commitment, or pass `--allow-changed-script`, which records the change in the output.

## The pre-registered rules (`pilot_lib.mjs`)

| Test | Rule |
| --- | --- |
| Interval coverage | Uses only samples with `interval_validated` = `yes`. Count the measured values inside their 90% interval. The batch fails when the count is so low that a calibrated model would show it less than 2% of the time. With 10 samples, 6 or fewer fails; with 8, 4 or fewer; with 20, 14 or fewer. With fewer than 8 such samples, coverage is not assessable. |
| Error against the simple rule | Mean absolute error of the model minus that of the rule, on the same samples. "No worse" means the difference is 0 or below. |
| Claim "better than the rule" | Made only if the whole 95% interval of that difference is below 0. The interval comes from 2,000 resamples of the samples (seed 42). |
| Gate 1 (phase 1) | Fails when the model is worse than the rule (all scored samples). Otherwise it is not assessable when coverage is not assessable, and passes or fails with coverage. "Not assessable" is not a pass: the batch is repeated with more samples. |
| Gate 2 (phase 2) | Passes when our best measured sample is at least as good as the lab's best, within the method's repeatability, and the lab wants to continue (the script cannot record that). Hits on target are reported for both arms. |

Samples with `interval_validated` = `no` count in the error comparison but not in the coverage test; their coverage is shown
separately. Samples flagged `outside_training` with a validated interval count like every other sample, and their coverage is also
shown separately. The commitment records how many samples of each kind a batch holds, before anything is measured, so neither label
can be added after a result is known.

**What 10 samples can show:**
- The coverage test catches intervals whose true coverage is 60% about 62% of the time. With 20 samples, that rises to 87%.
  With 8 it falls to 41%. The minimum of 8 is a judgment call: because counts are whole numbers, this chance does not rise
  steadily with the sample count (6 samples: 46%; 7: 29%; 12: 56%). 8 keeps a planned batch of 10 scoreable after two drops,
  and it stops a tiny test from passing (with 3 samples, 1 inside would pass).
- Only a large advantage over the simple rule clears the "better" test.
- Phase 2's 5 against 5 is a sanity check, not proof.

## Files

| File | What it is |
| --- | --- |
| `predictions_template.csv`, `measurements_template.csv` | the two templates (EXAMPLE rows are refused at commit) |
| `commit_predictions.mjs` | validates, seals (adds a batch line and a random 32-character salt) and writes the public commitment |
| `score_pilot.mjs` | checks the hash and the scoring code, scores, and writes `score.json` (never overwrites) |
| `pilot_lib.mjs` | the rules and the CSV parser, with no dependencies |
| `pilot.test.mjs` | tests: `node --test pilot/pilot.test.mjs` |
| `commitments/` | public commitment records, one per batch, never edited |
