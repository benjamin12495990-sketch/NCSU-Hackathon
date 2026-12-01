"""The task key covers training settings only (DEC-028): a recommendation can change without retraining, old registries keep working.

  python3 -m pytest gpu/pipeline/tests/test_task_key.py -q
"""
import copy
import json

import numpy as np
import pytest

from gpu.pipeline import analyze as A
from gpu.pipeline import nightly as N
from gpu.structure.train_structure import DEFAULT_ZIP

T = 'shear_modulus_gv'
needs_jarvis = pytest.mark.skipif(not DEFAULT_ZIP.exists(), reason='the JARVIS file is not on this computer')


def keys(recipes, families=(), targets=(T,), legacy=False):
    return N.task_keys(recipes, list(families), list(targets), 'jarvis-sha', legacy=legacy)


def test_crystal_key_ignores_the_recommendation_and_its_evidence():
    r = N.load_recipes()
    k0 = keys(r)[f'crystal:{T}']
    for field, value in (('recommended', 'blend'), ('evidence', 'rewritten')):
        r2 = copy.deepcopy(r)
        r2['crystal'][T][field] = value
        assert keys(r2)[f'crystal:{T}'] == k0, field
    for field, value in (('seeds', [11]), ('epochs', 7), ('genes', {'conv': 4}), ('split', 'formula')):
        r2 = copy.deepcopy(r)
        r2['crystal'][T][field] = value
        assert keys(r2)[f'crystal:{T}'] != k0, field


def test_table_key_ignores_evidence_but_not_the_recommendation():
    r = N.load_recipes()
    k0 = keys(r, families=['alloys'], targets=())['tab:alloys']
    r2 = copy.deepcopy(r)
    r2['tabular']['alloys']['evidence'] = 'rewritten'
    assert keys(r2, families=['alloys'], targets=())['tab:alloys'] == k0
    r2['tabular']['alloys']['recommended'] = 'blend'   # a table family is re-registered by a retrain (cheap, no seeds to lose)
    assert keys(r2, families=['alloys'], targets=())['tab:alloys'] != k0


def test_legacy_keys_are_exactly_the_old_formula():
    """Registries written before DEC-028 hold keys made from the whole recipe entry; they must be recognised, so nothing retrains."""
    from gpu.data import load
    r = N.load_recipes()
    old_crystal = N._h('jarvis-sha', r['crystal'][T], N.CODE_VERSION['crystal'], *N._exclude_sha(T))
    old_tab = N._h(load('alloys').data_sha256, r['tabular']['alloys'], N.CODE_VERSION['tabular'])
    k = N.task_keys(r, ['alloys'], [T], 'jarvis-sha', legacy=True)
    assert k[f'crystal:{T}'] == old_crystal and k['tab:alloys'] == old_tab
    assert keys(r)[f'crystal:{T}'] != old_crystal   # the new kind of key differs, which is why the migration exists


def _full_ensemble(folder, recipe, n=10):
    cfg = N.expected_config(T, recipe, smoke=False, small_ram=False)
    for sd in range(11, 11 + n):
        run = folder / 'jobs' / f'struct_{T}_sys_s{sd}' / 'structure' / f'r{sd}'
        run.mkdir(parents=True)
        for f in ('result.json', 'predictions.npz', 'split.json', 'best_model.pt'):
            (run / f).write_text(f)
        (run / 'run_config.json').write_text(json.dumps({'config': cfg}))
    trees = folder / 'jobs' / f'trees_{T}_sys'
    trees.mkdir(parents=True)
    (trees / 'trees.json').write_text('{}')
    (trees / 'trees_predictions.npz').write_text('npz')


def _registry(tmp_path, entries):
    path = tmp_path / 'runs' / 'registry.json'
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps({'tasks': entries}))
    return path


@needs_jarvis
def test_an_old_registry_retrains_nothing_and_is_migrated(tmp_path):
    from gpu.common import sha256_file
    r = N.load_recipes()
    old = tmp_path / 'runs' / '20261201T000000Z_nightly'
    _full_ensemble(old, r['crystal'][T])
    legacy = N.task_keys(r, ['alloys'], [T], sha256_file(DEFAULT_ZIP), legacy=True)
    reg = _registry(tmp_path, {f'crystal:{T}': {'key': legacy[f'crystal:{T}'], 'folder': str(old), 'recommended': r['crystal'][T]['recommended']},
                               'tab:alloys': {'key': legacy['tab:alloys'], 'folder': str(old), 'recommended': r['tabular']['alloys']['recommended']}})
    plan = N.build_nightly_plan(device='cpu', smoke=False, ram_gb=64, cpu_threads=1, registry_path=reg, families=['alloys'], targets=[T])
    assert plan['jobs'] == [] and not plan.get('carry')
    assert sorted(plan['nightly']['migrate']) == [f'crystal:{T}', 'tab:alloys']
    pipe = tmp_path / 'runs' / '20261202T000000Z_nightly'
    pipe.mkdir()
    (pipe / 'state.json').write_text(json.dumps({'jobs': {}}))
    N.update_registry(pipe, plan, {})
    after = json.loads(reg.read_text())['tasks']
    assert after[f'crystal:{T}']['key'] == plan['nightly']['keys'][f'crystal:{T}'] and after['tab:alloys']['key'] == plan['nightly']['keys']['tab:alloys']
    assert after[f'crystal:{T}']['recommended'] == r['crystal'][T]['recommended']   # nothing else touched


@needs_jarvis
def test_a_changed_recommendation_is_re_registered_without_training(tmp_path, monkeypatch):
    from gpu.common import sha256_file
    r = N.load_recipes()
    old = tmp_path / 'runs' / '20261201T000000Z_nightly'
    _full_ensemble(old, r['crystal'][T])
    ks = N.task_keys(r, ['alloys'], [T], sha256_file(DEFAULT_ZIP))
    key = ks[f'crystal:{T}']
    reg = _registry(tmp_path, {f'crystal:{T}': {'key': key, 'folder': str(old), 'recommended': 'trees', 'mae': 0.154},
                               'tab:alloys': {'key': ks['tab:alloys'], 'folder': str(old), 'recommended': r['tabular']['alloys']['recommended']}})
    r2 = copy.deepcopy(r)
    r2['crystal'][T]['recommended'] = 'blend'
    r2['crystal'][T]['evidence'] = 'changed by a reviewed commit'
    monkeypatch.setattr(N, 'load_recipes', lambda: r2)
    plan = N.build_nightly_plan(device='cpu', smoke=False, ram_gb=64, cpu_threads=1, registry_path=reg, families=['alloys'], targets=[T])
    assert plan['jobs'] == []                                                     # nothing is trained
    g = plan['nightly']['grow'][f'crystal:{T}']
    assert g['new_seeds'] == [] and g['refresh'] == ('trees', 'blend') and len(g['carried_seeds']) == 10
    assert f'crystal:{T}' in plan['nightly']['retrain'] and any('re-registered' in n for n in plan['notes'])
    pipe = tmp_path / 'runs' / '20261202T000000Z_nightly'
    (pipe / 'jobs').mkdir(parents=True)
    (pipe / 'state.json').write_text(json.dumps({'jobs': {}}))
    assert N.carry_runs(pipe, plan, log=lambda m: None) == set()
    analysis = {'structure_system': [{'target': T, 'status': 'ok', 'n_runs': 10, 'label': 'log10 GPa', 'strongest_trees': 'rich', 'strongest_trees_key': 'pred_rich',
                                      'trees': {'rich': {'test': {'mae': 0.154}}}, 'fairness': {'blend': {'mae': 0.148}, 'single': {'mean_mae': 0.179}},
                                      'compare': {'comparisons': {'pred_rich': {'network average of 10 runs': {'network_mae': 0.155}}}}}]}
    N.update_registry(pipe, plan, analysis)
    e = json.loads(reg.read_text())['tasks'][f'crystal:{T}']
    assert e['recommended'] == 'blend' and e['mae'] == 0.148 and e['key'] == key and len(e['seeds']) == 10 and e['folder'] == str(pipe)
    lines = '\n'.join(N.registry_lines(plan, pipe))
    assert 're-registered as blend (was trees) without retraining' in lines and 'grew from 10 to 10' not in lines


def test_the_analysis_looks_at_a_property_that_only_has_carried_runs(tmp_path):
    plan = {'jobs': [], 'carry': [{'target': T, 'from': 'x', 'jobs': []}]}
    res = A.analyze_all(tmp_path, plan)
    assert [s['target'] for s in res['structure_system']] == [T]                  # analysed (here it fails: the folder is empty)


def test_validation_comparison_bootstraps_whole_groups():
    rng = np.random.default_rng(0)
    groups = np.repeat([f'g{i}' for i in range(60)], 5)
    trees = np.abs(rng.normal(0.30, 0.05, len(groups)))
    errs = {'trees': trees, 'network average': trees + 0.10, 'blend': trees - 0.05}
    v = A.validation_comparison(errs, groups)
    assert v['n'] == 300 and v['groups'] == 60
    assert v['vs_trees']['blend']['verdict'] == 'blend clearly better'
    assert v['vs_trees']['network average']['verdict'] == 'trees clearly better'
