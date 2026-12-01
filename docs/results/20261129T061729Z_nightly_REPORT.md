# Pipeline report: 20261129T061729Z_nightly

Generated 2026-11-29 03:31:34. Folder: `gpu\runs\pipeline\20261129T061729Z_nightly`

## Nightly: the current model for every task

Retrained tonight: tab:electrolytes, crystal:bulk_modulus_kv, crystal:shear_modulus_gv, crystal:formation_energy_peratom, crystal:optb88vdw_bandgap, crystal:mbj_bandgap. Unchanged: tab:alloys, tab:polymers, tab:insulators, tab:concrete, tab:chemistry, tab:cleaning_pcmc, tab:cleaning_tension, tab:corrosion. crystal:bulk_modulus_kv grew from 5 to 7 network seeds (same data, recipe and code; DEC-023). crystal:shear_modulus_gv grew from 5 to 7 network seeds (same data, recipe and code; DEC-023). crystal:formation_energy_peratom grew from 4 to 6 network seeds (same data, recipe and code; DEC-023). crystal:optb88vdw_bandgap grew from 4 to 6 network seeds (same data, recipe and code; DEC-023). crystal:mbj_bandgap grew from 3 to 5 network seeds (same data, recipe and code; DEC-023).

| Task | Recommended model | Test MAE | Strongest trees MAE | 90% interval half-width / coverage | Trained |
| --- | --- | --- | --- | --- | --- |
| crystal:bulk_modulus_kv | blend | 0.0819 | 0.09154 | 0.1365 / 0.8787 | 2026-11-29 03:31:25 (20261129T061729Z_nightly) |
| crystal:formation_energy_peratom | network | 0.03797 | 0.1295 | 0.07375 / 0.8827 | 2026-11-29 03:31:25 (20261129T061729Z_nightly) |
| crystal:mbj_bandgap | blend | 0.4954 | 0.5628 | 1.056 / 0.8771 | 2026-11-29 03:31:25 (20261129T061729Z_nightly) |
| crystal:optb88vdw_bandgap | network | 0.1848 | 0.307 | 0.4323 / 0.8727 | 2026-11-29 03:31:25 (20261129T061729Z_nightly) |
| crystal:shear_modulus_gv | trees | 0.154 | 0.154 | 0.2982 / 0.8893 | 2026-11-29 03:31:25 (20261129T061729Z_nightly) |
| tab:alloys | trees | 70.9 | 70.9 | 161.6 / 0.885 | 2026-11-27 07:49:16 (20261127T063145Z_nightly) |
| tab:chemistry | blend | 0.7298 | 0.7736 | 1.667 / 0.9005 | 2026-11-27 07:49:16 (20261127T063145Z_nightly) |
| tab:cleaning_pcmc | trees | 0.5266 | 0.5266 | 1.242 / 0.8989 | 2026-11-27 07:49:16 (20261127T063145Z_nightly) |
| tab:cleaning_tension | trees | 4.844 | 4.844 | 10.23 / 0.9002 | 2026-11-27 07:49:16 (20261127T063145Z_nightly) |
| tab:concrete | trees | 12.06 | 12.06 | 20.42 / 0.8625 | 2026-11-27 07:49:16 (20261127T063145Z_nightly) |
| tab:corrosion | trees | 0.7723 | 0.7723 | 1.611 / 0.8981 | 2026-11-27 07:49:16 (20261127T063145Z_nightly) |
| tab:electrolytes | trees | 1.413 | 1.413 | 3.316 / 0.8968 | 2026-11-29 03:31:25 (20261129T061729Z_nightly) |
| tab:insulators | blend | 0.1164 | 0.1223 | 0.2462 / 0.9051 | 2026-11-27 07:49:16 (20261127T063145Z_nightly) |
| tab:polymers | blend | 14.05 | 16.07 | 37.6 / 0.9008 | 2026-11-27 07:49:16 (20261127T063145Z_nightly) |

Intervals are for the recommended model (for crystal runs made before trees saved validation predictions, for the network average). Recipes: `gpu/recipes.json`.

## At a glance

- Jobs: **12 finished**, 0 failed or timed out, 0 not run (stopped or out of time) of 12. GPU job time: 2.23 h.
- Table-based families (1 with results). Average of the network seeds against one tuned tree model: network clearly better on 0, trees clearly better on 1, no clear difference on 0. **One network at a time**: clearly better in every seed on 0, trees clearly better in every seed on 1, mixed or unclear on 0.
- Crystal-structure properties (0 with results), against the stronger trees. Average of runs: network clearly better on 0, trees clearly better on 0, no clear difference on 0. **Single runs**: clearly better in every run on 0, mixed or unclear on 0, trees clearly better in every run on 0.
- **90% prediction intervals**: coverage between 0.87 and 0.93 for 15 of 18 task/model rows (lowest 0.86); see "Prediction intervals".
- **Held-out chemical systems** (5 properties; networks by rule: fixed rule), against the strongest trees. Average of runs: network clearly better on 3, trees clearly better on 1, no clear difference on 1. Single runs: clearly better in every run on 2, mixed or unclear on 1, trees clearly better in every run on 2.
- GPU: peak temperature 64 C, peak power 73 W, peak memory 824 MiB, average utilisation 30.2% (789 samples).
- Sealed data: the sealed concrete folder (lab/vault/) is unchanged: same files, sizes and modification times; this pipeline never reads it.

**Averages versus single networks.** The headline "average" verdict compares several networks averaged together with ONE tree model, which favours the network just by averaging. The "one network at a time" verdict removes that. If the two disagree, the win is an ensemble effect; the fairness checks under each family also show a no-fit blend of networks and trees.

**How to read the verdicts.** "Network clearly better" means the whole 95% bootstrap interval of (network error minus trees error) is below zero; "trees clearly better" means it is entirely above zero; anything else is "no clear difference". The bootstrap resamples whole groups (mixes, alloy systems, papers, formulas), never single rows.

## Table-based families: network sweep against tuned trees

Each network number is the best of a large sweep, **chosen without looking at the rows it is scored on** (cross-fitted); the trees and the linear models get exactly the same treatment. MAE = typical size of the miss, in the unit shown (lower is better).

| Family | Predicts | Rows / groups | Guess the average | Best linear | Best trees | Network: average of seeds | Network: one seed | Average minus trees (95% interval) | Verdict: average | Verdict: one network at a time |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Solid electrolytes (conductivity) | log10 room-temperature ionic conductivity, log10(S/cm); OBELiX training partition plus 152 rows from McHaffie et al. 2025 (CC0) | 630 / 201 | 2.326 | 2.366 | 1.413 | 1.664 | 1.708 | +0.251 [+0.116, +0.426] | **trees clearly better** | trees clearly better in all 5 runs |

### Solid electrolytes (conductivity)

- 288 network settings x 5 seeds, 9 tree and 5 linear baseline models, 5-fold grouped cross-validation (630 rows).
- Cross-fitted: network MAE 1.664 (R2 0.279), trees 1.413 (R2 0.505), linear 2.366, guess-the-average 2.326.
- Without the correction (best setting picked on the same folds it is scored on, **optimistic**): network 1.628, trees 1.392, linear 2.366.
- On the 478 OBELiX rows only (the rows of runs before data was added, same folds): network MAE 1.705, trees 1.447, guess-the-average 2.477.
- One seed instead of the average of 5: network MAE 1.736.
- Network versus linear models: -0.702 [-0.994, -0.337], network clearly better.
- Settings chosen on each fold: hidden [128, 64], 300 epochs, lr 0.004, decay 0.0001, huber loss; hidden [256, 128], 600 epochs, lr 0.002, decay 0.0001, huber loss; hidden [256, 128], 600 epochs, lr 0.004, decay 0.0001, huber loss
  - **Fairness checks** (the headline compares the network average with ONE tree model):
    - One network at a time: MAE 1.708 on average; against the trees it is trees clearly better in all 5 runs.
    - Average of the 3 best tree models: MAE 1.416; the network average against it: +0.248 [+0.1, +0.451], trees clearly better.
    - Half network average, half trees (no fitted weight): MAE 1.489; against the trees +0.0754 [+0.00404, +0.168] (trees clearly better); against the network average -0.175 [-0.261, -0.106] (network clearly better).
    - Median error (the typical row, not pulled by a few bad ones): network average 0.871, one network 0.991, trees 0.7903, top-3 trees averaged 0.8937.

## Crystal-structure networks against trees (split by exact formula)

A crystal-graph network learns from the atom positions. The trees get element fractions, fractions plus cell volume, or (when that job ran) element-property statistics plus neighbour-geometry statistics; the opponent in each verdict is the tree set with the lowest *validation* error. Test error is on formulas the models never saw. All labels are **DFT calculations**, not measurements.

## Crystal-structure networks on HELD-OUT CHEMICAL SYSTEMS

The harder test. Every crystal whose element combination (Fe-O, Li-Fe-P-O, ...) lands in the test set is absent from training, so the test error says how the models do on element combinations they have never seen. Same models, same trees, same verdict rules as above. Expect larger errors than the formula split; what matters is the comparison. All labels are **DFT calculations**.

Neighbour rule: networks built with the fixed rule (every neighbour tied with the 12th is kept; invariant); structure-feature trees with the same.

| Property | Crystals (train / test) | Guess the average | Linear | Trees: fractions | Trees: + cell | Trees: + structure features | Network: mean of single runs | Network: average of runs | Average minus the strongest trees (95% interval) | Verdict: average | Verdict: single runs | Speed |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Bulk modulus (log10 GPa) | 25597 / 3264 | 0.3258 | 0.1749 | 0.1447 | 0.1101 | 0.09154 | 0.1011 (7 runs) | 0.08552 | -0.00602 [-0.0108, -0.00183] vs rich | **network clearly better** | trees clearly better in all 7 runs | 5446 crystals/s |
| Shear modulus (log10 GPa) | 23890 / 3045 | 0.3639 | 0.2571 | 0.2196 | 0.1862 | 0.154 | 0.1793 (7 runs) | 0.1588 | +0.00476 [+0.00016, +0.00951] vs rich | **trees clearly better** | trees clearly better in all 7 runs | 5450 crystals/s |
| Formation energy (eV/atom) | 74920 / 9307 | 0.8116 | 0.4571 | 0.2313 | 0.1988 | 0.1295 | 0.04465 (6 runs) | 0.03797 | -0.0915 [-0.0987, -0.085] vs rich | **network clearly better** | clearly better in all 6 runs | 3964 crystals/s |
| Band gap (eV) | 74920 / 9307 | 0.9454 | 0.7528 | 0.4144 | 0.3532 | 0.307 | 0.2049 (6 runs) | 0.1848 | -0.122 [-0.142, -0.101] vs rich | **network clearly better** | clearly better in all 6 runs | 5919 crystals/s |
| Band gap, TBmBJ (eV) | 17297 / 2140 | 1.827 | 1.213 | 0.7483 | 0.7214 | 0.5628 | 0.5863 (5 runs) | 0.5182 | -0.0446 [-0.138, +0.0969] vs rich | **no clear difference** | clearly better in 0 of 5 runs | 5418 crystals/s |

### Bulk modulus (log10 GPa) (held-out systems)

```
network single-run test MAE over 7 runs: mean 0.1011, sd 0.0019
3264 test rows, 1588 formulas; difference = MAE(network) - MAE(trees); negative favours the network

pred_composition: trees MAE 0.1447
  network run 1 (20261127T095223Z_struct_bulk_modulus_kv_sys_s11): MAE 0.0988  diff -0.0459  95% [-0.0558, -0.0368]  network better on 64% of formulas  -> network better
  network run 2 (20261127T100112Z_struct_bulk_modulus_kv_sys_s12): MAE 0.1005  diff -0.0442  95% [-0.0546, -0.0348]  network better on 62% of formulas  -> network better
  network run 3 (20261127T101043Z_struct_bulk_modulus_kv_sys_s13): MAE 0.1031  diff -0.0416  95% [-0.0520, -0.0321]  network better on 62% of formulas  -> network better
  network run 4 (20261128T075009Z_struct_bulk_modulus_kv_sys_s14): MAE 0.1018  diff -0.0428  95% [-0.0528, -0.0341]  network better on 62% of formulas  -> network better
  network run 5 (20261128T080157Z_struct_bulk_modulus_kv_sys_s15): MAE 0.1019  diff -0.0427  95% [-0.0523, -0.0345]  network better on 59% of formulas  -> network better
  network run 6 (20261129T063300Z_struct_bulk_modulus_kv_sys_s16): MAE 0.0986  diff -0.0461  95% [-0.0562, -0.0368]  network better on 63% of formulas  -> network better
  network run 7 (20261129T063905Z_struct_bulk_modulus_kv_sys_s17): MAE 0.1033  diff -0.0414  95% [-0.0503, -0.0328]  network better on 62% of formulas  -> network better
  network average of 7 runs: MAE 0.0855  diff -0.0591  95% [-0.0690, -0.0505]  network better on 72% of formulas  -> network better
pred_comp_cell: trees MAE 0.1101
  network run 1 (20261127T095223Z_struct_bulk_modulus_kv_sys_s11): MAE 0.0988  diff -0.0113  95% [-0.0195, -0.0049]  network better on 54% of formulas  -> network better
  network run 2 (20261127T100112Z_struct_bulk_modulus_kv_sys_s12): MAE 0.1005  diff -0.0096  95% [-0.0166, -0.0029]  network better on 54% of formulas  -> network better
  network run 3 (20261127T101043Z_struct_bulk_modulus_kv_sys_s13): MAE 0.1031  diff -0.0070  95% [-0.0151, +0.0006]  network better on 54% of formulas  -> not distinguishable
  network run 4 (20261128T075009Z_struct_bulk_modulus_kv_sys_s14): MAE 0.1018  diff -0.0082  95% [-0.0147, -0.0022]  network better on 52% of formulas  -> network better
  network run 5 (20261128T080157Z_struct_bulk_modulus_kv_sys_s15): MAE 0.1019  diff -0.0081  95% [-0.0144, -0.0023]  network better on 52% of formulas  -> network better
  network run 6 (20261129T063300Z_struct_bulk_modulus_kv_sys_s16): MAE 0.0986  diff -0.0115  95% [-0.0193, -0.0045]  network better on 55% of formulas  -> network better
  network run 7 (20261129T063905Z_struct_bulk_modulus_kv_sys_s17): MAE 0.1033  diff -0.0068  95% [-0.0141, -0.0002]  network better on 54% of formulas  -> network better
  network average of 7 runs: MAE 0.0855  diff -0.0245  95% [-0.0314, -0.0185]  network better on 64% of formulas  -> network better
pred_rich: trees MAE 0.0915
  network run 1 (20261127T095223Z_struct_bulk_modulus_kv_sys_s11): MAE 0.0988  diff +0.0072  95% [+0.0015, +0.0130]  network better on 49% of formulas  -> trees better
  network run 2 (20261127T100112Z_struct_bulk_modulus_kv_sys_s12): MAE 0.1005  diff +0.0089  95% [+0.0034, +0.0143]  network better on 47% of formulas  -> trees better
  network run 3 (20261127T101043Z_struct_bulk_modulus_kv_sys_s13): MAE 0.1031  diff +0.0115  95% [+0.0062, +0.0171]  network better on 48% of formulas  -> trees better
  network run 4 (20261128T075009Z_struct_bulk_modulus_kv_sys_s14): MAE 0.1018  diff +0.0103  95% [+0.0057, +0.0147]  network better on 45% of formulas  -> trees better
  network run 5 (20261128T080157Z_struct_bulk_modulus_kv_sys_s15): MAE 0.1019  diff +0.0104  95% [+0.0057, +0.0146]  network better on 44% of formulas  -> trees better
  network run 6 (20261129T063300Z_struct_bulk_modulus_kv_sys_s16): MAE 0.0986  diff +0.0071  95% [+0.0015, +0.0129]  network better on 47% of formulas  -> trees better
  network run 7 (20261129T063905Z_struct_bulk_modulus_kv_sys_s17): MAE 0.1033  diff +0.0117  95% [+0.0063, +0.0172]  network better on 47% of formulas  -> trees better
  network average of 7 runs: MAE 0.0855  diff -0.0060  95% [-0.0108, -0.0018]  network better on 58% of formulas  -> network better
```

- Strongest trees by validation error: rich (composition: validation MAE 0.1288, comp+cell: validation MAE 0.1028, rich: validation MAE 0.08998).
  - **Fairness checks** (the headline compares the average of runs with ONE tree model):
    - One network at a time: MAE 0.1011 on average; against the trees it is trees clearly better in all 7 runs.
    - Half average of runs, half trees (no fitted weight): MAE 0.0819; against the trees -0.00965 [-0.0123, -0.00742] (network clearly better); against the average of runs -0.00363 [-0.00577, -0.00124] (network clearly better).
    - Median error (the typical row, not pulled by a few bad ones): network average 0.04027, one network 0.05341, trees 0.05058.
    - Reading: if the average wins but single networks do not, the gain comes from averaging several networks, not from one network being better than trees.

### Shear modulus (log10 GPa) (held-out systems)

```
network single-run test MAE over 7 runs: mean 0.1793, sd 0.0021
3045 test rows, 1515 formulas; difference = MAE(network) - MAE(trees); negative favours the network

pred_composition: trees MAE 0.2196
  network run 1 (20261127T101918Z_struct_shear_modulus_gv_sys_s11): MAE 0.1789  diff -0.0407  95% [-0.0521, -0.0305]  network better on 56% of formulas  -> network better
  network run 2 (20261127T102730Z_struct_shear_modulus_gv_sys_s12): MAE 0.1811  diff -0.0385  95% [-0.0488, -0.0283]  network better on 58% of formulas  -> network better
  network run 3 (20261127T103539Z_struct_shear_modulus_gv_sys_s13): MAE 0.1823  diff -0.0373  95% [-0.0488, -0.0264]  network better on 54% of formulas  -> network better
  network run 4 (20261128T081352Z_struct_shear_modulus_gv_sys_s14): MAE 0.1796  diff -0.0400  95% [-0.0507, -0.0299]  network better on 58% of formulas  -> network better
  network run 5 (20261128T082519Z_struct_shear_modulus_gv_sys_s15): MAE 0.1766  diff -0.0430  95% [-0.0532, -0.0334]  network better on 58% of formulas  -> network better
  network run 6 (20261129T064510Z_struct_shear_modulus_gv_sys_s16): MAE 0.1799  diff -0.0397  95% [-0.0513, -0.0288]  network better on 56% of formulas  -> network better
  network run 7 (20261129T065055Z_struct_shear_modulus_gv_sys_s17): MAE 0.1768  diff -0.0429  95% [-0.0533, -0.0329]  network better on 58% of formulas  -> network better
  network average of 7 runs: MAE 0.1588  diff -0.0609  95% [-0.0716, -0.0508]  network better on 64% of formulas  -> network better
pred_comp_cell: trees MAE 0.1862
  network run 1 (20261127T101918Z_struct_shear_modulus_gv_sys_s11): MAE 0.1789  diff -0.0072  95% [-0.0143, -0.0007]  network better on 50% of formulas  -> network better
  network run 2 (20261127T102730Z_struct_shear_modulus_gv_sys_s12): MAE 0.1811  diff -0.0050  95% [-0.0120, +0.0023]  network better on 49% of formulas  -> not distinguishable
  network run 3 (20261127T103539Z_struct_shear_modulus_gv_sys_s13): MAE 0.1823  diff -0.0039  95% [-0.0111, +0.0035]  network better on 48% of formulas  -> not distinguishable
  network run 4 (20261128T081352Z_struct_shear_modulus_gv_sys_s14): MAE 0.1796  diff -0.0066  95% [-0.0136, -0.0000]  network better on 51% of formulas  -> network better
  network run 5 (20261128T082519Z_struct_shear_modulus_gv_sys_s15): MAE 0.1766  diff -0.0096  95% [-0.0166, -0.0026]  network better on 51% of formulas  -> network better
  network run 6 (20261129T064510Z_struct_shear_modulus_gv_sys_s16): MAE 0.1799  diff -0.0063  95% [-0.0134, +0.0011]  network better on 49% of formulas  -> not distinguishable
  network run 7 (20261129T065055Z_struct_shear_modulus_gv_sys_s17): MAE 0.1768  diff -0.0094  95% [-0.0165, -0.0020]  network better on 53% of formulas  -> network better
  network average of 7 runs: MAE 0.1588  diff -0.0274  95% [-0.0337, -0.0210]  network better on 59% of formulas  -> network better
pred_rich: trees MAE 0.1540
  network run 1 (20261127T101918Z_struct_shear_modulus_gv_sys_s11): MAE 0.1789  diff +0.0249  95% [+0.0190, +0.0311]  network better on 40% of formulas  -> trees better
  network run 2 (20261127T102730Z_struct_shear_modulus_gv_sys_s12): MAE 0.1811  diff +0.0272  95% [+0.0215, +0.0330]  network better on 39% of formulas  -> trees better
  network run 3 (20261127T103539Z_struct_shear_modulus_gv_sys_s13): MAE 0.1823  diff +0.0283  95% [+0.0226, +0.0346]  network better on 38% of formulas  -> trees better
  network run 4 (20261128T081352Z_struct_shear_modulus_gv_sys_s14): MAE 0.1796  diff +0.0256  95% [+0.0197, +0.0317]  network better on 42% of formulas  -> trees better
  network run 5 (20261128T082519Z_struct_shear_modulus_gv_sys_s15): MAE 0.1766  diff +0.0226  95% [+0.0168, +0.0286]  network better on 41% of formulas  -> trees better
  network run 6 (20261129T064510Z_struct_shear_modulus_gv_sys_s16): MAE 0.1799  diff +0.0259  95% [+0.0201, +0.0316]  network better on 39% of formulas  -> trees better
  network run 7 (20261129T065055Z_struct_shear_modulus_gv_sys_s17): MAE 0.1768  diff +0.0228  95% [+0.0160, +0.0299]  network better on 40% of formulas  -> trees better
  network average of 7 runs: MAE 0.1588  diff +0.0048  95% [+0.0002, +0.0095]  network better on 47% of formulas  -> trees better
```

- Strongest trees by validation error: rich (composition: validation MAE 0.1984, comp+cell: validation MAE 0.1736, rich: validation MAE 0.1486).
  - **Fairness checks** (the headline compares the average of runs with ONE tree model):
    - One network at a time: MAE 0.1793 on average; against the trees it is trees clearly better in all 7 runs.
    - Half average of runs, half trees (no fitted weight): MAE 0.1494; against the trees -0.00456 [-0.00702, -0.00192] (network clearly better); against the average of runs -0.00932 [-0.0118, -0.00695] (network clearly better).
    - Median error (the typical row, not pulled by a few bad ones): network average 0.09141, one network 0.1072, trees 0.09132.

### Formation energy (eV/atom) (held-out systems)

```
network single-run test MAE over 6 runs: mean 0.0446, sd 0.0011
9307 test rows, 3309 formulas; difference = MAE(network) - MAE(trees); negative favours the network

pred_composition: trees MAE 0.2313
  network run 1 (20261127T104348Z_struct_formation_energy_peratom_sys_s21): MAE 0.0435  diff -0.1878  95% [-0.1996, -0.1770]  network better on 91% of formulas  -> network better
  network run 2 (20261127T112309Z_struct_formation_energy_peratom_sys_s22): MAE 0.0446  diff -0.1867  95% [-0.1984, -0.1763]  network better on 91% of formulas  -> network better
  network run 3 (20261128T083633Z_struct_formation_energy_peratom_sys_s23): MAE 0.0459  diff -0.1854  95% [-0.1974, -0.1745]  network better on 90% of formulas  -> network better
  network run 4 (20261128T091709Z_struct_formation_energy_peratom_sys_s24): MAE 0.0461  diff -0.1852  95% [-0.1971, -0.1744]  network better on 90% of formulas  -> network better
  network run 5 (20261129T065642Z_struct_formation_energy_peratom_sys_s25): MAE 0.0442  diff -0.1871  95% [-0.1989, -0.1763]  network better on 91% of formulas  -> network better
  network run 6 (20261129T072205Z_struct_formation_energy_peratom_sys_s26): MAE 0.0435  diff -0.1878  95% [-0.1997, -0.1771]  network better on 91% of formulas  -> network better
  network average of 6 runs: MAE 0.0380  diff -0.1933  95% [-0.2054, -0.1825]  network better on 93% of formulas  -> network better
pred_comp_cell: trees MAE 0.1988
  network run 1 (20261127T104348Z_struct_formation_energy_peratom_sys_s21): MAE 0.0435  diff -0.1553  95% [-0.1659, -0.1458]  network better on 88% of formulas  -> network better
  network run 2 (20261127T112309Z_struct_formation_energy_peratom_sys_s22): MAE 0.0446  diff -0.1542  95% [-0.1644, -0.1447]  network better on 88% of formulas  -> network better
  network run 3 (20261128T083633Z_struct_formation_energy_peratom_sys_s23): MAE 0.0459  diff -0.1529  95% [-0.1635, -0.1433]  network better on 87% of formulas  -> network better
  network run 4 (20261128T091709Z_struct_formation_energy_peratom_sys_s24): MAE 0.0461  diff -0.1527  95% [-0.1631, -0.1434]  network better on 88% of formulas  -> network better
  network run 5 (20261129T065642Z_struct_formation_energy_peratom_sys_s25): MAE 0.0442  diff -0.1546  95% [-0.1649, -0.1453]  network better on 87% of formulas  -> network better
  network run 6 (20261129T072205Z_struct_formation_energy_peratom_sys_s26): MAE 0.0435  diff -0.1553  95% [-0.1660, -0.1460]  network better on 88% of formulas  -> network better
  network average of 6 runs: MAE 0.0380  diff -0.1608  95% [-0.1714, -0.1513]  network better on 90% of formulas  -> network better
pred_rich: trees MAE 0.1295
  network run 1 (20261127T104348Z_struct_formation_energy_peratom_sys_s21): MAE 0.0435  diff -0.0860  95% [-0.0931, -0.0795]  network better on 82% of formulas  -> network better
  network run 2 (20261127T112309Z_struct_formation_energy_peratom_sys_s22): MAE 0.0446  diff -0.0849  95% [-0.0922, -0.0782]  network better on 80% of formulas  -> network better
  network run 3 (20261128T083633Z_struct_formation_energy_peratom_sys_s23): MAE 0.0459  diff -0.0836  95% [-0.0905, -0.0775]  network better on 79% of formulas  -> network better
  network run 4 (20261128T091709Z_struct_formation_energy_peratom_sys_s24): MAE 0.0461  diff -0.0834  95% [-0.0905, -0.0771]  network better on 81% of formulas  -> network better
  network run 5 (20261129T065642Z_struct_formation_energy_peratom_sys_s25): MAE 0.0442  diff -0.0853  95% [-0.0923, -0.0788]  network better on 81% of formulas  -> network better
  network run 6 (20261129T072205Z_struct_formation_energy_peratom_sys_s26): MAE 0.0435  diff -0.0860  95% [-0.0936, -0.0789]  network better on 81% of formulas  -> network better
  network average of 6 runs: MAE 0.0380  diff -0.0915  95% [-0.0987, -0.0850]  network better on 85% of formulas  -> network better
```

- Strongest trees by validation error: rich (composition: validation MAE 0.2029, comp+cell: validation MAE 0.1807, rich: validation MAE 0.1165).
  - **Fairness checks** (the headline compares the average of runs with ONE tree model):
    - One network at a time: MAE 0.04465 on average; against the trees it is clearly better in all 6 runs.
    - Half average of runs, half trees (no fitted weight): MAE 0.07466; against the trees -0.0548 [-0.0588, -0.0513] (network clearly better); against the average of runs +0.0367 [+0.0336, +0.04] (trees clearly better).
    - Median error (the typical row, not pulled by a few bad ones): network average 0.01882, one network 0.02327, trees 0.07002.

### Band gap (eV) (held-out systems)

```
network single-run test MAE over 6 runs: mean 0.2049, sd 0.0034
9307 test rows, 3309 formulas; difference = MAE(network) - MAE(trees); negative favours the network

pred_composition: trees MAE 0.4144
  network run 1 (20261127T115935Z_struct_optb88vdw_bandgap_sys_s11): MAE 0.2094  diff -0.2050  95% [-0.2321, -0.1794]  network better on 39% of formulas  -> network better
  network run 2 (20261127T122419Z_struct_optb88vdw_bandgap_sys_s12): MAE 0.2002  diff -0.2142  95% [-0.2407, -0.1891]  network better on 40% of formulas  -> network better
  network run 3 (20261128T095550Z_struct_optb88vdw_bandgap_sys_s13): MAE 0.2027  diff -0.2117  95% [-0.2387, -0.1863]  network better on 41% of formulas  -> network better
  network run 4 (20261128T102145Z_struct_optb88vdw_bandgap_sys_s14): MAE 0.2037  diff -0.2107  95% [-0.2367, -0.1857]  network better on 41% of formulas  -> network better
  network run 5 (20261129T074738Z_struct_optb88vdw_bandgap_sys_s15): MAE 0.2074  diff -0.2069  95% [-0.2333, -0.1826]  network better on 40% of formulas  -> network better
  network run 6 (20261129T080501Z_struct_optb88vdw_bandgap_sys_s16): MAE 0.2062  diff -0.2082  95% [-0.2325, -0.1848]  network better on 40% of formulas  -> network better
  network average of 6 runs: MAE 0.1848  diff -0.2296  95% [-0.2564, -0.2054]  network better on 43% of formulas  -> network better
pred_comp_cell: trees MAE 0.3532
  network run 1 (20261127T115935Z_struct_optb88vdw_bandgap_sys_s11): MAE 0.2094  diff -0.1438  95% [-0.1667, -0.1219]  network better on 38% of formulas  -> network better
  network run 2 (20261127T122419Z_struct_optb88vdw_bandgap_sys_s12): MAE 0.2002  diff -0.1530  95% [-0.1764, -0.1305]  network better on 40% of formulas  -> network better
  network run 3 (20261128T095550Z_struct_optb88vdw_bandgap_sys_s13): MAE 0.2027  diff -0.1505  95% [-0.1744, -0.1286]  network better on 41% of formulas  -> network better
  network run 4 (20261128T102145Z_struct_optb88vdw_bandgap_sys_s14): MAE 0.2037  diff -0.1495  95% [-0.1729, -0.1279]  network better on 41% of formulas  -> network better
  network run 5 (20261129T074738Z_struct_optb88vdw_bandgap_sys_s15): MAE 0.2074  diff -0.1458  95% [-0.1672, -0.1249]  network better on 39% of formulas  -> network better
  network run 6 (20261129T080501Z_struct_optb88vdw_bandgap_sys_s16): MAE 0.2062  diff -0.1470  95% [-0.1685, -0.1265]  network better on 40% of formulas  -> network better
  network average of 6 runs: MAE 0.1848  diff -0.1684  95% [-0.1910, -0.1468]  network better on 43% of formulas  -> network better
pred_rich: trees MAE 0.3070
  network run 1 (20261127T115935Z_struct_optb88vdw_bandgap_sys_s11): MAE 0.2094  diff -0.0976  95% [-0.1167, -0.0763]  network better on 72% of formulas  -> network better
  network run 2 (20261127T122419Z_struct_optb88vdw_bandgap_sys_s12): MAE 0.2002  diff -0.1068  95% [-0.1243, -0.0867]  network better on 76% of formulas  -> network better
  network run 3 (20261128T095550Z_struct_optb88vdw_bandgap_sys_s13): MAE 0.2027  diff -0.1043  95% [-0.1236, -0.0821]  network better on 79% of formulas  -> network better
  network run 4 (20261128T102145Z_struct_optb88vdw_bandgap_sys_s14): MAE 0.2037  diff -0.1033  95% [-0.1274, -0.0770]  network better on 78% of formulas  -> network better
  network run 5 (20261129T074738Z_struct_optb88vdw_bandgap_sys_s15): MAE 0.2074  diff -0.0996  95% [-0.1180, -0.0808]  network better on 73% of formulas  -> network better
  network run 6 (20261129T080501Z_struct_optb88vdw_bandgap_sys_s16): MAE 0.2062  diff -0.1008  95% [-0.1213, -0.0784]  network better on 72% of formulas  -> network better
  network average of 6 runs: MAE 0.1848  diff -0.1222  95% [-0.1415, -0.1007]  network better on 82% of formulas  -> network better
```

- Strongest trees by validation error: rich (composition: validation MAE 0.3344, comp+cell: validation MAE 0.2935, rich: validation MAE 0.2541).
  - **Fairness checks** (the headline compares the average of runs with ONE tree model):
    - One network at a time: MAE 0.2049 on average; against the trees it is clearly better in all 6 runs.
    - Half average of runs, half trees (no fitted weight): MAE 0.2265; against the trees -0.0805 [-0.0919, -0.0684] (network clearly better); against the average of runs +0.0417 [+0.0313, +0.0509] (trees clearly better).
    - Median error (the typical row, not pulled by a few bad ones): network average 0.01505, one network 0.02131, trees 0.06898.
  - Band gap split: 70% of test crystals have gap exactly 0. On those, network MAE 0.06475 vs trees 0.1495; on the rest, network 0.4691 vs trees 0.6801.

### Band gap, TBmBJ (eV) (held-out systems)

```
network single-run test MAE over 5 runs: mean 0.5863, sd 0.0966
2140 test rows, 1218 formulas; difference = MAE(network) - MAE(trees); negative favours the network

pred_composition: trees MAE 0.7483
  network run 1 (20261128T072648Z_struct_mbj_bandgap_sys_s11): MAE 0.5530  diff -0.1953  95% [-0.2723, -0.1158]  network better on 40% of formulas  -> network better
  network run 2 (20261128T073404Z_struct_mbj_bandgap_sys_s12): MAE 0.7572  diff +0.0089  95% [-0.2525, +0.4759]  network better on 40% of formulas  -> not distinguishable
  network run 3 (20261128T074212Z_struct_mbj_bandgap_sys_s13): MAE 0.5619  diff -0.1864  95% [-0.2793, -0.0789]  network better on 39% of formulas  -> network better
  network run 4 (20261129T082248Z_struct_mbj_bandgap_sys_s14): MAE 0.5260  diff -0.2223  95% [-0.3084, -0.1459]  network better on 40% of formulas  -> network better
  network run 5 (20261129T082703Z_struct_mbj_bandgap_sys_s15): MAE 0.5335  diff -0.2148  95% [-0.2738, -0.1573]  network better on 40% of formulas  -> network better
  network average of 5 runs: MAE 0.5182  diff -0.2300  95% [-0.3368, -0.0915]  network better on 44% of formulas  -> network better
pred_comp_cell: trees MAE 0.7214
  network run 1 (20261128T072648Z_struct_mbj_bandgap_sys_s11): MAE 0.5530  diff -0.1684  95% [-0.2542, -0.0796]  network better on 39% of formulas  -> network better
  network run 2 (20261128T073404Z_struct_mbj_bandgap_sys_s12): MAE 0.7572  diff +0.0358  95% [-0.2342, +0.5110]  network better on 40% of formulas  -> not distinguishable
  network run 3 (20261128T074212Z_struct_mbj_bandgap_sys_s13): MAE 0.5619  diff -0.1595  95% [-0.2656, -0.0418]  network better on 40% of formulas  -> network better
  network run 4 (20261129T082248Z_struct_mbj_bandgap_sys_s14): MAE 0.5260  diff -0.1954  95% [-0.2897, -0.1072]  network better on 41% of formulas  -> network better
  network run 5 (20261129T082703Z_struct_mbj_bandgap_sys_s15): MAE 0.5335  diff -0.1879  95% [-0.2547, -0.1229]  network better on 38% of formulas  -> network better
  network average of 5 runs: MAE 0.5182  diff -0.2032  95% [-0.3196, -0.0551]  network better on 44% of formulas  -> network better
pred_rich: trees MAE 0.5628
  network run 1 (20261128T072648Z_struct_mbj_bandgap_sys_s11): MAE 0.5530  diff -0.0098  95% [-0.0703, +0.0661]  network better on 55% of formulas  -> not distinguishable
  network run 2 (20261128T073404Z_struct_mbj_bandgap_sys_s12): MAE 0.7572  diff +0.1943  95% [-0.0697, +0.6665]  network better on 57% of formulas  -> not distinguishable
  network run 3 (20261128T074212Z_struct_mbj_bandgap_sys_s13): MAE 0.5619  diff -0.0009  95% [-0.0968, +0.1125]  network better on 56% of formulas  -> not distinguishable
  network run 4 (20261129T082248Z_struct_mbj_bandgap_sys_s14): MAE 0.5260  diff -0.0368  95% [-0.0971, +0.0331]  network better on 56% of formulas  -> not distinguishable
  network run 5 (20261129T082703Z_struct_mbj_bandgap_sys_s15): MAE 0.5335  diff -0.0293  95% [-0.0814, +0.0306]  network better on 54% of formulas  -> not distinguishable
  network average of 5 runs: MAE 0.5182  diff -0.0446  95% [-0.1377, +0.0969]  network better on 66% of formulas  -> not distinguishable
```

- Strongest trees by validation error: rich (composition: validation MAE 0.6408, comp+cell: validation MAE 0.5854, rich: validation MAE 0.4806).
  - **Fairness checks** (the headline compares the average of runs with ONE tree model):
    - One network at a time: MAE 0.5863 on average; against the trees it is clearly better in 0 of 5 runs.
    - Half average of runs, half trees (no fitted weight): MAE 0.4954; against the trees -0.0675 [-0.114, +0.00281] (no clear difference); against the average of runs -0.0229 [-0.0959, +0.0255] (no clear difference).
    - Median error (the typical row, not pulled by a few bad ones): network average 0.1139, one network 0.1292, trees 0.2083.
  - Band gap split: 57% of test crystals have gap exactly 0. On those, network MAE 0.2365 vs trees 0.3196; on the rest, network 0.889 vs trees 0.8829.

## Prediction intervals (conformal)

For every prediction, an interval "value +/- w" built so that, on rows like the test rows, it contains the true value 90% of the time. w is calibrated on rows the model never trained on (validation crystals; for table families, the other cross-validation folds) and then **checked** on rows the calibration never saw. "Coverage" is how often the interval really contained the truth: 0.90 for a 90% interval means it can be trusted; well below means it is too narrow. For log10 targets a half-width w means "within a factor 10^w". Scaled intervals use the spread between network seeds, so confident rows get narrow intervals.

| Task | Split | Model | 90% half-width | 90% coverage | 80% coverage | 95% coverage | Scaled 90%: median half-width / coverage |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Solid electrolytes (conductivity) | - | trees | 3.316 | 0.897 | 0.803 | 0.941 | - |
| Solid electrolytes (conductivity) | - | network average | 4.039 | 0.895 | 0.797 | 0.946 | - |
| Solid electrolytes (conductivity) | - | blend | 3.745 | 0.900 | 0.805 | 0.941 | - |
| Bulk modulus (log10 GPa) | system, fixed rule | network average (7 network runs) | 0.1506 | 0.876 | 0.756 | 0.947 | 0.1227 / 0.877 |
| Bulk modulus (log10 GPa) | system, fixed rule | trees | 0.1621 | 0.887 | 0.796 | 0.943 | - |
| Bulk modulus (log10 GPa) | system, fixed rule | blend (7 network runs) | 0.1365 | 0.879 | 0.776 | 0.945 | - |
| Shear modulus (log10 GPa) | system, fixed rule | network average (7 network runs) | 0.3312 | 0.898 | 0.791 | 0.948 | 0.2739 / 0.884 |
| Shear modulus (log10 GPa) | system, fixed rule | trees | 0.2982 | 0.889 | 0.785 | 0.948 | - |
| Shear modulus (log10 GPa) | system, fixed rule | blend (7 network runs) | 0.2943 | 0.890 | 0.788 | 0.949 | - |
| Formation energy (eV/atom) | system, fixed rule | network average (6 network runs) | 0.07375 | 0.883 | 0.776 | 0.936 | 0.05816 / 0.903 |
| Formation energy (eV/atom) | system, fixed rule | trees | 0.281 | 0.882 | 0.778 | 0.933 | - |
| Formation energy (eV/atom) | system, fixed rule | blend (6 network runs) | 0.1546 | 0.876 | 0.776 | 0.931 | - |
| Band gap (eV) | system, fixed rule | network average (6 network runs) | 0.4323 | 0.873 | 0.772 | 0.931 | 0.04095 / 0.888 |
| Band gap (eV) | system, fixed rule | trees | 0.7572 | 0.868 | 0.760 | 0.933 | - |
| Band gap (eV) | system, fixed rule | blend (6 network runs) | 0.5452 | 0.868 | 0.768 | 0.932 | - |
| Band gap, TBmBJ (eV) | system, fixed rule | network average (5 network runs) | 0.977 | 0.863 | 0.756 | 0.924 | 0.4483 / 0.893 |
| Band gap, TBmBJ (eV) | system, fixed rule | trees | 1.33 | 0.886 | 0.773 | 0.936 | - |
| Band gap, TBmBJ (eV) | system, fixed rule | blend (5 network runs) | 1.056 | 0.877 | 0.764 | 0.935 | - |


- These are **marginal** guarantees (true on average over rows like the test rows), not a promise for each single material. A material unlike anything in the data (a new element, a far-off composition) can be outside its interval more often; the held-out-elements rows show how much.

## What each job did

| Job | Status | Minutes | Attempts |
| --- | --- | --- | --- |
| tab_electrolytes | done | 15.3 | 1 |
| base_electrolytes | done | 0.4 | 1 |
| struct_bulk_modulus_kv_sys_s16 | done | 6.1 | 1 |
| struct_bulk_modulus_kv_sys_s17 | done | 6.1 | 1 |
| struct_shear_modulus_gv_sys_s16 | done | 5.8 | 1 |
| struct_shear_modulus_gv_sys_s17 | done | 5.8 | 1 |
| struct_formation_energy_peratom_sys_s25 | done | 25.4 | 1 |
| struct_formation_energy_peratom_sys_s26 | done | 25.5 | 1 |
| struct_optb88vdw_bandgap_sys_s15 | done | 17.4 | 1 |
| struct_optb88vdw_bandgap_sys_s16 | done | 17.8 | 1 |
| struct_mbj_bandgap_sys_s14 | done | 4.3 | 1 |
| struct_mbj_bandgap_sys_s15 | done | 4.3 | 1 |

## What this does and does not show

- Every number is from historical data or DFT calculations. None of it is a new measurement, so none of it is evidence of a discovery; a sealed set of new measurements is still the missing evidence.
- Tabular families: the old fixed test splits were already looked at by earlier work, so this report uses cross-validation with cross-fitted selection instead. Concrete is exploratory.
- Crystal properties on the formula split: crystals of the same structure type with different elements can sit on both sides, so expect the real error on genuinely new chemistries to be larger. The held-out-systems section (when present) is the harder test; even it keeps every element and most sub-systems in training, so it is not a "new element" test.
- Each comparison is one of many; with a 95% interval, a few "clear" results are expected by chance. Treat single clear wins as leads to confirm, not as findings.
- Rows of a family that share a source (paper, alloy system, mix) were always kept together in a fold.

## Suggested next steps

1. Held-out chemical systems (networks by rule: fixed rule): network average clearly better on Bulk modulus (log10 GPa), Formation energy (eV/atom), Band gap (eV); trees clearly better on Shear modulus (log10 GPa). This is the comparison to quote.
2. On the table-based families the network did not clearly beat tuned trees, even with the whole sweep and the correction for picking the best setting. That points to the amount and kind of data, not the compute, as the limit [likely, not proven]; more rows or better descriptors are the likelier lever than a bigger sweep.
