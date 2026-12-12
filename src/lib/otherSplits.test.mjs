// The concrete page's other-split numbers must be the ones in research/nn_vs_trees.json.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { OTHER_SPLITS, OTHER_SPLITS_MAE, oneSplitQualifier } from './otherSplits.js'

const research = JSON.parse(readFileSync(new URL('../../research/nn_vs_trees.json', import.meta.url), 'utf8'))

test('the copied per-split errors match research/nn_vs_trees.json', () => {
  assert.deepEqual(OTHER_SPLITS_MAE, research.trees.per_split)
  assert.ok(Math.abs(OTHER_SPLITS.mean - research.trees.mean) < 0.005)
})

test('the qualifier states the range and the mean as the research file does', () => {
  assert.equal(oneSplitQualifier(),
    'That is one split, and it suits the model: on 8 other splits by mix the same model missed by 3.71 to 5.25 MPa (4.25 on average).')
})
