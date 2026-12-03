# Pipeline report: 20261203T055418Z_nightly

Generated 2026-12-03 02:00:03. Folder: `gpu\runs\pipeline\20261203T055418Z_nightly`

## Nightly: the current model for every task

Retrained tonight: tab:alloys, tab:polymers, tab:electrolytes, crystal:shear_modulus_gv, crystal:mbj_bandgap. Unchanged: tab:insulators, tab:concrete, tab:chemistry, tab:cleaning_pcmc, tab:cleaning_tension, tab:corrosion, crystal:bulk_modulus_kv, crystal:formation_energy_peratom, crystal:optb88vdw_bandgap. crystal:mbj_bandgap grew from 3 to 5 network seeds (same data, recipe and code; DEC-023). crystal:shear_modulus_gv was re-registered as blend (was trees) without retraining (DEC-028).

| Task | Recommended model | Test MAE | Strongest trees MAE | 90% interval half-width / coverage | Trained |
| --- | --- | --- | --- | --- | --- |
| crystal:bulk_modulus_kv | blend | 0.08189 | 0.09154 | 0.1383 / 0.8836 | 2026-12-02 05:20:37 (20261202T065614Z_nightly) |
| crystal:formation_energy_peratom | network | 0.03718 | 0.1295 | 0.07266 / 0.8854 | 2026-12-02 05:20:37 (20261202T065614Z_nightly) |
| crystal:mbj_bandgap | blend | 0.4648 | 0.5517 | 1.057 / 0.8801 | 2026-12-03 01:59:55 (20261203T055418Z_nightly) |
| crystal:optb88vdw_bandgap | network | 0.1836 | 0.307 | 0.4247 / 0.8735 | 2026-12-02 05:20:37 (20261202T065614Z_nightly) |
| crystal:shear_modulus_gv | blend | 0.1481 | 0.154 | 0.2876 / 0.8874 | 2026-12-03 01:59:55 (20261203T055418Z_nightly) |
| tab:alloys | trees | 59.93 | 59.93 | 143.9 / 0.8891 | 2026-12-03 01:59:55 (20261203T055418Z_nightly) |
| tab:chemistry | blend | 0.7298 | 0.7736 | 1.667 / 0.9005 | 2026-11-27 07:49:16 (20261127T063145Z_nightly) |
| tab:cleaning_pcmc | trees | 0.5266 | 0.5266 | 1.242 / 0.8989 | 2026-11-27 07:49:16 (20261127T063145Z_nightly) |
| tab:cleaning_tension | trees | 4.844 | 4.844 | 10.23 / 0.9002 | 2026-11-27 07:49:16 (20261127T063145Z_nightly) |
| tab:concrete | trees | 12.06 | 12.06 | 20.42 / 0.8625 | 2026-11-27 07:49:16 (20261127T063145Z_nightly) |
| tab:corrosion | trees | 0.7723 | 0.7723 | 1.611 / 0.8981 | 2026-11-27 07:49:16 (20261127T063145Z_nightly) |
| tab:electrolytes | trees | 1.311 | 1.311 | 3.041 / 0.9048 | 2026-12-03 01:59:55 (20261203T055418Z_nightly) |
| tab:insulators | blend | 0.1164 | 0.1223 | 0.2462 / 0.9051 | 2026-11-27 07:49:16 (20261127T063145Z_nightly) |
| tab:polymers | blend | 20.2 | 20.77 | 48.36 / 0.9005 | 2026-12-03 01:59:55 (20261203T055418Z_nightly) |

Intervals are for the recommended model (for crystal runs made before trees saved validation predictions, for the network average). Recipes: `gpu/recipes.json`.

## At a glance

- Jobs: **8 finished**, 0 failed or timed out, 0 not run (stopped or out of time) of 8. GPU job time: 1.09 h.
- Table-based families (3 with results). Average of the network seeds against one tuned tree model: network clearly better on 0, trees clearly better on 0, no clear difference on 3. **One network at a time**: clearly better in every seed on 0, trees clearly better in every seed on 2, mixed or unclear on 1.
- Crystal-structure properties (0 with results), against the stronger trees. Average of runs: network clearly better on 0, trees clearly better on 0, no clear difference on 0. **Single runs**: clearly better in every run on 0, mixed or unclear on 0, trees clearly better in every run on 0.
- **90% prediction intervals**: coverage between 0.87 and 0.93 for 14 of 15 task/model rows (lowest 0.87); see "Prediction intervals".
- **Held-out chemical systems** (2 properties; networks by rule: fixed rule), against the strongest trees. Average of runs: network clearly better on 1, trees clearly better on 0, no clear difference on 1. Single runs: clearly better in every run on 0, mixed or unclear on 1, trees clearly better in every run on 1.
- GPU: peak temperature 60 C, peak power 58.8 W, peak memory 538 MiB, average utilisation 17% (389 samples).
- Sealed data: the sealed concrete folder (lab/vault/) is unchanged: same files, sizes and modification times; this pipeline never reads it.

**Averages versus single networks.** The headline "average" verdict compares several networks averaged together with ONE tree model, which favours the network just by averaging. The "one network at a time" verdict removes that. If the two disagree, the win is an ensemble effect; the fairness checks under each family also show a no-fit blend of networks and trees.

**How to read the verdicts.** "Network clearly better" means the whole 95% bootstrap interval of (network error minus trees error) is below zero; "trees clearly better" means it is entirely above zero; anything else is "no clear difference". The bootstrap resamples whole groups (mixes, alloy systems, papers, formulas), never single rows.

## Table-based families: network sweep against tuned trees

Each network number is the best of a large sweep, **chosen without looking at the rows it is scored on** (cross-fitted); the trees and the linear models get exactly the same treatment. MAE = typical size of the miss, in the unit shown (lower is better).

| Family | Predicts | Rows / groups | Guess the average | Best linear | Best trees | Network: average of seeds | Network: one seed | Average minus trees (95% interval) | Verdict: average | Verdict: one network at a time |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Alloys (hardness) | Vickers hardness, HV | 577 / 437 | 170.4 | 97.17 | 59.93 | 64.16 | 69.14 | +4.23 [-0.147, +8.77] | **no clear difference** | trees clearly better in all 5 runs |
| Polymers (glass transition) | glass-transition temperature Tg, K | 1025 / 779 | 88.58 | 29.73 | 20.77 | 21.96 | 22.97 | +1.2 [-0.0882, +2.44] | **no clear difference** | trees clearly better in all 5 runs |
| Solid electrolytes (conductivity) | log10 room-temperature ionic conductivity, log10(S/cm); OBELiX training partition plus 152 rows from McHaffie et al. 2025 (CC0) | 630 / 201 | 2.026 | 2.047 | 1.311 | 1.44 | 1.49 | +0.129 [-0.00672, +0.305] | **no clear difference** | clearly better in 0 of 5 runs, clearly worse in 3 |

### Alloys (hardness)

- 288 network settings x 5 seeds, 9 tree and 5 linear baseline models, 3-fold grouped cross-validation (577 rows).
- Cross-fitted: network MAE 64.16 (R2 0.792), trees 59.93 (R2 0.82), linear 97.17, guess-the-average 170.4.
- Without the correction (best setting picked on the same folds it is scored on, **optimistic**): network 61.45, trees 59.34, linear 97.17.
- On the 426 original rows only (the rows of runs before data was added, same folds): network MAE 74.28, trees 71.08, guess-the-average 177.
- One seed instead of the average of 5: network MAE 69.74.
- Network versus linear models: -33 [-40.5, -25.7], network clearly better.
- Settings chosen on each fold: hidden [128, 64], 150 epochs, lr 0.004, decay 0.0001, squared loss; hidden [64, 32], 300 epochs, lr 0.001, decay 0.0001, squared loss; hidden [64, 32], 600 epochs, lr 0.001, decay 0.0001, squared loss
  - **Fairness checks** (the headline compares the network average with ONE tree model):
    - One network at a time: MAE 69.14 on average; against the trees it is trees clearly better in all 5 runs.
    - Average of the 3 best tree models: MAE 60.35; the network average against it: +3.81 [-0.565, +8.44], no clear difference.
    - Half network average, half trees (no fitted weight): MAE 58.92; against the trees -1.01 [-3.2, +1.23] (no clear difference); against the network average -5.24 [-7.93, -2.63] (network clearly better).
    - Median error (the typical row, not pulled by a few bad ones): network average 37.87, one network 41.62, trees 39.24, top-3 trees averaged 39.83.

### Polymers (glass transition)

- 288 network settings x 5 seeds, 9 tree and 5 linear baseline models, 3-fold grouped cross-validation (1025 rows).
- Cross-fitted: network MAE 21.96 (R2 0.881), trees 20.77 (R2 0.901), linear 29.73, guess-the-average 88.58.
- Without the correction (best setting picked on the same folds it is scored on, **optimistic**): network 21.68, trees 20.77, linear 29.6.
- On the 514 original rows only (the rows of runs before data was added, same folds): network MAE 14.99, trees 15.02, guess-the-average 80.6.
- One seed instead of the average of 5: network MAE 22.67.
- Network versus linear models: -7.77 [-9.5, -6.1], network clearly better.
- Settings chosen on each fold: hidden [256, 128], 400 epochs, lr 0.002, decay 0.0001, huber loss; hidden [256, 128], 400 epochs, lr 0.004, decay 0.0001, huber loss
  - **Fairness checks** (the headline compares the network average with ONE tree model):
    - One network at a time: MAE 22.97 on average; against the trees it is trees clearly better in all 5 runs.
    - Average of the 3 best tree models: MAE 20.96; the network average against it: +0.998 [-0.256, +2.18], no clear difference.
    - Half network average, half trees (no fitted weight): MAE 20.2; against the trees -0.571 [-1.3, +0.115] (no clear difference); against the network average -1.77 [-2.41, -1.12] (network clearly better).
    - Median error (the typical row, not pulled by a few bad ones): network average 11.05, one network 12.6, trees 10.36, top-3 trees averaged 10.58.

### Solid electrolytes (conductivity)

- 288 network settings x 5 seeds, 9 tree and 5 linear baseline models, 5-fold grouped cross-validation (630 rows).
- Cross-fitted: network MAE 1.44 (R2 0.341), trees 1.311 (R2 0.464), linear 2.047, guess-the-average 2.026.
- Without the correction (best setting picked on the same folds it is scored on, **optimistic**): network 1.37, trees 1.228, linear 2.047.
- On the 478 OBELiX rows only (the OBELiX rows with their folds; since DEC-033 the 29 recorded as 1e-15 S/cm are trained and scored at -10, so this line does not compare with nights before 3 Dec 2026: the measured line below does): network MAE 1.441, trees 1.317, guess-the-average 2.101.
- On the 449 OBELiX measured rows only (the OBELiX rows with a measured value, without the rows recorded as 1e-15 S/cm, which the source gives only as below 1e-10 (DEC-033); the same rows in every run, so this is the comparable error): network MAE 1.318, trees 1.231, guess-the-average 1.911.
- One seed instead of the average of 5: network MAE 1.458.
- Network versus linear models: -0.607 [-0.809, -0.345], network clearly better.
- Settings chosen on each fold: hidden [128, 64], 150 epochs, lr 0.004, decay 0.0001, huber loss; hidden [128, 64], 600 epochs, lr 0.002, decay 0.001, huber loss; hidden [128, 64], 600 epochs, lr 0.004, decay 0.0001, huber loss
  - **Fairness checks** (the headline compares the network average with ONE tree model):
    - One network at a time: MAE 1.49 on average; against the trees it is clearly better in 0 of 5 runs, clearly worse in 3.
    - Average of the 3 best tree models: MAE 1.236; the network average against it: +0.204 [+0.0849, +0.357], trees clearly better.
    - Half network average, half trees (no fitted weight): MAE 1.316; against the trees +0.00524 [-0.0757, +0.102] (no clear difference); against the network average -0.124 [-0.206, -0.0649] (network clearly better).
    - Median error (the typical row, not pulled by a few bad ones): network average 0.8677, one network 0.9262, trees 0.8931, top-3 trees averaged 0.8318.

## Crystal-structure networks against trees (split by exact formula)

A crystal-graph network learns from the atom positions. The trees get element fractions, fractions plus cell volume, or (when that job ran) element-property statistics plus neighbour-geometry statistics; the opponent in each verdict is the tree set with the lowest *validation* error. Test error is on formulas the models never saw. All labels are **DFT calculations**, not measurements.

## Crystal-structure networks on HELD-OUT CHEMICAL SYSTEMS

The harder test. Every crystal whose element combination (Fe-O, Li-Fe-P-O, ...) lands in the test set is absent from training, so the test error says how the models do on element combinations they have never seen. Same models, same trees, same verdict rules as above. Expect larger errors than the formula split; what matters is the comparison. All labels are **DFT calculations**.

Neighbour rule: networks built with the fixed rule (every neighbour tied with the 12th is kept; invariant); structure-feature trees with the same.

| Property | Crystals (train / test) | Guess the average | Linear | Trees: fractions | Trees: + cell | Trees: + structure features | Network: mean of single runs | Network: average of runs | Average minus the strongest trees (95% interval) | Verdict: average | Verdict: single runs | Speed |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Band gap, TBmBJ (eV) | 16884 / 2127 | 1.825 | 1.21 | 0.7456 | 0.7201 | 0.5517 | 0.5222 (5 runs) | 0.467 | -0.0847 [-0.14, -0.0281] vs rich | **network clearly better** | clearly better in 0 of 5 runs | 3924 crystals/s |
| Shear modulus (log10 GPa) | 23890 / 3045 | 0.3639 | 0.2571 | 0.2196 | 0.1862 | 0.154 | 0.179 (10 runs) | 0.1549 | +0.000942 [-0.00376, +0.00566] vs rich | **no clear difference** | trees clearly better in all 10 runs | 5677 crystals/s |

### Band gap, TBmBJ (eV) (held-out systems)

```
network single-run test MAE over 5 runs: mean 0.5222, sd 0.0095
2127 test rows, 1216 formulas; difference = MAE(network) - MAE(trees); negative favours the network

pred_composition: trees MAE 0.7456
  network run 1 (20261202T070454Z_struct_mbj_bandgap_sys_s11): MAE 0.5315  diff -0.2141  95% [-0.2777, -0.1520]  network better on 39% of formulas  -> network better
  network run 2 (20261202T071340Z_struct_mbj_bandgap_sys_s12): MAE 0.5110  diff -0.2346  95% [-0.2976, -0.1759]  network better on 39% of formulas  -> network better
  network run 3 (20261202T072158Z_struct_mbj_bandgap_sys_s13): MAE 0.5275  diff -0.2181  95% [-0.2855, -0.1550]  network better on 41% of formulas  -> network better
  network run 4 (20261203T064606Z_struct_mbj_bandgap_sys_s14): MAE 0.5281  diff -0.2175  95% [-0.2766, -0.1627]  network better on 40% of formulas  -> network better
  network run 5 (20261203T065247Z_struct_mbj_bandgap_sys_s15): MAE 0.5131  diff -0.2325  95% [-0.3094, -0.1633]  network better on 39% of formulas  -> network better
  network average of 5 runs: MAE 0.4670  diff -0.2786  95% [-0.3408, -0.2196]  network better on 44% of formulas  -> network better
pred_comp_cell: trees MAE 0.7201
  network run 1 (20261202T070454Z_struct_mbj_bandgap_sys_s11): MAE 0.5315  diff -0.1886  95% [-0.2618, -0.1247]  network better on 39% of formulas  -> network better
  network run 2 (20261202T071340Z_struct_mbj_bandgap_sys_s12): MAE 0.5110  diff -0.2091  95% [-0.2756, -0.1508]  network better on 39% of formulas  -> network better
  network run 3 (20261202T072158Z_struct_mbj_bandgap_sys_s13): MAE 0.5275  diff -0.1925  95% [-0.2780, -0.1233]  network better on 42% of formulas  -> network better
  network run 4 (20261203T064606Z_struct_mbj_bandgap_sys_s14): MAE 0.5281  diff -0.1919  95% [-0.2595, -0.1330]  network better on 40% of formulas  -> network better
  network run 5 (20261203T065247Z_struct_mbj_bandgap_sys_s15): MAE 0.5131  diff -0.2070  95% [-0.3019, -0.1323]  network better on 40% of formulas  -> network better
  network average of 5 runs: MAE 0.4670  diff -0.2530  95% [-0.3272, -0.1903]  network better on 44% of formulas  -> network better
pred_rich: trees MAE 0.5517
  network run 1 (20261202T070454Z_struct_mbj_bandgap_sys_s11): MAE 0.5315  diff -0.0202  95% [-0.0727, +0.0351]  network better on 53% of formulas  -> not distinguishable
  network run 2 (20261202T071340Z_struct_mbj_bandgap_sys_s12): MAE 0.5110  diff -0.0407  95% [-0.0896, +0.0206]  network better on 57% of formulas  -> not distinguishable
  network run 3 (20261202T072158Z_struct_mbj_bandgap_sys_s13): MAE 0.5275  diff -0.0242  95% [-0.0934, +0.0446]  network better on 58% of formulas  -> not distinguishable
  network run 4 (20261203T064606Z_struct_mbj_bandgap_sys_s14): MAE 0.5281  diff -0.0236  95% [-0.0771, +0.0374]  network better on 53% of formulas  -> not distinguishable
  network run 5 (20261203T065247Z_struct_mbj_bandgap_sys_s15): MAE 0.5131  diff -0.0386  95% [-0.1131, +0.0247]  network better on 54% of formulas  -> not distinguishable
  network average of 5 runs: MAE 0.4670  diff -0.0847  95% [-0.1403, -0.0281]  network better on 66% of formulas  -> network better
```

- Strongest trees by validation error: rich (composition: validation MAE 0.6287, comp+cell: validation MAE 0.5719, rich: validation MAE 0.4783).
  - **Fairness checks** (the headline compares the average of runs with ONE tree model):
    - One network at a time: MAE 0.5222 on average; against the trees it is clearly better in 0 of 5 runs.
    - Half average of runs, half trees (no fitted weight): MAE 0.4648; against the trees -0.0869 [-0.116, -0.0573] (network clearly better); against the average of runs -0.00222 [-0.0315, +0.027] (no clear difference).
    - Median error (the typical row, not pulled by a few bad ones): network average 0.1067, one network 0.128, trees 0.2044.
    - Reading: if the average wins but single networks do not, the gain comes from averaging several networks, not from one network being better than trees.
  - Band gap split: 57% of test crystals have gap exactly 0. On those, network MAE 0.2051 vs trees 0.3134; on the rest, network 0.814 vs trees 0.8673.

### Shear modulus (log10 GPa) (held-out systems)

```
network single-run test MAE over 10 runs: mean 0.1790, sd 0.0019
3045 test rows, 1515 formulas; difference = MAE(network) - MAE(trees); negative favours the network

pred_composition: trees MAE 0.2196
  network run 1 (20261127T101918Z_struct_shear_modulus_gv_sys_s11): MAE 0.1789  diff -0.0407  95% [-0.0521, -0.0305]  network better on 56% of formulas  -> network better
  network run 2 (20261127T102730Z_struct_shear_modulus_gv_sys_s12): MAE 0.1811  diff -0.0385  95% [-0.0488, -0.0283]  network better on 58% of formulas  -> network better
  network run 3 (20261127T103539Z_struct_shear_modulus_gv_sys_s13): MAE 0.1823  diff -0.0373  95% [-0.0488, -0.0264]  network better on 54% of formulas  -> network better
  network run 4 (20261128T081352Z_struct_shear_modulus_gv_sys_s14): MAE 0.1796  diff -0.0400  95% [-0.0507, -0.0299]  network better on 58% of formulas  -> network better
  network run 5 (20261128T082519Z_struct_shear_modulus_gv_sys_s15): MAE 0.1766  diff -0.0430  95% [-0.0532, -0.0334]  network better on 58% of formulas  -> network better
  network run 6 (20261129T064510Z_struct_shear_modulus_gv_sys_s16): MAE 0.1799  diff -0.0397  95% [-0.0513, -0.0288]  network better on 56% of formulas  -> network better
  network run 7 (20261129T065055Z_struct_shear_modulus_gv_sys_s17): MAE 0.1768  diff -0.0429  95% [-0.0533, -0.0329]  network better on 58% of formulas  -> network better
  network run 8 (20261201T183031Z_struct_shear_modulus_gv_sys_s18): MAE 0.1783  diff -0.0413  95% [-0.0523, -0.0309]  network better on 59% of formulas  -> network better
  network run 9 (20261201T183608Z_struct_shear_modulus_gv_sys_s19): MAE 0.1797  diff -0.0399  95% [-0.0513, -0.0293]  network better on 56% of formulas  -> network better
  network run 10 (20261202T074353Z_struct_shear_modulus_gv_sys_s20): MAE 0.1769  diff -0.0427  95% [-0.0529, -0.0329]  network better on 58% of formulas  -> network better
  network average of 10 runs: MAE 0.1549  diff -0.0647  95% [-0.0759, -0.0546]  network better on 66% of formulas  -> network better
pred_comp_cell: trees MAE 0.1862
  network run 1 (20261127T101918Z_struct_shear_modulus_gv_sys_s11): MAE 0.1789  diff -0.0072  95% [-0.0143, -0.0007]  network better on 50% of formulas  -> network better
  network run 2 (20261127T102730Z_struct_shear_modulus_gv_sys_s12): MAE 0.1811  diff -0.0050  95% [-0.0120, +0.0023]  network better on 49% of formulas  -> not distinguishable
  network run 3 (20261127T103539Z_struct_shear_modulus_gv_sys_s13): MAE 0.1823  diff -0.0039  95% [-0.0111, +0.0035]  network better on 48% of formulas  -> not distinguishable
  network run 4 (20261128T081352Z_struct_shear_modulus_gv_sys_s14): MAE 0.1796  diff -0.0066  95% [-0.0136, -0.0000]  network better on 51% of formulas  -> network better
  network run 5 (20261128T082519Z_struct_shear_modulus_gv_sys_s15): MAE 0.1766  diff -0.0096  95% [-0.0166, -0.0026]  network better on 51% of formulas  -> network better
  network run 6 (20261129T064510Z_struct_shear_modulus_gv_sys_s16): MAE 0.1799  diff -0.0063  95% [-0.0134, +0.0011]  network better on 49% of formulas  -> not distinguishable
  network run 7 (20261129T065055Z_struct_shear_modulus_gv_sys_s17): MAE 0.1768  diff -0.0094  95% [-0.0165, -0.0020]  network better on 53% of formulas  -> network better
  network run 8 (20261201T183031Z_struct_shear_modulus_gv_sys_s18): MAE 0.1783  diff -0.0079  95% [-0.0148, -0.0004]  network better on 52% of formulas  -> network better
  network run 9 (20261201T183608Z_struct_shear_modulus_gv_sys_s19): MAE 0.1797  diff -0.0065  95% [-0.0139, +0.0007]  network better on 50% of formulas  -> not distinguishable
  network run 10 (20261202T074353Z_struct_shear_modulus_gv_sys_s20): MAE 0.1769  diff -0.0093  95% [-0.0163, -0.0019]  network better on 52% of formulas  -> network better
  network average of 10 runs: MAE 0.1549  diff -0.0312  95% [-0.0373, -0.0250]  network better on 61% of formulas  -> network better
pred_rich: trees MAE 0.1540
  network run 1 (20261127T101918Z_struct_shear_modulus_gv_sys_s11): MAE 0.1789  diff +0.0249  95% [+0.0190, +0.0311]  network better on 40% of formulas  -> trees better
  network run 2 (20261127T102730Z_struct_shear_modulus_gv_sys_s12): MAE 0.1811  diff +0.0272  95% [+0.0215, +0.0330]  network better on 39% of formulas  -> trees better
  network run 3 (20261127T103539Z_struct_shear_modulus_gv_sys_s13): MAE 0.1823  diff +0.0283  95% [+0.0226, +0.0346]  network better on 38% of formulas  -> trees better
  network run 4 (20261128T081352Z_struct_shear_modulus_gv_sys_s14): MAE 0.1796  diff +0.0256  95% [+0.0197, +0.0317]  network better on 42% of formulas  -> trees better
  network run 5 (20261128T082519Z_struct_shear_modulus_gv_sys_s15): MAE 0.1766  diff +0.0226  95% [+0.0168, +0.0286]  network better on 41% of formulas  -> trees better
  network run 6 (20261129T064510Z_struct_shear_modulus_gv_sys_s16): MAE 0.1799  diff +0.0259  95% [+0.0201, +0.0316]  network better on 39% of formulas  -> trees better
  network run 7 (20261129T065055Z_struct_shear_modulus_gv_sys_s17): MAE 0.1768  diff +0.0228  95% [+0.0160, +0.0299]  network better on 40% of formulas  -> trees better
  network run 8 (20261201T183031Z_struct_shear_modulus_gv_sys_s18): MAE 0.1783  diff +0.0243  95% [+0.0177, +0.0311]  network better on 44% of formulas  -> trees better
  network run 9 (20261201T183608Z_struct_shear_modulus_gv_sys_s19): MAE 0.1797  diff +0.0257  95% [+0.0194, +0.0323]  network better on 40% of formulas  -> trees better
  network run 10 (20261202T074353Z_struct_shear_modulus_gv_sys_s20): MAE 0.1769  diff +0.0229  95% [+0.0158, +0.0309]  network better on 41% of formulas  -> trees better
  network average of 10 runs: MAE 0.1549  diff +0.0009  95% [-0.0038, +0.0057]  network better on 49% of formulas  -> not distinguishable
```

- Strongest trees by validation error: rich (composition: validation MAE 0.1984, comp+cell: validation MAE 0.1736, rich: validation MAE 0.1486).
  - **Fairness checks** (the headline compares the average of runs with ONE tree model):
    - One network at a time: MAE 0.179 on average; against the trees it is trees clearly better in all 10 runs.
    - Half average of runs, half trees (no fitted weight): MAE 0.1481; against the trees -0.00594 [-0.00842, -0.00338] (network clearly better); against the average of runs -0.00688 [-0.00929, -0.00445] (network clearly better).
    - Median error (the typical row, not pulled by a few bad ones): network average 0.08659, one network 0.1072, trees 0.09132.

## Prediction intervals (conformal)

For every prediction, an interval "value +/- w" built so that, on rows like the test rows, it contains the true value 90% of the time. w is calibrated on rows the model never trained on (validation crystals; for table families, the other cross-validation folds) and then **checked** on rows the calibration never saw. "Coverage" is how often the interval really contained the truth: 0.90 for a 90% interval means it can be trusted; well below means it is too narrow. For log10 targets a half-width w means "within a factor 10^w". Scaled intervals use the spread between network seeds, so confident rows get narrow intervals.

| Task | Split | Model | 90% half-width | 90% coverage | 80% coverage | 95% coverage | Scaled 90%: median half-width / coverage |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Alloys (hardness) | - | trees | 143.9 | 0.889 | 0.809 | 0.951 | - |
| Alloys (hardness) | - | network average | 159.2 | 0.905 | 0.808 | 0.931 | - |
| Alloys (hardness) | - | blend | 139 | 0.887 | 0.806 | 0.934 | - |
| Polymers (glass transition) | - | trees | 53.6 | 0.901 | 0.801 | 0.950 | - |
| Polymers (glass transition) | - | network average | 54.48 | 0.900 | 0.805 | 0.951 | - |
| Polymers (glass transition) | - | blend | 48.36 | 0.900 | 0.802 | 0.949 | - |
| Solid electrolytes (conductivity) | - | trees | 3.041 | 0.905 | 0.800 | 0.948 | - |
| Solid electrolytes (conductivity) | - | network average | 3.747 | 0.898 | 0.794 | 0.949 | - |
| Solid electrolytes (conductivity) | - | blend | 3.233 | 0.902 | 0.802 | 0.948 | - |
| Band gap, TBmBJ (eV) | system, fixed rule | network average (5 network runs) | 1.006 | 0.868 | 0.759 | 0.932 | 0.4361 / 0.892 |
| Band gap, TBmBJ (eV) | system, fixed rule | trees | 1.319 | 0.885 | 0.779 | 0.935 | - |
| Band gap, TBmBJ (eV) | system, fixed rule | blend (5 network runs) | 1.057 | 0.880 | 0.760 | 0.940 | - |
| Shear modulus (log10 GPa) | system, fixed rule | network average (10 network runs) | 0.3172 | 0.892 | 0.794 | 0.949 | 0.2554 / 0.885 |
| Shear modulus (log10 GPa) | system, fixed rule | trees | 0.2982 | 0.889 | 0.785 | 0.948 | - |
| Shear modulus (log10 GPa) | system, fixed rule | blend (10 network runs) | 0.2876 | 0.887 | 0.793 | 0.952 | - |


- These are **marginal** guarantees (true on average over rows like the test rows), not a promise for each single material. A material unlike anything in the data (a new element, a far-off composition) can be outside its interval more often; the held-out-elements rows show how much.

## Choosing the recommended crystal model (validation crystals)

Mean error of each model on the VALIDATION crystals of the held-out-systems split, and each model against the strongest trees with a 95% bootstrap over whole chemical systems. A recommendation in `gpu/recipes.json` is changed on these numbers, by a reviewed commit (DEC-028); the test numbers above are re-scored every night and are not used to choose. Both sides are slightly optimistic here: the trees' feature set and each network's best epoch were picked on these crystals.

| Property | Validation crystals (systems) | Trees | Network average | Blend | Network average minus trees (95%) | Blend minus trees (95%) |
| --- | --- | --- | --- | --- | --- | --- |
| Band gap, TBmBJ (eV) | 2040 (1231) | 0.4783 | 0.369 | 0.3808 | -0.109 [-0.15, -0.0689]: network average clearly better | -0.0975 [-0.121, -0.0741]: blend clearly better |
| Shear modulus (log10 GPa) | 2831 (1482) | 0.1486 | 0.1494 | 0.142 | +0.00086 [-0.00344, +0.00511]: no clear difference | -0.00657 [-0.00875, -0.00439]: blend clearly better |

## What each job did

| Job | Status | Minutes | Attempts |
| --- | --- | --- | --- |
| tab_alloys | done | 12.3 | 1 |
| base_alloys | done | 0.3 | 1 |
| tab_polymers | done | 14.0 | 1 |
| base_polymers | done | 0.8 | 1 |
| tab_electrolytes | done | 25.3 | 1 |
| base_electrolytes | done | 0.6 | 1 |
| struct_mbj_bandgap_sys_s14 | done | 6.7 | 1 |
| struct_mbj_bandgap_sys_s15 | done | 7.1 | 1 |

## What this does and does not show

- Every number is from historical data or DFT calculations. None of it is a new measurement, so none of it is evidence of a discovery; a sealed set of new measurements is still the missing evidence.
- Tabular families: the old fixed test splits were already looked at by earlier work, so this report uses cross-validation with cross-fitted selection instead. Concrete is exploratory.
- Crystal properties on the formula split: crystals of the same structure type with different elements can sit on both sides, so expect the real error on genuinely new chemistries to be larger. The held-out-systems section (when present) is the harder test; even it keeps every element and most sub-systems in training, so it is not a "new element" test.
- Each comparison is one of many; with a 95% interval, a few "clear" results are expected by chance. Treat single clear wins as leads to confirm, not as findings.
- Rows of a family that share a source (paper, alloy system, mix) were always kept together in a fold.

## Suggested next steps

1. Held-out chemical systems (networks by rule: fixed rule): network average clearly better on Band gap, TBmBJ (eV); trees clearly better on none. This is the comparison to quote.
2. On the table-based families the network did not clearly beat tuned trees, even with the whole sweep and the correction for picking the best setting. That points to the amount and kind of data, not the compute, as the limit [likely, not proven]; more rows or better descriptors are the likelier lever than a bigger sweep.
