"""The rows added to the polymer family's training: the Leeds/Victrex PAEK rows (DEC-029) and the PolyMetriX/OpenPoly homopolymers
(DEC-030). Each set is chosen by its stated rule, never a system we already have, and merged without moving any original row, or any
row of an earlier set, to another group or fold.

  python3 -m pytest gpu/tests/test_polymer_merge.py -q
"""
import importlib.util
import json

import numpy as np
import pytest

from gpu.data import REPO, load_polymers

ADDED = REPO / 'domains/polymers/work/data/paek_added.json'
HOMO = REPO / 'domains/polymers/work/data/homopolymers_added.json'
# data_sha256 of the polymer dataset before the merges (commit 5929d46). load_polymers(extra=False) must still give it.
PRE_MERGE_SHA256 = '3ec9a50c66eed623b93d63e93feaf77ea1c4cee36e65484f4c8c2e87ba8cfdaf'
# ... and with the PAEK rows only (commit 0e79be3, the data of the 2026-12-02 nightly): load_polymers(extra=('paek',)).
PAEK_ONLY_SHA256 = '4253a47c716d779a2aa544fcaa6ff9659f459577ef223ed426561a4fb6361b27'


def test_without_the_added_rows_the_dataset_is_unchanged():
    assert load_polymers(extra=False).data_sha256 == PRE_MERGE_SHA256


def test_with_the_paek_rows_only_the_dataset_is_that_of_the_paek_merge():
    assert load_polymers(extra=('paek',)).data_sha256 == PAEK_ONLY_SHA256


def test_original_rows_keep_their_groups_folds_and_inputs():
    old, new = load_polymers(extra=False), load_polymers()
    n = len(old.y)
    added = json.loads(ADDED.read_text())['rows'] + json.loads(HOMO.read_text())['rows']
    assert len(new.y) == n + len(added)
    assert new.subsets['original'].sum() == n and new.subsets['original'][:n].all()
    for a, b in ((old.X, new.X[:n]), (old.y, new.y[:n]), (old.groups, new.groups[:n]), (old.folds, new.folds[:n]),
                 (old.X_test, new.X_test), (old.y_test, new.y_test)):
        assert np.array_equal(a, b)
    for g in np.unique(new.groups):   # a group never spans two folds
        assert len(set(new.folds[new.groups == g].tolist())) == 1
    assert not set(new.groups[n:].tolist()) & (set(old.groups.tolist()) | set(old.groups_test.tolist()))


def test_homopolymers_never_move_a_paek_row():
    paek, both = load_polymers(extra=('paek',)), load_polymers()
    m = len(paek.y)
    assert np.array_equal(paek.X, both.X[:m]) and np.array_equal(paek.folds, both.folds[:m]) and np.array_equal(paek.groups, both.groups[:m])


def test_no_added_homopolymer_is_already_ours_or_paek():
    rows = json.loads((REPO / 'domains/polymers/work/rows.json').read_text())
    taken = {tuple(sorted((r['a'], r['b']))) for r in rows} | {(r['a'], r['b']) for r in json.loads(ADDED.read_text())['rows']}
    homo = json.loads(HOMO.read_text())
    assert homo['counts']['kept'] == len(homo['rows']) > 0
    assert len({r['a'] for r in homo['rows']}) == len(homo['rows'])   # one value per structure
    for r in homo['rows']:
        assert r['a'] == r['b'] and r['xa'] == 1.0 and r['kind'] == 'homopolymer' and (r['a'], r['b']) not in taken
        assert r['source'] in ('PolyMetriX', 'OpenPoly') and 150 <= r['tg'] <= 800
        assert r['source'] == 'OpenPoly' or r['paper_set'] != 'GREA'   # PoLyInfo-derived rows are held for rights


def test_no_added_system_is_already_ours():
    rows = json.loads((REPO / 'domains/polymers/work/rows.json').read_text())
    ours = {(r['a'], r['b']) for r in rows}
    added = json.loads(ADDED.read_text())
    assert added['counts']['kept'] == len(added['rows']) > 0
    for r in added['rows']:
        assert (r['a'], r['b']) not in ours and r['a'] <= r['b'] and 0 < r['xa'] <= 1
        assert (r['kind'] == 'homopolymer') == (r['a'] == r['b'] and r['xa'] == 1.0)


@pytest.mark.skipif(importlib.util.find_spec('rdkit') is None, reason='RDKit is not installed here (the selection needs it; the loader does not)')
def test_committed_file_is_what_the_rule_makes():
    spec = importlib.util.spec_from_file_location('select_paek', REPO / 'domains/polymers/select_paek.py')
    sp = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(sp)
    assert ADDED.read_text() == json.dumps(sp.build(), indent=1) + '\n'   # also re-checks that prepare.py's features are reproduced


@pytest.mark.skipif(importlib.util.find_spec('rdkit') is None, reason='RDKit is not installed here (the selection needs it; the loader does not)')
def test_committed_homopolymer_file_is_what_the_rule_makes():
    spec = importlib.util.spec_from_file_location('select_homopolymers', REPO / 'domains/polymers/select_homopolymers.py')
    sh = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(sh)
    assert HOMO.read_text() == json.dumps(sh.build(), indent=1) + '\n'
