"""Prep's log1pAuto transform stays finite for values below the training range (LES-024).  python -m gpu.tests.test_prep_log1p"""
import numpy as np

from gpu.train_tabular import BASE, Prep


def _prep(X):
    y = np.linspace(1.0, 2.0, len(X))
    return Prep(X, y, {**BASE, 'log1pAuto': True, 'inputClip': 0})


def _train():
    rng = np.random.default_rng(0)
    skewed = rng.exponential(1.0, 200) ** 3          # min >= 0, skewness > 1: chosen for log1p
    normal = rng.normal(0.0, 1.0, 200)               # negative values: never chosen
    return np.column_stack([skewed, normal])


def test_column_choice_and_training_values_are_unchanged():
    X = _train()
    p = _prep(X)
    assert p.log1p.tolist() == [True, False]
    np.testing.assert_array_equal(p._log(X)[:, 0], np.log1p(X[:, 0]))   # identical to the old transform on x >= 0
    np.testing.assert_array_equal(p._log(X)[:, 1], X[:, 1])


def test_values_below_minus_one_stay_finite_and_ordered():
    p = _prep(_train())
    new = np.array([[-50.0, 0.0], [-5.0, 0.0], [-1.0, 0.0], [-0.5, 0.0], [0.0, 0.0], [3.0, 0.0]])
    z = p.x(new)
    assert np.isfinite(z).all(), z
    assert np.all(np.diff(z[:, 0]) > 0), z[:, 0]                       # still increasing in the input
    assert p._log(new)[2, 0] == -np.log1p(1.0)                          # -1 maps to -log 2, not -inf


if __name__ == '__main__':
    test_column_choice_and_training_values_are_unchanged()
    test_values_below_minus_one_stay_finite_and_ordered()
    print('2/2 passed')
