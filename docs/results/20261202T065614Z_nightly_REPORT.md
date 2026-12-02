# Pipeline report: 20261202T065614Z_nightly

Generated 2026-12-02 05:21:02. Folder: `gpu\runs\pipeline\20261202T065614Z_nightly`

## Nightly: the current model for every task

Retrained tonight: tab:polymers, crystal:mbj_bandgap, crystal:bulk_modulus_kv, crystal:shear_modulus_gv, crystal:formation_energy_peratom, crystal:optb88vdw_bandgap. Unchanged: tab:alloys, tab:electrolytes, tab:insulators, tab:concrete, tab:chemistry, tab:cleaning_pcmc, tab:cleaning_tension, tab:corrosion. crystal:bulk_modulus_kv grew from 9 to 10 network seeds (same data, recipe and code; DEC-023). crystal:shear_modulus_gv grew from 9 to 10 network seeds (same data, recipe and code; DEC-023). crystal:formation_energy_peratom grew from 8 to 10 network seeds (same data, recipe and code; DEC-023). crystal:optb88vdw_bandgap grew from 8 to 10 network seeds (same data, recipe and code; DEC-023).

| Task | Recommended model | Test MAE | Strongest trees MAE | 90% interval half-width / coverage | Trained |
| --- | --- | --- | --- | --- | --- |
| crystal:bulk_modulus_kv | blend | 0.08189 | 0.09154 | 0.1383 / 0.8836 | 2026-12-02 05:20:37 (20261202T065614Z_nightly) |
| crystal:formation_energy_peratom | network | 0.03718 | 0.1295 | 0.07266 / 0.8854 | 2026-12-02 05:20:37 (20261202T065614Z_nightly) |
| crystal:mbj_bandgap | blend | 0.466 | 0.5517 | 1.073 / 0.8867 | 2026-12-02 05:20:37 (20261202T065614Z_nightly) |
| crystal:optb88vdw_bandgap | network | 0.1836 | 0.307 | 0.4247 / 0.8735 | 2026-12-02 05:20:37 (20261202T065614Z_nightly) |
| crystal:shear_modulus_gv | trees | 0.154 | 0.154 | 0.2982 / 0.8893 | 2026-12-02 05:20:37 (20261202T065614Z_nightly) |
| tab:alloys | trees | 70.9 | 70.9 | 161.6 / 0.885 | 2026-11-27 07:49:16 (20261127T063145Z_nightly) |
| tab:chemistry | blend | 0.7298 | 0.7736 | 1.667 / 0.9005 | 2026-11-27 07:49:16 (20261127T063145Z_nightly) |
| tab:cleaning_pcmc | trees | 0.5266 | 0.5266 | 1.242 / 0.8989 | 2026-11-27 07:49:16 (20261127T063145Z_nightly) |
| tab:cleaning_tension | trees | 4.844 | 4.844 | 10.23 / 0.9002 | 2026-11-27 07:49:16 (20261127T063145Z_nightly) |
| tab:concrete | trees | 12.06 | 12.06 | 20.42 / 0.8625 | 2026-11-27 07:49:16 (20261127T063145Z_nightly) |
| tab:corrosion | trees | 0.7723 | 0.7723 | 1.611 / 0.8981 | 2026-11-27 07:49:16 (20261127T063145Z_nightly) |
| tab:electrolytes | trees | 1.413 | 1.413 | 3.316 / 0.8968 | 2026-11-29 03:31:25 (20261129T061729Z_nightly) |
| tab:insulators | blend | 0.1164 | 0.1223 | 0.2462 / 0.9051 | 2026-11-27 07:49:16 (20261127T063145Z_nightly) |
| tab:polymers | blend | 13.08 | 14.71 | 34.31 / 0.9005 | 2026-12-02 05:20:37 (20261202T065614Z_nightly) |

Intervals are for the recommended model (for crystal runs made before trees saved validation predictions, for the network average). Recipes: `gpu/recipes.json`.

## At a glance

- Jobs: **12 finished**, 0 failed or timed out, 0 not run (stopped or out of time) of 12. GPU job time: 3.40 h.
- Table-based families (1 with results). Average of the network seeds against one tuned tree model: network clearly better on 0, trees clearly better on 0, no clear difference on 1. **One network at a time**: clearly better in every seed on 0, trees clearly better in every seed on 0, mixed or unclear on 1.
- Crystal-structure properties (0 with results), against the stronger trees. Average of runs: network clearly better on 0, trees clearly better on 0, no clear difference on 0. **Single runs**: clearly better in every run on 0, mixed or unclear on 0, trees clearly better in every run on 0.
- **90% prediction intervals**: coverage between 0.87 and 0.93 for 15 of 18 task/model rows (lowest 0.87); see "Prediction intervals".
- **Held-out chemical systems** (5 properties; networks by rule: fixed rule), against the strongest trees. Average of runs: network clearly better on 4, trees clearly better on 0, no clear difference on 1. Single runs: clearly better in every run on 2, mixed or unclear on 1, trees clearly better in every run on 2.
- GPU: peak temperature 63 C, peak power 60.5 W, peak memory 824 MiB, average utilisation 17.8% (1210 samples).
- Sealed data: the sealed concrete folder (lab/vault/) is unchanged: same files, sizes and modification times; this pipeline never reads it.

**Averages versus single networks.** The headline "average" verdict compares several networks averaged together with ONE tree model, which favours the network just by averaging. The "one network at a time" verdict removes that. If the two disagree, the win is an ensemble effect; the fairness checks under each family also show a no-fit blend of networks and trees.

**How to read the verdicts.** "Network clearly better" means the whole 95% bootstrap interval of (network error minus trees error) is below zero; "trees clearly better" means it is entirely above zero; anything else is "no clear difference". The bootstrap resamples whole groups (mixes, alloy systems, papers, formulas), never single rows.

## Table-based families: network sweep against tuned trees

Each network number is the best of a large sweep, **chosen without looking at the rows it is scored on** (cross-fitted); the trees and the linear models get exactly the same treatment. MAE = typical size of the miss, in the unit shown (lower is better).

| Family | Predicts | Rows / groups | Guess the average | Best linear | Best trees | Network: average of seeds | Network: one seed | Average minus trees (95% interval) | Verdict: average | Verdict: one network at a time |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Polymers (glass transition) | glass-transition temperature Tg, K | 643 / 397 | 73.53 | 20.79 | 14.71 | 13.91 | 14.42 | -0.803 [-2.26, +0.678] | **no clear difference** | clearly better in 0 of 5 runs |

### Polymers (glass transition)

- 288 network settings x 5 seeds, 9 tree and 5 linear baseline models, 3-fold grouped cross-validation (643 rows).
- Cross-fitted: network MAE 13.91 (R2 0.936), trees 14.71 (R2 0.93), linear 20.79, guess-the-average 73.53.
- Without the correction (best setting picked on the same folds it is scored on, **optimistic**): network 13.51, trees 14.06, linear 20.79.
- On the 514 original rows only (the rows of runs before data was added, same folds): network MAE 14.79, trees 15.8, guess-the-average 69.78.
- One seed instead of the average of 5: network MAE 14.05.
- Network versus linear models: -6.88 [-8.75, -5.11], network clearly better.
- Settings chosen on each fold: hidden [32, 16], 200 epochs, lr 0.004, decay 0.001, huber loss; hidden [32, 16], 400 epochs, lr 0.002, decay 0.001, huber loss; hidden [32, 16], 400 epochs, lr 0.004, decay 0.001, huber loss
  - **Fairness checks** (the headline compares the network average with ONE tree model):
    - One network at a time: MAE 14.42 on average; against the trees it is clearly better in 0 of 5 runs.
    - Average of the 3 best tree models: MAE 13.72; the network average against it: +0.195 [-1.16, +1.57], no clear difference.
    - Half network average, half trees (no fitted weight): MAE 13.08; against the trees -1.64 [-2.39, -0.82] (network clearly better); against the network average -0.833 [-1.74, +0.0456] (no clear difference).
    - Median error (the typical row, not pulled by a few bad ones): network average 7.312, one network 8.163, trees 7.86, top-3 trees averaged 7.748.

## Crystal-structure networks against trees (split by exact formula)

A crystal-graph network learns from the atom positions. The trees get element fractions, fractions plus cell volume, or (when that job ran) element-property statistics plus neighbour-geometry statistics; the opponent in each verdict is the tree set with the lowest *validation* error. Test error is on formulas the models never saw. All labels are **DFT calculations**, not measurements.

## Crystal-structure networks on HELD-OUT CHEMICAL SYSTEMS

The harder test. Every crystal whose element combination (Fe-O, Li-Fe-P-O, ...) lands in the test set is absent from training, so the test error says how the models do on element combinations they have never seen. Same models, same trees, same verdict rules as above. Expect larger errors than the formula split; what matters is the comparison. All labels are **DFT calculations**.

Neighbour rule: networks built with the fixed rule (every neighbour tied with the 12th is kept; invariant); structure-feature trees with the same.

| Property | Crystals (train / test) | Guess the average | Linear | Trees: fractions | Trees: + cell | Trees: + structure features | Network: mean of single runs | Network: average of runs | Average minus the strongest trees (95% interval) | Verdict: average | Verdict: single runs | Speed |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Band gap, TBmBJ (eV) | 16884 / 2127 | 1.825 | 1.21 | 0.7456 | 0.7201 | 0.5517 | 0.5233 (3 runs) | 0.4777 | -0.074 [-0.127, -0.0158] vs rich | **network clearly better** | clearly better in 0 of 3 runs | 3588 crystals/s |
| Bulk modulus (log10 GPa) | 25597 / 3264 | 0.3258 | 0.1749 | 0.1447 | 0.1101 | 0.09154 | 0.101 (10 runs) | 0.08481 | -0.00674 [-0.0113, -0.00262] vs rich | **network clearly better** | trees clearly better in all 10 runs | 5614 crystals/s |
| Shear modulus (log10 GPa) | 23890 / 3045 | 0.3639 | 0.2571 | 0.2196 | 0.1862 | 0.154 | 0.179 (10 runs) | 0.1549 | +0.000942 [-0.00376, +0.00566] vs rich | **no clear difference** | trees clearly better in all 10 runs | 5677 crystals/s |
| Formation energy (eV/atom) | 74920 / 9307 | 0.8116 | 0.4571 | 0.2313 | 0.1988 | 0.1295 | 0.04436 (10 runs) | 0.03718 | -0.0923 [-0.0996, -0.0858] vs rich | **network clearly better** | clearly better in all 10 runs | 3586 crystals/s |
| Band gap (eV) | 74920 / 9307 | 0.9454 | 0.7528 | 0.4144 | 0.3532 | 0.307 | 0.2052 (10 runs) | 0.1836 | -0.123 [-0.142, -0.103] vs rich | **network clearly better** | clearly better in all 10 runs | 5888 crystals/s |

### Band gap, TBmBJ (eV) (held-out systems)

```
network single-run test MAE over 3 runs: mean 0.5233, sd 0.0109
2127 test rows, 1216 formulas; difference = MAE(network) - MAE(trees); negative favours the network

pred_composition: trees MAE 0.7456
  network run 1 (20261202T070454Z_struct_mbj_bandgap_sys_s11): MAE 0.5315  diff -0.2141  95% [-0.2777, -0.1520]  network better on 39% of formulas  -> network better
  network run 2 (20261202T071340Z_struct_mbj_bandgap_sys_s12): MAE 0.5110  diff -0.2346  95% [-0.2976, -0.1759]  network better on 39% of formulas  -> network better
  network run 3 (20261202T072158Z_struct_mbj_bandgap_sys_s13): MAE 0.5275  diff -0.2181  95% [-0.2855, -0.1550]  network better on 41% of formulas  -> network better
  network average of 3 runs: MAE 0.4777  diff -0.2679  95% [-0.3289, -0.2097]  network better on 43% of formulas  -> network better
pred_comp_cell: trees MAE 0.7201
  network run 1 (20261202T070454Z_struct_mbj_bandgap_sys_s11): MAE 0.5315  diff -0.1886  95% [-0.2618, -0.1247]  network better on 39% of formulas  -> network better
  network run 2 (20261202T071340Z_struct_mbj_bandgap_sys_s12): MAE 0.5110  diff -0.2091  95% [-0.2756, -0.1508]  network better on 39% of formulas  -> network better
  network run 3 (20261202T072158Z_struct_mbj_bandgap_sys_s13): MAE 0.5275  diff -0.1925  95% [-0.2780, -0.1233]  network better on 42% of formulas  -> network better
  network average of 3 runs: MAE 0.4777  diff -0.2424  95% [-0.3132, -0.1826]  network better on 43% of formulas  -> network better
pred_rich: trees MAE 0.5517
  network run 1 (20261202T070454Z_struct_mbj_bandgap_sys_s11): MAE 0.5315  diff -0.0202  95% [-0.0727, +0.0351]  network better on 53% of formulas  -> not distinguishable
  network run 2 (20261202T071340Z_struct_mbj_bandgap_sys_s12): MAE 0.5110  diff -0.0407  95% [-0.0896, +0.0206]  network better on 57% of formulas  -> not distinguishable
  network run 3 (20261202T072158Z_struct_mbj_bandgap_sys_s13): MAE 0.5275  diff -0.0242  95% [-0.0934, +0.0446]  network better on 58% of formulas  -> not distinguishable
  network average of 3 runs: MAE 0.4777  diff -0.0740  95% [-0.1265, -0.0158]  network better on 64% of formulas  -> network better
```

- Strongest trees by validation error: rich (composition: validation MAE 0.6287, comp+cell: validation MAE 0.5719, rich: validation MAE 0.4783).
  - **Fairness checks** (the headline compares the average of runs with ONE tree model):
    - One network at a time: MAE 0.5233 on average; against the trees it is clearly better in 0 of 3 runs.
    - Half average of runs, half trees (no fitted weight): MAE 0.466; against the trees -0.0857 [-0.113, -0.0555] (network clearly better); against the average of runs -0.0117 [-0.0414, +0.0154] (no clear difference).
    - Median error (the typical row, not pulled by a few bad ones): network average 0.1121, one network 0.128, trees 0.2044.
    - Reading: if the average wins but single networks do not, the gain comes from averaging several networks, not from one network being better than trees.
  - Band gap split: 57% of test crystals have gap exactly 0. On those, network MAE 0.2117 vs trees 0.3134; on the rest, network 0.83 vs trees 0.8673.

### Bulk modulus (log10 GPa) (held-out systems)

```
network single-run test MAE over 10 runs: mean 0.1010, sd 0.0017
3264 test rows, 1588 formulas; difference = MAE(network) - MAE(trees); negative favours the network

pred_composition: trees MAE 0.1447
  network run 1 (20261127T095223Z_struct_bulk_modulus_kv_sys_s11): MAE 0.0988  diff -0.0459  95% [-0.0558, -0.0368]  network better on 64% of formulas  -> network better
  network run 2 (20261127T100112Z_struct_bulk_modulus_kv_sys_s12): MAE 0.1005  diff -0.0442  95% [-0.0546, -0.0348]  network better on 62% of formulas  -> network better
  network run 3 (20261127T101043Z_struct_bulk_modulus_kv_sys_s13): MAE 0.1031  diff -0.0416  95% [-0.0520, -0.0321]  network better on 62% of formulas  -> network better
  network run 4 (20261128T075009Z_struct_bulk_modulus_kv_sys_s14): MAE 0.1018  diff -0.0428  95% [-0.0528, -0.0341]  network better on 62% of formulas  -> network better
  network run 5 (20261128T080157Z_struct_bulk_modulus_kv_sys_s15): MAE 0.1019  diff -0.0427  95% [-0.0523, -0.0345]  network better on 59% of formulas  -> network better
  network run 6 (20261129T063300Z_struct_bulk_modulus_kv_sys_s16): MAE 0.0986  diff -0.0461  95% [-0.0562, -0.0368]  network better on 63% of formulas  -> network better
  network run 7 (20261129T063905Z_struct_bulk_modulus_kv_sys_s17): MAE 0.1033  diff -0.0414  95% [-0.0503, -0.0328]  network better on 62% of formulas  -> network better
  network run 8 (20261201T181709Z_struct_bulk_modulus_kv_sys_s18): MAE 0.1012  diff -0.0435  95% [-0.0531, -0.0348]  network better on 63% of formulas  -> network better
  network run 9 (20261201T182358Z_struct_bulk_modulus_kv_sys_s19): MAE 0.1015  diff -0.0432  95% [-0.0530, -0.0343]  network better on 61% of formulas  -> network better
  network run 10 (20261202T073055Z_struct_bulk_modulus_kv_sys_s20): MAE 0.0995  diff -0.0452  95% [-0.0559, -0.0360]  network better on 63% of formulas  -> network better
  network average of 10 runs: MAE 0.0848  diff -0.0599  95% [-0.0700, -0.0509]  network better on 73% of formulas  -> network better
pred_comp_cell: trees MAE 0.1101
  network run 1 (20261127T095223Z_struct_bulk_modulus_kv_sys_s11): MAE 0.0988  diff -0.0113  95% [-0.0195, -0.0049]  network better on 54% of formulas  -> network better
  network run 2 (20261127T100112Z_struct_bulk_modulus_kv_sys_s12): MAE 0.1005  diff -0.0096  95% [-0.0166, -0.0029]  network better on 54% of formulas  -> network better
  network run 3 (20261127T101043Z_struct_bulk_modulus_kv_sys_s13): MAE 0.1031  diff -0.0070  95% [-0.0151, +0.0006]  network better on 54% of formulas  -> not distinguishable
  network run 4 (20261128T075009Z_struct_bulk_modulus_kv_sys_s14): MAE 0.1018  diff -0.0082  95% [-0.0147, -0.0022]  network better on 52% of formulas  -> network better
  network run 5 (20261128T080157Z_struct_bulk_modulus_kv_sys_s15): MAE 0.1019  diff -0.0081  95% [-0.0144, -0.0023]  network better on 52% of formulas  -> network better
  network run 6 (20261129T063300Z_struct_bulk_modulus_kv_sys_s16): MAE 0.0986  diff -0.0115  95% [-0.0193, -0.0045]  network better on 55% of formulas  -> network better
  network run 7 (20261129T063905Z_struct_bulk_modulus_kv_sys_s17): MAE 0.1033  diff -0.0068  95% [-0.0141, -0.0002]  network better on 54% of formulas  -> network better
  network run 8 (20261201T181709Z_struct_bulk_modulus_kv_sys_s18): MAE 0.1012  diff -0.0089  95% [-0.0158, -0.0029]  network better on 55% of formulas  -> network better
  network run 9 (20261201T182358Z_struct_bulk_modulus_kv_sys_s19): MAE 0.1015  diff -0.0086  95% [-0.0164, -0.0021]  network better on 51% of formulas  -> network better
  network run 10 (20261202T073055Z_struct_bulk_modulus_kv_sys_s20): MAE 0.0995  diff -0.0106  95% [-0.0171, -0.0041]  network better on 53% of formulas  -> network better
  network average of 10 runs: MAE 0.0848  diff -0.0253  95% [-0.0323, -0.0191]  network better on 65% of formulas  -> network better
pred_rich: trees MAE 0.0915
  network run 1 (20261127T095223Z_struct_bulk_modulus_kv_sys_s11): MAE 0.0988  diff +0.0072  95% [+0.0015, +0.0130]  network better on 49% of formulas  -> trees better
  network run 2 (20261127T100112Z_struct_bulk_modulus_kv_sys_s12): MAE 0.1005  diff +0.0089  95% [+0.0034, +0.0143]  network better on 47% of formulas  -> trees better
  network run 3 (20261127T101043Z_struct_bulk_modulus_kv_sys_s13): MAE 0.1031  diff +0.0115  95% [+0.0062, +0.0171]  network better on 48% of formulas  -> trees better
  network run 4 (20261128T075009Z_struct_bulk_modulus_kv_sys_s14): MAE 0.1018  diff +0.0103  95% [+0.0057, +0.0147]  network better on 45% of formulas  -> trees better
  network run 5 (20261128T080157Z_struct_bulk_modulus_kv_sys_s15): MAE 0.1019  diff +0.0104  95% [+0.0057, +0.0146]  network better on 44% of formulas  -> trees better
  network run 6 (20261129T063300Z_struct_bulk_modulus_kv_sys_s16): MAE 0.0986  diff +0.0071  95% [+0.0015, +0.0129]  network better on 47% of formulas  -> trees better
  network run 7 (20261129T063905Z_struct_bulk_modulus_kv_sys_s17): MAE 0.1033  diff +0.0117  95% [+0.0063, +0.0172]  network better on 47% of formulas  -> trees better
  network run 8 (20261201T181709Z_struct_bulk_modulus_kv_sys_s18): MAE 0.1012  diff +0.0097  95% [+0.0046, +0.0144]  network better on 48% of formulas  -> trees better
  network run 9 (20261201T182358Z_struct_bulk_modulus_kv_sys_s19): MAE 0.1015  diff +0.0100  95% [+0.0055, +0.0143]  network better on 45% of formulas  -> trees better
  network run 10 (20261202T073055Z_struct_bulk_modulus_kv_sys_s20): MAE 0.0995  diff +0.0080  95% [+0.0023, +0.0135]  network better on 47% of formulas  -> trees better
  network average of 10 runs: MAE 0.0848  diff -0.0067  95% [-0.0113, -0.0026]  network better on 58% of formulas  -> network better
```

- Strongest trees by validation error: rich (composition: validation MAE 0.1288, comp+cell: validation MAE 0.1028, rich: validation MAE 0.08998).
  - **Fairness checks** (the headline compares the average of runs with ONE tree model):
    - One network at a time: MAE 0.101 on average; against the trees it is trees clearly better in all 10 runs.
    - Half average of runs, half trees (no fitted weight): MAE 0.08189; against the trees -0.00965 [-0.0122, -0.00749] (network clearly better); against the average of runs -0.00291 [-0.00508, -0.000617] (network clearly better).
    - Median error (the typical row, not pulled by a few bad ones): network average 0.04078, one network 0.05341, trees 0.05058.
    - Reading: if the average wins but single networks do not, the gain comes from averaging several networks, not from one network being better than trees.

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

### Formation energy (eV/atom) (held-out systems)

```
network single-run test MAE over 10 runs: mean 0.0444, sd 0.0010
9307 test rows, 3309 formulas; difference = MAE(network) - MAE(trees); negative favours the network

pred_composition: trees MAE 0.2313
  network run 1 (20261127T104348Z_struct_formation_energy_peratom_sys_s21): MAE 0.0435  diff -0.1878  95% [-0.1996, -0.1770]  network better on 91% of formulas  -> network better
  network run 2 (20261127T112309Z_struct_formation_energy_peratom_sys_s22): MAE 0.0446  diff -0.1867  95% [-0.1984, -0.1763]  network better on 91% of formulas  -> network better
  network run 3 (20261128T083633Z_struct_formation_energy_peratom_sys_s23): MAE 0.0459  diff -0.1854  95% [-0.1974, -0.1745]  network better on 90% of formulas  -> network better
  network run 4 (20261128T091709Z_struct_formation_energy_peratom_sys_s24): MAE 0.0461  diff -0.1852  95% [-0.1971, -0.1744]  network better on 90% of formulas  -> network better
  network run 5 (20261129T065642Z_struct_formation_energy_peratom_sys_s25): MAE 0.0442  diff -0.1871  95% [-0.1989, -0.1763]  network better on 91% of formulas  -> network better
  network run 6 (20261129T072205Z_struct_formation_energy_peratom_sys_s26): MAE 0.0435  diff -0.1878  95% [-0.1997, -0.1771]  network better on 91% of formulas  -> network better
  network run 7 (20261201T184203Z_struct_formation_energy_peratom_sys_s27): MAE 0.0446  diff -0.1867  95% [-0.1985, -0.1759]  network better on 90% of formulas  -> network better
  network run 8 (20261201T214308Z_struct_formation_energy_peratom_sys_s28): MAE 0.0438  diff -0.1875  95% [-0.1996, -0.1766]  network better on 91% of formulas  -> network better
  network run 9 (20261202T075602Z_struct_formation_energy_peratom_sys_s29): MAE 0.0441  diff -0.1872  95% [-0.1990, -0.1766]  network better on 90% of formulas  -> network better
  network run 10 (20261202T084246Z_struct_formation_energy_peratom_sys_s30): MAE 0.0432  diff -0.1880  95% [-0.2000, -0.1774]  network better on 91% of formulas  -> network better
  network average of 10 runs: MAE 0.0372  diff -0.1941  95% [-0.2061, -0.1834]  network better on 93% of formulas  -> network better
pred_comp_cell: trees MAE 0.1988
  network run 1 (20261127T104348Z_struct_formation_energy_peratom_sys_s21): MAE 0.0435  diff -0.1553  95% [-0.1659, -0.1458]  network better on 88% of formulas  -> network better
  network run 2 (20261127T112309Z_struct_formation_energy_peratom_sys_s22): MAE 0.0446  diff -0.1542  95% [-0.1644, -0.1447]  network better on 88% of formulas  -> network better
  network run 3 (20261128T083633Z_struct_formation_energy_peratom_sys_s23): MAE 0.0459  diff -0.1529  95% [-0.1635, -0.1433]  network better on 87% of formulas  -> network better
  network run 4 (20261128T091709Z_struct_formation_energy_peratom_sys_s24): MAE 0.0461  diff -0.1527  95% [-0.1631, -0.1434]  network better on 88% of formulas  -> network better
  network run 5 (20261129T065642Z_struct_formation_energy_peratom_sys_s25): MAE 0.0442  diff -0.1546  95% [-0.1649, -0.1453]  network better on 87% of formulas  -> network better
  network run 6 (20261129T072205Z_struct_formation_energy_peratom_sys_s26): MAE 0.0435  diff -0.1553  95% [-0.1660, -0.1460]  network better on 88% of formulas  -> network better
  network run 7 (20261201T184203Z_struct_formation_energy_peratom_sys_s27): MAE 0.0446  diff -0.1542  95% [-0.1646, -0.1448]  network better on 88% of formulas  -> network better
  network run 8 (20261201T214308Z_struct_formation_energy_peratom_sys_s28): MAE 0.0438  diff -0.1550  95% [-0.1655, -0.1455]  network better on 88% of formulas  -> network better
  network run 9 (20261202T075602Z_struct_formation_energy_peratom_sys_s29): MAE 0.0441  diff -0.1547  95% [-0.1654, -0.1452]  network better on 88% of formulas  -> network better
  network run 10 (20261202T084246Z_struct_formation_energy_peratom_sys_s30): MAE 0.0432  diff -0.1555  95% [-0.1662, -0.1461]  network better on 88% of formulas  -> network better
  network average of 10 runs: MAE 0.0372  diff -0.1616  95% [-0.1720, -0.1520]  network better on 91% of formulas  -> network better
pred_rich: trees MAE 0.1295
  network run 1 (20261127T104348Z_struct_formation_energy_peratom_sys_s21): MAE 0.0435  diff -0.0860  95% [-0.0931, -0.0795]  network better on 82% of formulas  -> network better
  network run 2 (20261127T112309Z_struct_formation_energy_peratom_sys_s22): MAE 0.0446  diff -0.0849  95% [-0.0922, -0.0782]  network better on 80% of formulas  -> network better
  network run 3 (20261128T083633Z_struct_formation_energy_peratom_sys_s23): MAE 0.0459  diff -0.0836  95% [-0.0905, -0.0775]  network better on 79% of formulas  -> network better
  network run 4 (20261128T091709Z_struct_formation_energy_peratom_sys_s24): MAE 0.0461  diff -0.0834  95% [-0.0905, -0.0771]  network better on 81% of formulas  -> network better
  network run 5 (20261129T065642Z_struct_formation_energy_peratom_sys_s25): MAE 0.0442  diff -0.0853  95% [-0.0923, -0.0788]  network better on 81% of formulas  -> network better
  network run 6 (20261129T072205Z_struct_formation_energy_peratom_sys_s26): MAE 0.0435  diff -0.0860  95% [-0.0936, -0.0789]  network better on 81% of formulas  -> network better
  network run 7 (20261201T184203Z_struct_formation_energy_peratom_sys_s27): MAE 0.0446  diff -0.0849  95% [-0.0921, -0.0785]  network better on 82% of formulas  -> network better
  network run 8 (20261201T214308Z_struct_formation_energy_peratom_sys_s28): MAE 0.0438  diff -0.0857  95% [-0.0928, -0.0790]  network better on 81% of formulas  -> network better
  network run 9 (20261202T075602Z_struct_formation_energy_peratom_sys_s29): MAE 0.0441  diff -0.0854  95% [-0.0928, -0.0790]  network better on 81% of formulas  -> network better
  network run 10 (20261202T084246Z_struct_formation_energy_peratom_sys_s30): MAE 0.0432  diff -0.0862  95% [-0.0937, -0.0794]  network better on 82% of formulas  -> network better
  network average of 10 runs: MAE 0.0372  diff -0.0923  95% [-0.0996, -0.0858]  network better on 86% of formulas  -> network better
```

- Strongest trees by validation error: rich (composition: validation MAE 0.2029, comp+cell: validation MAE 0.1807, rich: validation MAE 0.1165).
  - **Fairness checks** (the headline compares the average of runs with ONE tree model):
    - One network at a time: MAE 0.04436 on average; against the trees it is clearly better in all 10 runs.
    - Half average of runs, half trees (no fitted weight): MAE 0.07444; against the trees -0.0551 [-0.059, -0.0515] (network clearly better); against the average of runs +0.0373 [+0.0342, +0.0405] (trees clearly better).
    - Median error (the typical row, not pulled by a few bad ones): network average 0.01828, one network 0.02327, trees 0.07002.

### Band gap (eV) (held-out systems)

```
network single-run test MAE over 10 runs: mean 0.2052, sd 0.0036
9307 test rows, 3309 formulas; difference = MAE(network) - MAE(trees); negative favours the network

pred_composition: trees MAE 0.4144
  network run 1 (20261127T115935Z_struct_optb88vdw_bandgap_sys_s11): MAE 0.2094  diff -0.2050  95% [-0.2321, -0.1794]  network better on 39% of formulas  -> network better
  network run 2 (20261127T122419Z_struct_optb88vdw_bandgap_sys_s12): MAE 0.2002  diff -0.2142  95% [-0.2407, -0.1891]  network better on 40% of formulas  -> network better
  network run 3 (20261128T095550Z_struct_optb88vdw_bandgap_sys_s13): MAE 0.2027  diff -0.2117  95% [-0.2387, -0.1863]  network better on 41% of formulas  -> network better
  network run 4 (20261128T102145Z_struct_optb88vdw_bandgap_sys_s14): MAE 0.2037  diff -0.2107  95% [-0.2367, -0.1857]  network better on 41% of formulas  -> network better
  network run 5 (20261129T074738Z_struct_optb88vdw_bandgap_sys_s15): MAE 0.2074  diff -0.2069  95% [-0.2333, -0.1826]  network better on 40% of formulas  -> network better
  network run 6 (20261129T080501Z_struct_optb88vdw_bandgap_sys_s16): MAE 0.2062  diff -0.2082  95% [-0.2325, -0.1848]  network better on 40% of formulas  -> network better
  network run 7 (20261201T221049Z_struct_optb88vdw_bandgap_sys_s17): MAE 0.2017  diff -0.2127  95% [-0.2380, -0.1881]  network better on 41% of formulas  -> network better
  network run 8 (20261201T222944Z_struct_optb88vdw_bandgap_sys_s18): MAE 0.2107  diff -0.2036  95% [-0.2291, -0.1801]  network better on 39% of formulas  -> network better
  network run 9 (20261202T092425Z_struct_optb88vdw_bandgap_sys_s19): MAE 0.2021  diff -0.2123  95% [-0.2391, -0.1878]  network better on 40% of formulas  -> network better
  network run 10 (20261202T095214Z_struct_optb88vdw_bandgap_sys_s20): MAE 0.2075  diff -0.2068  95% [-0.2331, -0.1822]  network better on 40% of formulas  -> network better
  network average of 10 runs: MAE 0.1836  diff -0.2308  95% [-0.2573, -0.2067]  network better on 43% of formulas  -> network better
pred_comp_cell: trees MAE 0.3532
  network run 1 (20261127T115935Z_struct_optb88vdw_bandgap_sys_s11): MAE 0.2094  diff -0.1438  95% [-0.1667, -0.1219]  network better on 38% of formulas  -> network better
  network run 2 (20261127T122419Z_struct_optb88vdw_bandgap_sys_s12): MAE 0.2002  diff -0.1530  95% [-0.1764, -0.1305]  network better on 40% of formulas  -> network better
  network run 3 (20261128T095550Z_struct_optb88vdw_bandgap_sys_s13): MAE 0.2027  diff -0.1505  95% [-0.1744, -0.1286]  network better on 41% of formulas  -> network better
  network run 4 (20261128T102145Z_struct_optb88vdw_bandgap_sys_s14): MAE 0.2037  diff -0.1495  95% [-0.1729, -0.1279]  network better on 41% of formulas  -> network better
  network run 5 (20261129T074738Z_struct_optb88vdw_bandgap_sys_s15): MAE 0.2074  diff -0.1458  95% [-0.1672, -0.1249]  network better on 39% of formulas  -> network better
  network run 6 (20261129T080501Z_struct_optb88vdw_bandgap_sys_s16): MAE 0.2062  diff -0.1470  95% [-0.1685, -0.1265]  network better on 40% of formulas  -> network better
  network run 7 (20261201T221049Z_struct_optb88vdw_bandgap_sys_s17): MAE 0.2017  diff -0.1515  95% [-0.1728, -0.1304]  network better on 41% of formulas  -> network better
  network run 8 (20261201T222944Z_struct_optb88vdw_bandgap_sys_s18): MAE 0.2107  diff -0.1424  95% [-0.1648, -0.1213]  network better on 40% of formulas  -> network better
  network run 9 (20261202T092425Z_struct_optb88vdw_bandgap_sys_s19): MAE 0.2021  diff -0.1511  95% [-0.1750, -0.1298]  network better on 40% of formulas  -> network better
  network run 10 (20261202T095214Z_struct_optb88vdw_bandgap_sys_s20): MAE 0.2075  diff -0.1457  95% [-0.1683, -0.1243]  network better on 40% of formulas  -> network better
  network average of 10 runs: MAE 0.1836  diff -0.1696  95% [-0.1923, -0.1484]  network better on 44% of formulas  -> network better
pred_rich: trees MAE 0.3070
  network run 1 (20261127T115935Z_struct_optb88vdw_bandgap_sys_s11): MAE 0.2094  diff -0.0976  95% [-0.1167, -0.0763]  network better on 72% of formulas  -> network better
  network run 2 (20261127T122419Z_struct_optb88vdw_bandgap_sys_s12): MAE 0.2002  diff -0.1068  95% [-0.1243, -0.0867]  network better on 76% of formulas  -> network better
  network run 3 (20261128T095550Z_struct_optb88vdw_bandgap_sys_s13): MAE 0.2027  diff -0.1043  95% [-0.1236, -0.0821]  network better on 79% of formulas  -> network better
  network run 4 (20261128T102145Z_struct_optb88vdw_bandgap_sys_s14): MAE 0.2037  diff -0.1033  95% [-0.1274, -0.0770]  network better on 78% of formulas  -> network better
  network run 5 (20261129T074738Z_struct_optb88vdw_bandgap_sys_s15): MAE 0.2074  diff -0.0996  95% [-0.1180, -0.0808]  network better on 73% of formulas  -> network better
  network run 6 (20261129T080501Z_struct_optb88vdw_bandgap_sys_s16): MAE 0.2062  diff -0.1008  95% [-0.1213, -0.0784]  network better on 72% of formulas  -> network better
  network run 7 (20261201T221049Z_struct_optb88vdw_bandgap_sys_s17): MAE 0.2017  diff -0.1053  95% [-0.1250, -0.0851]  network better on 78% of formulas  -> network better
  network run 8 (20261201T222944Z_struct_optb88vdw_bandgap_sys_s18): MAE 0.2107  diff -0.0963  95% [-0.1126, -0.0793]  network better on 74% of formulas  -> network better
  network run 9 (20261202T092425Z_struct_optb88vdw_bandgap_sys_s19): MAE 0.2021  diff -0.1049  95% [-0.1240, -0.0859]  network better on 76% of formulas  -> network better
  network run 10 (20261202T095214Z_struct_optb88vdw_bandgap_sys_s20): MAE 0.2075  diff -0.0995  95% [-0.1183, -0.0778]  network better on 74% of formulas  -> network better
  network average of 10 runs: MAE 0.1836  diff -0.1234  95% [-0.1421, -0.1028]  network better on 83% of formulas  -> network better
```

- Strongest trees by validation error: rich (composition: validation MAE 0.3344, comp+cell: validation MAE 0.2935, rich: validation MAE 0.2541).
  - **Fairness checks** (the headline compares the average of runs with ONE tree model):
    - One network at a time: MAE 0.2052 on average; against the trees it is clearly better in all 10 runs.
    - Half average of runs, half trees (no fitted weight): MAE 0.2266; against the trees -0.0804 [-0.0913, -0.0688] (network clearly better); against the average of runs +0.043 [+0.0331, +0.0518] (trees clearly better).
    - Median error (the typical row, not pulled by a few bad ones): network average 0.01532, one network 0.02131, trees 0.06898.
  - Band gap split: 70% of test crystals have gap exactly 0. On those, network MAE 0.06482 vs trees 0.1495; on the rest, network 0.4648 vs trees 0.6801.

## Prediction intervals (conformal)

For every prediction, an interval "value +/- w" built so that, on rows like the test rows, it contains the true value 90% of the time. w is calibrated on rows the model never trained on (validation crystals; for table families, the other cross-validation folds) and then **checked** on rows the calibration never saw. "Coverage" is how often the interval really contained the truth: 0.90 for a 90% interval means it can be trusted; well below means it is too narrow. For log10 targets a half-width w means "within a factor 10^w". Scaled intervals use the spread between network seeds, so confident rows get narrow intervals.

| Task | Split | Model | 90% half-width | 90% coverage | 80% coverage | 95% coverage | Scaled 90%: median half-width / coverage |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Polymers (glass transition) | - | trees | 37.68 | 0.904 | 0.801 | 0.946 | - |
| Polymers (glass transition) | - | network average | 37.95 | 0.904 | 0.804 | 0.953 | - |
| Polymers (glass transition) | - | blend | 34.31 | 0.900 | 0.798 | 0.955 | - |
| Band gap, TBmBJ (eV) | system, fixed rule | network average (3 network runs) | 1.043 | 0.870 | 0.764 | 0.932 | 0.4754 / 0.901 |
| Band gap, TBmBJ (eV) | system, fixed rule | trees | 1.319 | 0.885 | 0.779 | 0.935 | - |
| Band gap, TBmBJ (eV) | system, fixed rule | blend (3 network runs) | 1.073 | 0.887 | 0.767 | 0.940 | - |
| Bulk modulus (log10 GPa) | system, fixed rule | network average (10 network runs) | 0.1515 | 0.875 | 0.768 | 0.949 | 0.1192 / 0.877 |
| Bulk modulus (log10 GPa) | system, fixed rule | trees | 0.1621 | 0.887 | 0.796 | 0.943 | - |
| Bulk modulus (log10 GPa) | system, fixed rule | blend (10 network runs) | 0.1383 | 0.884 | 0.778 | 0.946 | - |
| Shear modulus (log10 GPa) | system, fixed rule | network average (10 network runs) | 0.3172 | 0.892 | 0.794 | 0.949 | 0.2554 / 0.885 |
| Shear modulus (log10 GPa) | system, fixed rule | trees | 0.2982 | 0.889 | 0.785 | 0.948 | - |
| Shear modulus (log10 GPa) | system, fixed rule | blend (10 network runs) | 0.2876 | 0.887 | 0.793 | 0.952 | - |
| Formation energy (eV/atom) | system, fixed rule | network average (10 network runs) | 0.07266 | 0.885 | 0.782 | 0.936 | 0.05473 / 0.904 |
| Formation energy (eV/atom) | system, fixed rule | trees | 0.281 | 0.882 | 0.778 | 0.933 | - |
| Formation energy (eV/atom) | system, fixed rule | blend (10 network runs) | 0.1546 | 0.876 | 0.777 | 0.931 | - |
| Band gap (eV) | system, fixed rule | network average (10 network runs) | 0.4247 | 0.874 | 0.767 | 0.931 | 0.03847 / 0.891 |
| Band gap (eV) | system, fixed rule | trees | 0.7572 | 0.868 | 0.760 | 0.933 | - |
| Band gap (eV) | system, fixed rule | blend (10 network runs) | 0.5398 | 0.866 | 0.767 | 0.929 | - |


- These are **marginal** guarantees (true on average over rows like the test rows), not a promise for each single material. A material unlike anything in the data (a new element, a far-off composition) can be outside its interval more often; the held-out-elements rows show how much.

## Choosing the recommended crystal model (validation crystals)

Mean error of each model on the VALIDATION crystals of the held-out-systems split, and each model against the strongest trees with a 95% bootstrap over whole chemical systems. A recommendation in `gpu/recipes.json` is changed on these numbers, by a reviewed commit (DEC-028); the test numbers above are re-scored every night and are not used to choose. Both sides are slightly optimistic here: the trees' feature set and each network's best epoch were picked on these crystals.

| Property | Validation crystals (systems) | Trees | Network average | Blend | Network average minus trees (95%) | Blend minus trees (95%) |
| --- | --- | --- | --- | --- | --- | --- |
| Band gap, TBmBJ (eV) | 2040 (1231) | 0.4783 | 0.3793 | 0.3841 | -0.099 [-0.14, -0.0573]: network average clearly better | -0.0942 [-0.118, -0.0705]: blend clearly better |
| Bulk modulus (log10 GPa) | 3036 (1544) | 0.08998 | 0.08197 | 0.07941 | -0.00802 [-0.012, -0.00383]: network average clearly better | -0.0106 [-0.0127, -0.0083]: blend clearly better |
| Shear modulus (log10 GPa) | 2831 (1482) | 0.1486 | 0.1494 | 0.142 | +0.00086 [-0.00344, +0.00511]: no clear difference | -0.00657 [-0.00875, -0.00439]: blend clearly better |
| Formation energy (eV/atom) | 9675 (3296) | 0.1165 | 0.03223 | 0.06557 | -0.0843 [-0.0897, -0.0787]: network average clearly better | -0.0509 [-0.054, -0.0479]: blend clearly better |
| Band gap (eV) | 9675 (3296) | 0.2541 | 0.1414 | 0.1828 | -0.113 [-0.125, -0.102]: network average clearly better | -0.0713 [-0.0783, -0.0653]: blend clearly better |

## What each job did

| Job | Status | Minutes | Attempts |
| --- | --- | --- | --- |
| tab_polymers | done | 8.4 | 1 |
| base_polymers | done | 0.3 | 1 |
| struct_mbj_bandgap_sys_s11 | done | 8.8 | 1 |
| struct_mbj_bandgap_sys_s12 | done | 8.3 | 1 |
| struct_mbj_bandgap_sys_s13 | done | 9.0 | 1 |
| trees_mbj_bandgap_sys | done | 3.4 | 1 |
| struct_bulk_modulus_kv_sys_s20 | done | 13.0 | 1 |
| struct_shear_modulus_gv_sys_s20 | done | 12.1 | 1 |
| struct_formation_energy_peratom_sys_s29 | done | 46.7 | 1 |
| struct_formation_energy_peratom_sys_s30 | done | 41.7 | 1 |
| struct_optb88vdw_bandgap_sys_s19 | done | 27.8 | 1 |
| struct_optb88vdw_bandgap_sys_s20 | done | 28.2 | 1 |

## What this does and does not show

- Every number is from historical data or DFT calculations. None of it is a new measurement, so none of it is evidence of a discovery; a sealed set of new measurements is still the missing evidence.
- Tabular families: the old fixed test splits were already looked at by earlier work, so this report uses cross-validation with cross-fitted selection instead. Concrete is exploratory.
- Crystal properties on the formula split: crystals of the same structure type with different elements can sit on both sides, so expect the real error on genuinely new chemistries to be larger. The held-out-systems section (when present) is the harder test; even it keeps every element and most sub-systems in training, so it is not a "new element" test.
- Each comparison is one of many; with a 95% interval, a few "clear" results are expected by chance. Treat single clear wins as leads to confirm, not as findings.
- Rows of a family that share a source (paper, alloy system, mix) were always kept together in a fold.

## Suggested next steps

1. Held-out chemical systems (networks by rule: fixed rule): network average clearly better on Band gap, TBmBJ (eV), Bulk modulus (log10 GPa), Formation energy (eV/atom), Band gap (eV); trees clearly better on none. This is the comparison to quote.
2. On the table-based families the network did not clearly beat tuned trees, even with the whole sweep and the correction for picking the best setting. That points to the amount and kind of data, not the compute, as the limit [likely, not proven]; more rows or better descriptors are the likelier lever than a bigger sweep.
