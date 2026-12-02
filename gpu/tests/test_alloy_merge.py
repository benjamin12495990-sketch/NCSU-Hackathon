"""The dax-ti titanium-alloy rows added to the alloy family (DEC-031): chosen by the stated rule, never a composition or a paper we
already have, and merged without moving any original row to another group or fold.

  python3 -m pytest gpu/tests/test_alloy_merge.py -q
"""
import importlib.util
import json

import numpy as np

from gpu.data import REPO, load_alloys

ADDED = REPO / 'domains/materials/work/data/daxti_added.json'
# data_sha256 of the alloy dataset before the merge (commit 6803f84). load_alloys(extra=False) must still give it.
PRE_MERGE_SHA256 = '069270f25570c5665e19a5368af441b80f88dd7ff580f5440f0d9eb89a800c6c'


def test_without_the_added_rows_the_dataset_is_unchanged():
    assert load_alloys(extra=False).data_sha256 == PRE_MERGE_SHA256


def test_original_rows_keep_their_groups_folds_and_inputs():
    old, new = load_alloys(extra=False), load_alloys()
    n = len(old.y)
    added = json.loads(ADDED.read_text())['rows']
    assert len(new.y) == n + len(added) and new.subsets['original'].sum() == n
    for a, b in ((old.X, new.X[:n]), (old.y, new.y[:n]), (old.groups, new.groups[:n]), (old.folds, new.folds[:n]),
                 (old.X_test, new.X_test), (old.y_test, new.y_test)):
        assert np.array_equal(a, b)
    for g in np.unique(new.groups):   # a composition never spans two folds
        assert len(set(new.folds[new.groups == g].tolist())) == 1
    assert not set(new.groups[n:].tolist()) & (set(old.groups.tolist()) | set(old.groups_test.tolist()))


def test_committed_file_is_what_the_rule_makes():
    spec = importlib.util.spec_from_file_location('select_daxti', REPO / 'domains/materials/select_daxti.py')
    sd = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(sd)
    out = sd.build()   # also re-checks that prepare.py's functions reproduce every MPEA row
    assert ADDED.read_text() == json.dumps(out, indent=1) + '\n'
    assert out['counts']['kept'] == len(out['rows']) > 0
    assert {r['proc'] for r in out['rows']} <= {'CAST', 'POWDER', 'ANNEAL'}
