"""CORR-DATA references that repeat one another's rows are one group (DEC-035): no copied record sits on both sides of a fold, and nothing
else moves.

  python3 -m pytest gpu/tests/test_corrosion_groups.py -q
"""
import numpy as np

from gpu.data import load_corrosion

# data_sha256 of the corrosion dataset before DEC-035 (commit e897dfb): load_corrosion(group_by='reference') must still give it.
BEFORE_SHA256 = '24615119144c29c52c340206f86355954bef16d77f3afb63f39f507d5074d154'


def test_the_old_grouping_is_reproducible():
    assert load_corrosion(group_by='reference').data_sha256 == BEFORE_SHA256
    assert load_corrosion().data_sha256 != BEFORE_SHA256


def test_a_reference_is_never_split_and_a_group_stays_in_one_fold():
    old, new = load_corrosion(group_by='reference'), load_corrosion()
    for g in np.unique(old.groups):   # every old reference lies inside one new group
        assert len(set(new.groups[old.groups == g].tolist())) == 1
    for g in np.unique(new.groups):
        assert len(set(new.folds[new.groups == g].tolist())) == 1
    assert len(set(new.groups.tolist())) < len(set(old.groups.tolist()))


def test_only_the_rows_of_merged_groups_change_fold():
    old, new = load_corrosion(group_by='reference'), load_corrosion()
    sizes = {g: len(set(old.groups[new.groups == g].tolist())) for g in np.unique(new.groups)}   # old references per new group
    in_merged = np.array([sizes[g] > 1 for g in new.groups])
    assert (new.folds[~in_merged] == old.folds[~in_merged]).all()
    assert np.array_equal(old.X, new.X) and np.array_equal(old.y, new.y)


def test_no_copied_record_crosses_a_fold_and_no_group_is_huge():
    new = load_corrosion()
    import csv
    import io
    from gpu.data import COPY_FIELDS, REPO, read_bytes
    rows = list(csv.DictReader(io.StringIO(read_bytes(REPO / 'domains/corrosives/work/cleaned/corrdata_normalized.csv').decode('utf-8'))))
    use = [r for r in rows if r['rate_status'] == 'numeric' and r['rate_qualifier'] == 'exact' and r['rate_columns_consistent'] != 'large_disagreement'
           and r['reference_number'].strip() and r['rate_mm_y'] and float(r['rate_mm_y']) > 0]
    assert len(use) == len(new.y)
    where = {}
    for r, g in zip(use, new.groups):
        where.setdefault(tuple(r[f].strip() for f in COPY_FIELDS), set()).add(int(g))
    assert all(len(v) == 1 for v in where.values())   # one record, one group, however many references hold it
    assert np.bincount(new.groups).max() <= 0.25 * len(new.y)   # the rule's guard: five folds stay balanced
