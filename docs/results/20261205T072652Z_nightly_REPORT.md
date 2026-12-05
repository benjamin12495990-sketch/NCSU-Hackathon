# Pipeline report: 20261205T072652Z_nightly

Generated 2026-12-05 02:34:10. Folder: `gpu\runs\pipeline\20261205T072652Z_nightly`

## Nightly: the current model for every task

Retrained tonight: crystal:mbj_bandgap. Unchanged: tab:alloys, tab:polymers, tab:electrolytes, tab:insulators, tab:concrete, tab:chemistry, tab:cleaning_pcmc, tab:cleaning_tension, tab:corrosion, crystal:bulk_modulus_kv, crystal:shear_modulus_gv, crystal:formation_energy_peratom, crystal:optb88vdw_bandgap. crystal:mbj_bandgap grew from 9 to 10 network seeds (same data, recipe and code; DEC-023).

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

- Jobs: **1 finished**, 0 failed or timed out, 0 not run (stopped or out of time) of 1. GPU job time: 0.12 h.
- Table-based families (0 with results). Average of the network seeds against one tuned tree model: network clearly better on 0, trees clearly better on 0, no clear difference on 0. **One network at a time**: clearly better in every seed on 0, trees clearly better in every seed on 0, mixed or unclear on 0.
- Crystal-structure properties (0 with results), against the stronger trees. Average of runs: network clearly better on 0, trees clearly better on 0, no clear difference on 0. **Single runs**: clearly better in every run on 0, mixed or unclear on 0, trees clearly better in every run on 0.
- **90% prediction intervals**: coverage between 0.87 and 0.93 for 3 of 3 task/model rows (lowest 0.87); see "Prediction intervals".
- **Held-out chemical systems** (1 properties; networks by rule: fixed rule), against the strongest trees. Average of runs: network clearly better on 1, trees clearly better on 0, no clear difference on 0. Single runs: clearly better in every run on 0, mixed or unclear on 1, trees clearly better in every run on 0.
- GPU: peak temperature 55 C, peak power 39.3 W, peak memory 420 MiB, average utilisation 10.8% (43 samples).
- Sealed data: the sealed concrete folder (lab/vault/) is unchanged: same files, sizes and modification times; this pipeline never reads it.

**Averages versus single networks.** The headline "average" verdict compares several networks averaged together with ONE tree model, which favours the network just by averaging. The "one network at a time" verdict removes that. If the two disagree, the win is an ensemble effect; the fairness checks under each family also show a no-fit blend of networks and trees.

**How to read the verdicts.** "Network clearly better" means the whole 95% bootstrap interval of (network error minus trees error) is below zero; "trees clearly better" means it is entirely above zero; anything else is "no clear difference". The bootstrap resamples whole groups (mixes, alloy systems, papers, formulas), never single rows.

## Table-based families: network sweep against tuned trees

Each network number is the best of a large sweep, **chosen without looking at the rows it is scored on** (cross-fitted); the trees and the linear models get exactly the same treatment. MAE = typical size of the miss, in the unit shown (lower is better).

## Crystal-structure networks against trees (split by exact formula)

A crystal-graph network learns from the atom positions. The trees get element fractions, fractions plus cell volume, or (when that job ran) element-property statistics plus neighbour-geometry statistics; the opponent in each verdict is the tree set with the lowest *validation* error. Test error is on formulas the models never saw. All labels are **DFT calculations**, not measurements.

## Crystal-structure networks on HELD-OUT CHEMICAL SYSTEMS

The harder test. Every crystal whose element combination (Fe-O, Li-Fe-P-O, ...) lands in the test set is absent from training, so the test error says how the models do on element combinations they have never seen. Same models, same trees, same verdict rules as above. Expect larger errors than the formula split; what matters is the comparison. All labels are **DFT calculations**.

Neighbour rule: networks built with the fixed rule (every neighbour tied with the 12th is kept; invariant); structure-feature trees with the same.

| Property | Crystals (train / test) | Guess the average | Linear | Trees: fractions | Trees: + cell | Trees: + structure features | Network: mean of single runs | Network: average of runs | Average minus the strongest trees (95% interval) | Verdict: average | Verdict: single runs | Speed |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Band gap, TBmBJ (eV) | 16884 / 2127 | 1.825 | 1.21 | 0.7456 | 0.7201 | 0.5517 | 0.5416 (10 runs) | 0.4727 | -0.079 [-0.135, -0.0151] vs rich | **network clearly better** | clearly better in 0 of 10 runs | 4114 crystals/s |

### Band gap, TBmBJ (eV) (held-out systems)

```
network single-run test MAE over 10 runs: mean 0.5416, sd 0.0445
2127 test rows, 1216 formulas; difference = MAE(network) - MAE(trees); negative favours the network

pred_composition: trees MAE 0.7456
  network run 1 (20261202T070454Z_struct_mbj_bandgap_sys_s11): MAE 0.5315  diff -0.2141  95% [-0.2777, -0.1520]  network better on 39% of formulas  -> network better
  network run 2 (20261202T071340Z_struct_mbj_bandgap_sys_s12): MAE 0.5110  diff -0.2346  95% [-0.2976, -0.1759]  network better on 39% of formulas  -> network better
  network run 3 (20261202T072158Z_struct_mbj_bandgap_sys_s13): MAE 0.5275  diff -0.2181  95% [-0.2855, -0.1550]  network better on 41% of formulas  -> network better
  network run 4 (20261203T064606Z_struct_mbj_bandgap_sys_s14): MAE 0.5281  diff -0.2175  95% [-0.2766, -0.1627]  network better on 40% of formulas  -> network better
  network run 5 (20261203T065247Z_struct_mbj_bandgap_sys_s15): MAE 0.5131  diff -0.2325  95% [-0.3094, -0.1633]  network better on 39% of formulas  -> network better
  network run 6 (20261203T080946Z_struct_mbj_bandgap_sys_s16): MAE 0.5068  diff -0.2388  95% [-0.2960, -0.1836]  network better on 40% of formulas  -> network better
  network run 7 (20261203T081714Z_struct_mbj_bandgap_sys_s17): MAE 0.5119  diff -0.2337  95% [-0.2960, -0.1763]  network better on 40% of formulas  -> network better
  network run 8 (20261204T064001Z_struct_mbj_bandgap_sys_s18): MAE 0.6077  diff -0.1379  95% [-0.2431, +0.0215]  network better on 40% of formulas  -> not distinguishable
  network run 9 (20261204T064621Z_struct_mbj_bandgap_sys_s19): MAE 0.5417  diff -0.2039  95% [-0.2677, -0.1460]  network better on 40% of formulas  -> network better
  network run 10 (20261205T072704Z_struct_mbj_bandgap_sys_s20): MAE 0.6372  diff -0.1084  95% [-0.2364, +0.0931]  network better on 37% of formulas  -> not distinguishable
  network average of 10 runs: MAE 0.4727  diff -0.2729  95% [-0.3354, -0.2143]  network better on 43% of formulas  -> network better
pred_comp_cell: trees MAE 0.7201
  network run 1 (20261202T070454Z_struct_mbj_bandgap_sys_s11): MAE 0.5315  diff -0.1886  95% [-0.2618, -0.1247]  network better on 39% of formulas  -> network better
  network run 2 (20261202T071340Z_struct_mbj_bandgap_sys_s12): MAE 0.5110  diff -0.2091  95% [-0.2756, -0.1508]  network better on 39% of formulas  -> network better
  network run 3 (20261202T072158Z_struct_mbj_bandgap_sys_s13): MAE 0.5275  diff -0.1925  95% [-0.2780, -0.1233]  network better on 42% of formulas  -> network better
  network run 4 (20261203T064606Z_struct_mbj_bandgap_sys_s14): MAE 0.5281  diff -0.1919  95% [-0.2595, -0.1330]  network better on 40% of formulas  -> network better
  network run 5 (20261203T065247Z_struct_mbj_bandgap_sys_s15): MAE 0.5131  diff -0.2070  95% [-0.3019, -0.1323]  network better on 40% of formulas  -> network better
  network run 6 (20261203T080946Z_struct_mbj_bandgap_sys_s16): MAE 0.5068  diff -0.2133  95% [-0.2763, -0.1587]  network better on 42% of formulas  -> network better
  network run 7 (20261203T081714Z_struct_mbj_bandgap_sys_s17): MAE 0.5119  diff -0.2081  95% [-0.2799, -0.1462]  network better on 39% of formulas  -> network better
  network run 8 (20261204T064001Z_struct_mbj_bandgap_sys_s18): MAE 0.6077  diff -0.1124  95% [-0.2293, +0.0613]  network better on 40% of formulas  -> not distinguishable
  network run 9 (20261204T064621Z_struct_mbj_bandgap_sys_s19): MAE 0.5417  diff -0.1784  95% [-0.2522, -0.1102]  network better on 40% of formulas  -> network better
  network run 10 (20261205T072704Z_struct_mbj_bandgap_sys_s20): MAE 0.6372  diff -0.0829  95% [-0.2224, +0.1284]  network better on 39% of formulas  -> not distinguishable
  network average of 10 runs: MAE 0.4727  diff -0.2473  95% [-0.3209, -0.1803]  network better on 45% of formulas  -> network better
pred_rich: trees MAE 0.5517
  network run 1 (20261202T070454Z_struct_mbj_bandgap_sys_s11): MAE 0.5315  diff -0.0202  95% [-0.0727, +0.0351]  network better on 53% of formulas  -> not distinguishable
  network run 2 (20261202T071340Z_struct_mbj_bandgap_sys_s12): MAE 0.5110  diff -0.0407  95% [-0.0896, +0.0206]  network better on 57% of formulas  -> not distinguishable
  network run 3 (20261202T072158Z_struct_mbj_bandgap_sys_s13): MAE 0.5275  diff -0.0242  95% [-0.0934, +0.0446]  network better on 58% of formulas  -> not distinguishable
  network run 4 (20261203T064606Z_struct_mbj_bandgap_sys_s14): MAE 0.5281  diff -0.0236  95% [-0.0771, +0.0374]  network better on 53% of formulas  -> not distinguishable
  network run 5 (20261203T065247Z_struct_mbj_bandgap_sys_s15): MAE 0.5131  diff -0.0386  95% [-0.1131, +0.0247]  network better on 54% of formulas  -> not distinguishable
  network run 6 (20261203T080946Z_struct_mbj_bandgap_sys_s16): MAE 0.5068  diff -0.0449  95% [-0.0943, +0.0162]  network better on 57% of formulas  -> not distinguishable
  network run 7 (20261203T081714Z_struct_mbj_bandgap_sys_s17): MAE 0.5119  diff -0.0398  95% [-0.0808, +0.0024]  network better on 58% of formulas  -> not distinguishable
  network run 8 (20261204T064001Z_struct_mbj_bandgap_sys_s18): MAE 0.6077  diff +0.0560  95% [-0.0563, +0.2331]  network better on 55% of formulas  -> not distinguishable
  network run 9 (20261204T064621Z_struct_mbj_bandgap_sys_s19): MAE 0.5417  diff -0.0100  95% [-0.0648, +0.0553]  network better on 53% of formulas  -> not distinguishable
  network run 10 (20261205T072704Z_struct_mbj_bandgap_sys_s20): MAE 0.6372  diff +0.0855  95% [-0.0380, +0.2873]  network better on 54% of formulas  -> not distinguishable
  network average of 10 runs: MAE 0.4727  diff -0.0790  95% [-0.1352, -0.0151]  network better on 68% of formulas  -> network better
```

- Strongest trees by validation error: rich (composition: validation MAE 0.6287, comp+cell: validation MAE 0.5719, rich: validation MAE 0.4783).
  - **Fairness checks** (the headline compares the average of runs with ONE tree model):
    - One network at a time: MAE 0.5416 on average; against the trees it is clearly better in 0 of 10 runs.
    - Half average of runs, half trees (no fitted weight): MAE 0.4693; against the trees -0.0824 [-0.111, -0.0512] (network clearly better); against the average of runs -0.00349 [-0.0369, +0.0259] (no clear difference).
    - Median error (the typical row, not pulled by a few bad ones): network average 0.1016, one network 0.128, trees 0.2044.
    - Reading: if the average wins but single networks do not, the gain comes from averaging several networks, not from one network being better than trees.
  - Band gap split: 57% of test crystals have gap exactly 0. On those, network MAE 0.2094 vs trees 0.3134; on the rest, network 0.8216 vs trees 0.8673.

## Prediction intervals (conformal)

For every prediction, an interval "value +/- w" built so that, on rows like the test rows, it contains the true value 90% of the time. w is calibrated on rows the model never trained on (validation crystals; for table families, the other cross-validation folds) and then **checked** on rows the calibration never saw. "Coverage" is how often the interval really contained the truth: 0.90 for a 90% interval means it can be trusted; well below means it is too narrow. For log10 targets a half-width w means "within a factor 10^w". Scaled intervals use the spread between network seeds, so confident rows get narrow intervals.

| Task | Split | Model | 90% half-width | 90% coverage | 80% coverage | 95% coverage | Scaled 90%: median half-width / coverage |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Band gap, TBmBJ (eV) | system, fixed rule | network average (10 network runs) | 1.007 | 0.872 | 0.754 | 0.935 | 0.4579 / 0.901 |
| Band gap, TBmBJ (eV) | system, fixed rule | trees | 1.319 | 0.885 | 0.779 | 0.935 | - |
| Band gap, TBmBJ (eV) | system, fixed rule | blend (10 network runs) | 1.038 | 0.880 | 0.763 | 0.937 | - |


- These are **marginal** guarantees (true on average over rows like the test rows), not a promise for each single material. A material unlike anything in the data (a new element, a far-off composition) can be outside its interval more often; the held-out-elements rows show how much.

## Choosing the recommended crystal model (validation crystals)

Mean error of each model on the VALIDATION crystals of the held-out-systems split, and each model against the strongest trees with a 95% bootstrap over whole chemical systems. A recommendation in `gpu/recipes.json` is changed on these numbers, by a reviewed commit (DEC-028); the test numbers above are re-scored every night and are not used to choose. Both sides are slightly optimistic here: the trees' feature set and each network's best epoch were picked on these crystals.

| Property | Validation crystals (systems) | Trees | Network average | Blend | Network average minus trees (95%) | Blend minus trees (95%) |
| --- | --- | --- | --- | --- | --- | --- |
| Band gap, TBmBJ (eV) | 2040 (1231) | 0.4783 | 0.3571 | 0.3768 | -0.121 [-0.159, -0.0838]: network average clearly better | -0.102 [-0.124, -0.0799]: blend clearly better |

## What each job did

| Job | Status | Minutes | Attempts |
| --- | --- | --- | --- |
| struct_mbj_bandgap_sys_s20 | done | 7.2 | 1 |

## What this does and does not show

- Every number is from historical data or DFT calculations. None of it is a new measurement, so none of it is evidence of a discovery; a sealed set of new measurements is still the missing evidence.
- Tabular families: the old fixed test splits were already looked at by earlier work, so this report uses cross-validation with cross-fitted selection instead. Concrete is exploratory.
- Crystal properties on the formula split: crystals of the same structure type with different elements can sit on both sides, so expect the real error on genuinely new chemistries to be larger. The held-out-systems section (when present) is the harder test; even it keeps every element and most sub-systems in training, so it is not a "new element" test.
- Each comparison is one of many; with a 95% interval, a few "clear" results are expected by chance. Treat single clear wins as leads to confirm, not as findings.
- Rows of a family that share a source (paper, alloy system, mix) were always kept together in a fold.

## Suggested next steps

1. Held-out chemical systems (networks by rule: fixed rule): network average clearly better on Band gap, TBmBJ (eV); trees clearly better on none. This is the comparison to quote.
