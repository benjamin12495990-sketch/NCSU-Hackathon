"""The current Materials Project dielectric records (DEC-032): chosen by the stated rule, never a reduced formula we already have, and
NOT merged by default (the rule's A/B said no). With extra=True they would join without moving any original row.

  python3 -m pytest gpu/tests/test_insulator_mp.py -q
"""
import importlib.util
import json

import numpy as np

from gpu.data import REPO, load_insulators

ADDED = REPO / 'domains/insulators/work/data/mp_added.json'
# data_sha256 of the insulator dataset the nightly trains (unchanged by DEC-032).
DEFAULT_SHA256 = '14978e28a9ac0b80067f13fd3276a52d0f9a7aa184bc61597351eb3f6a4b64b0'


def test_the_default_dataset_is_unchanged():
    assert load_insulators().data_sha256 == DEFAULT_SHA256 == load_insulators(extra=False).data_sha256
    assert load_insulators().subsets == {}   # nothing added, so no "original rows" line in the report


def test_with_the_records_original_rows_keep_their_groups_and_folds():
    old, new = load_insulators(), load_insulators(extra=True)
    n = len(old.y)
    rows = json.loads(ADDED.read_text())['rows']
    assert len(new.y) == n + len(rows) and new.subsets['original'].sum() == n
    for a, b in ((old.X, new.X[:n]), (old.y, new.y[:n]), (old.groups, new.groups[:n]), (old.folds, new.folds[:n]), (old.X_test, new.X_test)):
        assert np.array_equal(a, b)
    assert not set(new.groups[n:].tolist()) & (set(old.groups.tolist()) | set(old.groups_test.tolist()))
    for g in np.unique(new.groups[n:]):
        assert len(set(new.folds[new.groups == g].tolist())) == 1


def test_committed_file_is_what_the_rule_makes():
    spec = importlib.util.spec_from_file_location('select_mp', REPO / 'domains/insulators/select_mp.py')
    sm = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(sm)
    out = sm.build()   # also re-checks that prepare.py reproduces all 1,056 original rows
    assert ADDED.read_text() == json.dumps(out, separators=(',', ':')) + '\n'
    lo, hi = out['e_total_range_kept']
    assert all(lo <= r['poly_total'] <= hi for r in out['rows'])
