# Pipeline report: 20261211T061729Z_nightly

Generated 2026-12-11 01:17:29. Folder: `gpu\runs\pipeline\20261211T061729Z_nightly`

## Nightly: the current model for every task

Retrained tonight: nothing (no data or recipe changed). Unchanged: tab:alloys, tab:polymers, tab:electrolytes, tab:insulators, tab:concrete, tab:chemistry, tab:cleaning_pcmc, tab:cleaning_tension, tab:corrosion, crystal:bulk_modulus_kv, crystal:shear_modulus_gv, crystal:formation_energy_peratom, crystal:optb88vdw_bandgap, crystal:mbj_bandgap.

| Task | Recommended model | Test MAE | Strongest trees MAE | 90% interval half-width / coverage | Trained |
| --- | --- | --- | --- | --- | --- |
| crystal:bulk_modulus_kv | blend | 0.08189 | 0.09154 | 0.1383 / 0.8836 | 2026-12-02 05:20:37 (20261202T065614Z_nightly) |
| crystal:formation_energy_peratom | network | 0.03718 | 0.1295 | 0.07266 / 0.8854 | 2026-12-02 05:20:37 (20261202T065614Z_nightly) |
| crystal:mbj_bandgap | blend | 0.4693 | 0.5517 | 1.038 / 0.8801 | 2026-12-05 02:34:07 (20261205T072652Z_nightly) |
| crystal:optb88vdw_bandgap | network | 0.1836 | 0.307 | 0.4247 / 0.8735 | 2026-12-02 05:20:37 (20261202T065614Z_nightly) |
| crystal:shear_modulus_gv | blend | 0.1481 | 0.154 | 0.2876 / 0.8874 | 2026-12-03 01:59:55 (20261203T055418Z_nightly) |
| tab:alloys | trees | 59.93 | 59.93 | 143.9 / 0.8891 | 2026-12-03 01:59:55 (20261203T055418Z_nightly) |
| tab:chemistry | blend | 0.7298 | 0.7736 | 1.667 / 0.9005 | 2026-11-27 07:49:16 (20261127T063145Z_nightly) |
| tab:cleaning_pcmc | trees | 0.5266 | 0.5266 | 1.242 / 0.8989 | 2026-11-27 07:49:16 (20261127T063145Z_nightly) |
| tab:cleaning_tension | trees | 4.844 | 4.844 | 10.23 / 0.9002 | 2026-11-27 07:49:16 (20261127T063145Z_nightly) |
| tab:concrete | trees | 12.06 | 12.06 | 20.42 / 0.8625 | 2026-11-27 07:49:16 (20261127T063145Z_nightly) |
| tab:corrosion | trees | 0.7793 | 0.7793 | 1.632 / 0.9002 | 2026-12-03 03:24:15 (20261203T072015Z_nightly) |
| tab:electrolytes | trees | 1.311 | 1.311 | 3.041 / 0.9048 | 2026-12-03 01:59:55 (20261203T055418Z_nightly) |
| tab:insulators | blend | 0.1164 | 0.1223 | 0.2462 / 0.9051 | 2026-11-27 07:49:16 (20261127T063145Z_nightly) |
| tab:polymers | blend | 20.2 | 20.77 | 48.36 / 0.9005 | 2026-12-03 01:59:55 (20261203T055418Z_nightly) |

Intervals are for the recommended model (for crystal runs made before trees saved validation predictions, for the network average). Recipes: `gpu/recipes.json`.

## At a glance

- Jobs: **0 finished**, 0 failed or timed out, 0 not run (stopped or out of time) of 0. GPU job time: 0.00 h.
- Table-based families (0 with results). Average of the network seeds against one tuned tree model: network clearly better on 0, trees clearly better on 0, no clear difference on 0. **One network at a time**: clearly better in every seed on 0, trees clearly better in every seed on 0, mixed or unclear on 0.
- Crystal-structure properties (0 with results), against the stronger trees. Average of runs: network clearly better on 0, trees clearly better on 0, no clear difference on 0. **Single runs**: clearly better in every run on 0, mixed or unclear on 0, trees clearly better in every run on 0.
- GPU: peak temperature 47 C, peak power 7.58 W, peak memory 12 MiB, average utilisation 0% (1 samples).
- Sealed data: the sealed concrete folder (lab/vault/) is unchanged: same files, sizes and modification times; this pipeline never reads it.

**Averages versus single networks.** The headline "average" verdict compares several networks averaged together with ONE tree model, which favours the network just by averaging. The "one network at a time" verdict removes that. If the two disagree, the win is an ensemble effect; the fairness checks under each family also show a no-fit blend of networks and trees.

**How to read the verdicts.** "Network clearly better" means the whole 95% bootstrap interval of (network error minus trees error) is below zero; "trees clearly better" means it is entirely above zero; anything else is "no clear difference". The bootstrap resamples whole groups (mixes, alloy systems, papers, formulas), never single rows.

## Table-based families: network sweep against tuned trees

Each network number is the best of a large sweep, **chosen without looking at the rows it is scored on** (cross-fitted); the trees and the linear models get exactly the same treatment. MAE = typical size of the miss, in the unit shown (lower is better).

## Crystal-structure networks against trees (split by exact formula)

A crystal-graph network learns from the atom positions. The trees get element fractions, fractions plus cell volume, or (when that job ran) element-property statistics plus neighbour-geometry statistics; the opponent in each verdict is the tree set with the lowest *validation* error. Test error is on formulas the models never saw. All labels are **DFT calculations**, not measurements.

## Prediction intervals (conformal)

For every prediction, an interval "value +/- w" built so that, on rows like the test rows, it contains the true value 90% of the time. w is calibrated on rows the model never trained on (validation crystals; for table families, the other cross-validation folds) and then **checked** on rows the calibration never saw. "Coverage" is how often the interval really contained the truth: 0.90 for a 90% interval means it can be trusted; well below means it is too narrow. For log10 targets a half-width w means "within a factor 10^w". Scaled intervals use the spread between network seeds, so confident rows get narrow intervals.


- These are **marginal** guarantees (true on average over rows like the test rows), not a promise for each single material. A material unlike anything in the data (a new element, a far-off composition) can be outside its interval more often; the held-out-elements rows show how much.

## What each job did

| Job | Status | Minutes | Attempts |
| --- | --- | --- | --- |

## What this does and does not show

- Every number is from historical data or DFT calculations. None of it is a new measurement, so none of it is evidence of a discovery; a sealed set of new measurements is still the missing evidence.
- Tabular families: the old fixed test splits were already looked at by earlier work, so this report uses cross-validation with cross-fitted selection instead. Concrete is exploratory.
- Crystal properties on the formula split: crystals of the same structure type with different elements can sit on both sides, so expect the real error on genuinely new chemistries to be larger. The held-out-systems section (when present) is the harder test; even it keeps every element and most sub-systems in training, so it is not a "new element" test.
- Each comparison is one of many; with a 95% interval, a few "clear" results are expected by chance. Treat single clear wins as leads to confirm, not as findings.
- Rows of a family that share a source (paper, alloy system, mix) were always kept together in a fold.

## Suggested next steps

