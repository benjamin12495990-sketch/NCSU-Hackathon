"""The OBELiX rows recorded as exactly 1e-15 S/cm, which the source reports only as below 1e-10 (DEC-033): trained at -10 by default,
the other rows untouched, and the 'OBELiX measured' rows the same in every variant.

  python3 -m pytest gpu/tests/test_electrolyte_censored.py -q
"""
import numpy as np

from gpu.data import CENSOR_LIMIT_LOG10, load_electrolytes

# data_sha256 with the rows as recorded (-15), as the nightlies before DEC-033 trained it (commit 63d1367).
AS_RECORDED_SHA256 = '9314c6eee16267d1458d201f43e5449697a17b9a30543fd302a6d0586edbae6f'


def test_as_recorded_is_the_dataset_before_the_change():
    assert load_electrolytes(censored='as_recorded').data_sha256 == AS_RECORDED_SHA256


def test_the_default_trains_the_29_rows_at_the_bound_and_changes_nothing_else():
    old, new = load_electrolytes(censored='as_recorded'), load_electrolytes()
    cens = new.subsets['OBELiX'] & ~new.subsets['OBELiX measured']
    assert cens.sum() == 29
    assert np.all(np.isclose(old.y[cens], -15.0)) and np.all(new.y[cens] == CENSOR_LIMIT_LOG10)
    assert np.array_equal(old.y[~cens], new.y[~cens])
    for a, b in ((old.X, new.X), (old.groups, new.groups), (old.folds, new.folds)):
        assert np.array_equal(a, b)
    assert all(lab.get('censored') for lab, c in zip(new.labels, cens) if c)


def test_dropping_them_keeps_every_other_row_its_group_and_fold():
    b, c = load_electrolytes(), load_electrolytes(censored='drop')
    keep = ~(b.subsets['OBELiX'] & ~b.subsets['OBELiX measured'])
    assert len(c.y) == keep.sum() == len(b.y) - 29
    for x, z in ((b.X[keep], c.X), (b.y[keep], c.y), (b.groups[keep], c.groups), (b.folds[keep], c.folds)):
        assert np.array_equal(x, z)
    assert np.array_equal(b.subsets['OBELiX measured'][keep], c.subsets['OBELiX measured'])
