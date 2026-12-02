"""The McHaffie et al. 2025 rows added to the electrolyte family (DEC-025): chosen by the stated rule, never from the OBELiX test side,
and merged without moving any OBELiX row to another group or fold.

  python3 -m pytest gpu/tests/test_electrolyte_merge.py -q
"""
import csv
import io
import sys
from pathlib import Path

import numpy as np

from gpu.data import REPO, load_electrolytes

WORK = REPO / 'domains/electrolytes/work'
sys.path.insert(0, str(WORK))
import select_mchaffie as sel  # noqa: E402

# data_sha256 of the electrolyte dataset before the merge (commit 1ef9ebf). load_electrolytes(extra=False) must still give it,
# with the placeholder rows as recorded (DEC-033 changed the default to train them at the bound).
PRE_MERGE_SHA256 = 'c3edfee5c9ea823c1059c40cf005888938db66fdfe537d79258975a02fbc734b'


def _rows(name):
    return list(csv.DictReader(io.StringIO((WORK / 'data' / name).read_text(encoding='utf-8-sig'))))


def test_committed_file_is_what_the_rule_makes():
    rows, counts = sel.select()
    assert (WORK / 'data' / 'mchaffie2025_added.csv').read_text(encoding='utf-8') == sel.to_csv(rows)
    assert counts['kept'] == len(rows) > 0


def test_no_added_row_touches_the_obelix_test_side():
    obx = _rows('processed.csv')
    test_ids = {r['ID'] for r in _rows('test_idx.csv')}
    test_dois = set().union(*(sel.doi_tokens(r['DOI']) for r in obx if r['ID'] in test_ids))
    known = [sel.fractions(sel.parse_formula(r['Composition'])) for r in obx]
    for r in _rows('mchaffie2025_added.csv'):
        assert not sel.doi_tokens(r['DOI']) & test_dois, r['ID']
        fr = sel.fractions(sel.parse_formula(r['Composition']))
        assert not any(sel.same_formula(fr, k) for k in known), r['ID']
        assert float(r['Ionic conductivity (S cm-1)']) > 0


def test_formula_parser():
    assert sel.parse_formula('LiGd(PO3)4') == {'Li': 1.0, 'Gd': 1.0, 'P': 4.0, 'O': 12.0}
    assert sel.parse_formula('\tLi1.5 Al0.5 Ti1.5 (P O4)3') == {'Li': 1.5, 'Al': 0.5, 'Ti': 1.5, 'P': 3.0, 'O': 12.0}
    assert sel.parse_formula('r-LiAlO2') == {'Li': 1.0, 'Al': 1.0, 'O': 2.0}
    for bad in ('LiCl*H2O', 'Li0.31La0.63((Ti0.9Co0.1)O3', 'Li7La3Zr2O12 + 1wt% LiAlO2', ''):
        assert sel.parse_formula(bad) is None, bad


def test_without_the_added_rows_the_dataset_is_unchanged():
    assert load_electrolytes(extra=False, censored='as_recorded').data_sha256 == PRE_MERGE_SHA256


def test_obelix_rows_keep_their_groups_and_folds():
    old, new = load_electrolytes(extra=False), load_electrolytes()
    n = len(old.y)
    assert len(new.y) == n + len(_rows('mchaffie2025_added.csv'))
    assert new.subsets['OBELiX'].sum() == n and new.subsets['OBELiX'][:n].all()
    assert np.array_equal(old.y, new.y[:n])
    assert np.array_equal(old.groups, new.groups[:n])
    assert np.array_equal(old.folds, new.folds[:n])
    cols = [new.features.index(f) for f in old.features]
    assert np.array_equal(old.X, new.X[:n][:, cols])
    assert (new.folds >= 0).all() and set(new.folds.tolist()) == set(old.folds.tolist())
    for g in np.unique(new.groups):  # a group never spans two folds
        assert len(set(new.folds[new.groups == g].tolist())) == 1
    assert np.allclose(new.X.sum(axis=1), 1.0)
    assert [lab['source'] for lab in new.labels].count('OBELiX') == n
