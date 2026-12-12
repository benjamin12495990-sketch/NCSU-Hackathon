// What the concrete page says about its accuracy beyond the one split it scores on, and the limits of its data. The numbers are
// copied from research/nn_vs_trees.json (trees.per_split: the page's tree model on eight other splits by mix) so the page does not
// load a research file; otherSplits.test.mjs fails when the copy and the file disagree. public/model/metrics.json is rewritten by
// train/train.py, so these do not belong there.

// Mean absolute error (MPa) of the expected-strength trees on eight splits by mix other than the page's own.
export const OTHER_SPLITS_MAE = [4.34, 4.719, 5.245, 3.843, 3.708, 4.345, 3.9, 3.899]

const mean = OTHER_SPLITS_MAE.reduce((a, b) => a + b, 0) / OTHER_SPLITS_MAE.length
export const OTHER_SPLITS = { n: OTHER_SPLITS_MAE.length, min: Math.min(...OTHER_SPLITS_MAE), max: Math.max(...OTHER_SPLITS_MAE), mean }

// The dataset's size (README, "How the models were trained"): 1,030 lab results, 25 of them exact repeats that training drops.
export const DATASET_ROWS = 1030
export const DATASET_ROWS_USED = 1005

// The inputs the model takes, and common ingredients it cannot represent at all.
export const TAKES = 'cement, slag, fly ash, water, superplasticizer, coarse and fine aggregate (kg per m³), and curing age'
export const CANNOT_TAKE = 'silica fume, fibres, recycled aggregate, air-entraining or other admixtures besides superplasticizer'

// One sentence, used wherever the page states its one-split accuracy. Two decimals, as in the research file: rounding 5.245 and 4.25
// to one decimal in floating point gives 5.2 and 4.2, which would contradict the README's 5.3 and 4.25.
export const fmt2 = (x) => x.toFixed(2)
export const oneSplitQualifier = () =>
  `That is one split, and it suits the model: on ${OTHER_SPLITS.n} other splits by mix the same model missed by ` +
  `${fmt2(OTHER_SPLITS.min)} to ${fmt2(OTHER_SPLITS.max)} MPa (${fmt2(OTHER_SPLITS.mean)} on average).`

// Freezing exposure: the classes the page applies (ACI 318 F1 to F3) also require entrained air, which the data does not record.
export const FREEZE_AIR =
  'Freezing exposure also requires entrained air (ACI 318). The dataset records no air content, so these mixes meet only the ' +
  'strength and water / binder limits; air content has to be designed and checked separately.'
