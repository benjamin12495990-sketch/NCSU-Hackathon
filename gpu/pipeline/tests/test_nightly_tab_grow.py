"""Seed growth of unchanged table families (DEC-044): the growth plan, pooling the seeds in the analysis, carrying the runs, the
registry check, and one real (CPU, smoke-size) check that seeds trained on another night pool to exactly the ensemble one run gives.

  python -m pytest gpu/pipeline/tests/test_nightly_tab_grow.py -q
"""
import json
import subprocess
import sys

import numpy as np
import pytest

from gpu.common import REPO
from gpu.pipeline import analyze as A
from gpu.pipeline import nightly as N
from gpu.structure.train_structure import DEFAULT_ZIP

SHA = 'data-sha-of-the-family'
ROWS = 7
SHIPPED_GROW_SEEDS = N.TAB_GROW_SEEDS   # read before the fixture below switches growth on


@pytest.fixture(autouse=True)
def growth_on(monkeypatch):
    """Table growth is off in the shipped nightly (DEC-046). These tests switch it on with DEC-044's five seeds, so the code that stays
    keeps working; test_the_shipped_nightly_grows_no_table_family checks the shipped setting."""
    monkeypatch.setattr(N, 'TAB_GROW_SEEDS', 5)


def _seeds(first, n):
    return [first + 101 * i for i in range(n)]


def _sweep(folder, job, family, seeds, configs, sha=SHA, tag='sweep', key='cv_val'):
    """A finished train_tabular run as the nightly leaves it: jobs/<job>/<family>/<stamp>_<tag>/{result.json, predictions.npz, ...}.
    Each seed's predictions hold the seed number, so the tests can see which seed ends up where."""
    run = folder / 'jobs' / job / family / f'20261210T000000Z_{tag}'
    run.mkdir(parents=True)
    arr = np.zeros((len(configs), len(seeds), ROWS))
    for j, s in enumerate(seeds):
        arr[:, j, :] = s
    np.savez_compressed(run / 'predictions.npz', **{key: arr})
    (run / 'result.json').write_text(json.dumps({'configs': configs, 'seeds': seeds, 'data': {'data_sha256': sha}, 'wall_seconds': 60.0}))
    (run / 'run_config.json').write_text(json.dumps({'run': {'seeds': seeds}}))
    (run / 'ckpt').mkdir()
    (run / 'ckpt' / 'cv0-bank0.pt').write_text('a training checkpoint: never carried')
    return run


def _baselines(folder, family):
    d = folder / 'jobs' / f'base_{family}'
    d.mkdir(parents=True)
    (d / 'baselines.json').write_text('{}')
    (d / 'baselines_predictions.npz').write_text('npz')
    (d / 'stdout.log').write_text('not carried')
    return d


def _cfgs(family='alloys', smoke=True):
    return N.expected_tab_configs(family, smoke)


# ---- pooling ---------------------------------------------------------------------------------------------------------------------

def test_the_seeds_of_later_runs_are_pooled_in_seed_order(tmp_path):
    c = _cfgs()
    _sweep(tmp_path, 'tab_alloys', 'alloys', _seeds(11, 5), c)
    _sweep(tmp_path, 'tabgrow_alloys_s1021', 'alloys', _seeds(1021, 2), c, tag='grow')     # sorts before _s516 as text
    _sweep(tmp_path, 'tabgrow_alloys_s516', 'alloys', _seeds(516, 5), c, tag='grow')
    _sweep(tmp_path, 'tabgrow_polymers_s516', 'polymers', _seeds(516, 5), c, tag='grow')   # another family: not pooled
    sw = A.tab_sweep(tmp_path, 'alloys')
    assert sw['seeds'] == _seeds(11, 12)
    assert sw['P']['cv_val'].shape == (len(c), 12, ROWS)
    assert [int(sw['P']['cv_val'][0, j, 0]) for j in range(12)] == sw['seeds']             # slice j holds seed j
    assert sw['runs'][0] == 'tab_alloys' and len(sw['runs']) == 3


def test_a_run_without_predictions_is_not_counted(tmp_path):
    c = _cfgs()
    _sweep(tmp_path, 'tab_alloys', 'alloys', _seeds(11, 5), c)
    r = _sweep(tmp_path, 'tabgrow_alloys_s516', 'alloys', _seeds(516, 5), c, tag='grow')
    (r / 'predictions.npz').unlink()                                                       # still training
    assert A.tab_sweep(tmp_path, 'alloys')['seeds'] == _seeds(11, 5)
    assert A.tab_sweep(tmp_path, 'polymers') is None                                       # no main sweep: nothing


def test_runs_written_before_the_features_option_pool_with_new_ones(tmp_path):
    new = _cfgs()
    old = [{k: v for k, v in c.items() if k != 'features'} for c in new]                   # result.json before 2026-12-10
    _sweep(tmp_path, 'tab_alloys', 'alloys', _seeds(11, 5), old)
    _sweep(tmp_path, 'tabgrow_alloys_s516', 'alloys', _seeds(516, 5), new, tag='grow')
    assert len(A.tab_sweep(tmp_path, 'alloys')['seeds']) == 10


@pytest.mark.parametrize('what', ['data', 'settings', 'seed twice', 'other sets'])
def test_runs_that_are_not_the_same_experiment_are_never_pooled(tmp_path, what):
    c = _cfgs()
    _sweep(tmp_path, 'tab_alloys', 'alloys', _seeds(11, 5), c)
    kw = {'data': {'sha': 'other'}, 'settings': {'configs': [{**c[0], 'lr': 0.5}, *c[1:]]}, 'seed twice': {'seeds': [415, 516]},
          'other sets': {'key': 'fixed_test'}}[what]
    _sweep(tmp_path, 'tabgrow_alloys_s516', 'alloys', kw.get('seeds', _seeds(516, 5)), kw.get('configs', c), sha=kw.get('sha', SHA), tag='grow',
           key=kw.get('key', 'cv_val'))
    with pytest.raises(ValueError):
        A.tab_sweep(tmp_path, 'alloys')


# ---- the growth plan -------------------------------------------------------------------------------------------------------------

def test_grow_plan_adds_the_next_five_seeds_of_the_sequence(tmp_path):
    c = _cfgs()
    _sweep(tmp_path, 'tab_alloys', 'alloys', _seeds(11, 5), c)
    _baselines(tmp_path, 'alloys')
    (have, new, folder, jobs), why = N.tab_grow_plan('alloys', {'folder': str(tmp_path)}, expect_configs=c, expect_sha=SHA)
    assert why is None and have == _seeds(11, 5) and new == [516, 617, 718, 819, 920] and folder == tmp_path
    assert jobs == ['tab_alloys', 'base_alloys']
    _sweep(tmp_path, 'tabgrow_alloys_s516', 'alloys', new, c, tag='grow')
    assert N.tab_grow_plan('alloys', {'folder': str(tmp_path)}, expect_configs=c, expect_sha=SHA) == (None, None)   # full: silent
    (h2, n2, _, j2), _ = N.tab_grow_plan('alloys', {'folder': str(tmp_path)}, expect_configs=c, expect_sha=SHA, cap=12, step=5)
    assert len(h2) == 10 and n2 == [1021, 1122] and j2 == ['tab_alloys', 'tabgrow_alloys_s516', 'base_alloys']   # never past the cap


def test_grow_plan_can_be_turned_off(tmp_path):
    c = _cfgs()
    _sweep(tmp_path, 'tab_alloys', 'alloys', _seeds(11, 5), c)
    _baselines(tmp_path, 'alloys')
    assert N.tab_grow_plan('alloys', {'folder': str(tmp_path)}, expect_configs=c, expect_sha=SHA, step=0) == (None, None)


@pytest.mark.parametrize('what, says', [('no folder', 'not on this computer'), ('no sweep', 'did not finish'), ('no baselines', 'baselines'),
                                        ('other data', 'other data'), ('other grid', 'other network settings'), ('gap', 'sequence')])
def test_grow_plan_refuses_what_could_not_be_pooled(tmp_path, what, says):
    c = _cfgs()
    if what != 'no sweep':
        _sweep(tmp_path, 'tab_alloys', 'alloys', [11, 112, 314] if what == 'gap' else _seeds(11, 5), c, sha='old' if what == 'other data' else SHA)
    if what != 'no baselines':
        _baselines(tmp_path, 'alloys')
    entry = {'folder': str(tmp_path / 'gone')} if what == 'no folder' else {'folder': str(tmp_path)}
    expect = _cfgs(smoke=False) if what == 'other grid' else c
    g, why = N.tab_grow_plan('alloys', entry, expect_configs=expect, expect_sha=SHA)
    assert g is None and says in why


def test_growth_job_is_the_sweep_job_with_other_seeds():
    from gpu.pipeline.plan import build_plan
    for fam in ('alloys', 'concrete'):
        sweep = next(j for j in build_plan('standard', device='cuda', families=[fam], structure=False)['jobs'] if j['id'] == f'tab_{fam}')
        grow = N.tab_grow_job(fam, [516, 617, 718, 819, 920], device='cuda', smoke=False)
        a, b = list(sweep['argv']), list(grow['argv'])
        assert b[b.index('--seed') + 1] == '516' and b[b.index('--members') + 1] == '5'
        del b[b.index('--seed'):b.index('--seed') + 2]
        a[a.index('--tag') + 1] = 'grow'
        assert a == b                                                                       # same family, mode, grid file, device
        assert grow['id'] == f'tabgrow_{fam}_s516' and grow['family'] == fam and grow['est_minutes'] == sweep['est_minutes']
        assert {k: grow[k] for k in ('queue', 'group', 'expect', 'resumable', 'resume_glob')} == {k: sweep[k] for k in ('queue', 'group', 'expect', 'resumable', 'resume_glob')}


def test_expected_configs_are_what_the_trainer_records():
    from argparse import Namespace

    from gpu.pipeline.plan import tabular_grid
    from gpu.train_tabular import build_plan, normalized_config
    for fam, smoke in (('alloys', True), ('cleaning_tension', False)):
        grid = json.dumps(tabular_grid(fam, 'smoke' if smoke else 'standard'))
        configs, _, _ = build_plan(Namespace(family=fam, set=None, grid=grid, seed=11, members=5))
        assert [normalized_config(c) for c in configs] == N.expected_tab_configs(fam, smoke)


# ---- carrying, the plan, the registry ----------------------------------------------------------------------------------------------

def test_carry_takes_the_sweep_and_the_baselines_without_checkpoints(tmp_path):
    src, pipe = tmp_path / 'runs' / 'night1', tmp_path / 'runs' / 'night2'
    _sweep(src, 'tab_alloys', 'alloys', _seeds(11, 5), _cfgs())
    _baselines(src, 'alloys')
    (pipe / 'jobs').mkdir(parents=True)
    plan = {'carry': [{'target': 'tab:alloys', 'family': 'alloys', 'from': 'night1', 'jobs': ['tab_alloys', 'base_alloys']}]}
    assert N.carry_runs(pipe, plan, log=lambda m: None) == set()
    got = sorted(str(p.relative_to(pipe / 'jobs')).replace('\\', '/') for p in (pipe / 'jobs').rglob('*') if p.is_file())
    assert got == ['base_alloys/baselines.json', 'base_alloys/baselines_predictions.npz', 'base_alloys/carried.json',
                   'tab_alloys/alloys/20261210T000000Z_sweep/predictions.npz', 'tab_alloys/alloys/20261210T000000Z_sweep/result.json',
                   'tab_alloys/alloys/20261210T000000Z_sweep/run_config.json', 'tab_alloys/carried.json']
    assert A.tab_sweep(pipe, 'alloys')['seeds'] == _seeds(11, 5)


def test_the_analysis_takes_grown_families_and_keeps_them_out_of_the_crystal_list(tmp_path):
    plan = {'jobs': [{'id': 'tabgrow_polymers_s516', 'family': 'polymers'}],
            'carry': [{'target': 'tab:alloys', 'family': 'alloys', 'from': 'x', 'jobs': []}]}
    res = A.analyze_all(tmp_path, plan)
    assert [t['family'] for t in res['tabular']] == ['polymers', 'alloys'] and res['structure_system'] == []


def _registry_with(tmp_path, families, cap_minutes=None):
    """A registry in which the given families are current, each with a finished five-seed sweep and baselines in last night's folder."""
    from gpu.common import sha256_file
    from gpu.data import load
    r = N.load_recipes()
    old = tmp_path / 'runs' / '20261209T061700Z_nightly'
    jsha = sha256_file(DEFAULT_ZIP) if DEFAULT_ZIP.exists() else None
    T = 'bulk_modulus_kv'
    ks = N.task_keys(r, families, [T] if jsha else [], jsha)
    entries = {}
    for f in families:
        _sweep(old, f'tab_{f}', f, _seeds(11, 5), N.expected_tab_configs(f, False), sha=load(f).data_sha256)
        _baselines(old, f)
        entries[f'tab:{f}'] = {'key': ks[f'tab:{f}'], 'folder': str(old), 'recommended': r['tabular'][f]['recommended'], 'seeds': _seeds(11, 5)}
    if jsha:
        entries[f'crystal:{T}'] = {'key': ks[f'crystal:{T}'], 'folder': str(tmp_path / 'gone'), 'recommended': r['crystal'][T]['recommended']}
    reg = tmp_path / 'runs' / 'registry.json'
    reg.write_text(json.dumps({'tasks': entries}))
    return reg, old, T


def test_the_nightly_grows_unchanged_families_network_users_first(tmp_path):
    reg, old, T = _registry_with(tmp_path, ['alloys', 'polymers'])
    plan = N.build_nightly_plan(device='cuda', smoke=False, ram_gb=64, cpu_threads=1, registry_path=reg, families=['alloys', 'polymers'], targets=[T])
    assert [j['id'] for j in plan['jobs']] == ['tabgrow_polymers_s516', 'tabgrow_alloys_s516']   # polymers' recipe uses the network (blend)
    assert [c['target'] for c in plan['carry']] == ['tab:polymers', 'tab:alloys']
    assert all(c['from'] == old.name for c in plan['carry'])                                # by name: no local path in plan.json
    assert sorted(plan['grids']) == ['alloys', 'polymers'] and len(plan['grids']['alloys']) == 288
    n = plan['nightly']
    assert {'tab:alloys', 'tab:polymers'} <= set(n['retrain']) and not any(k.startswith('tab:') for k in n['skipped'])
    assert n['grow']['tab:alloys'] == {'carried_seeds': _seeds(11, 5), 'new_seeds': _seeds(516, 5), 'from_folder': old.name, 'refresh': None}
    assert sum('Growing tab:' in x for x in plan['notes']) == 2


def test_a_night_grows_only_as_many_families_as_its_minutes_allow(tmp_path, monkeypatch):
    reg, _, T = _registry_with(tmp_path, ['alloys', 'polymers'])
    monkeypatch.setattr(N, 'TAB_GROW_MINUTES', 1)
    plan = N.build_nightly_plan(device='cuda', smoke=False, ram_gb=64, cpu_threads=1, registry_path=reg, families=['alloys', 'polymers'], targets=[T])
    assert [j['id'] for j in plan['jobs']] == ['tabgrow_polymers_s516']                     # the first always fits
    assert plan['nightly']['tab_waiting'] == ['alloys'] and 'tab:alloys' in plan['nightly']['skipped']
    assert any('Not grown tonight' in x and 'tab:alloys' in x for x in plan['notes'])


def test_force_retrains_instead_of_growing(tmp_path):
    reg, _, T = _registry_with(tmp_path, ['alloys'])
    plan = N.build_nightly_plan(device='cuda', smoke=False, ram_gb=64, cpu_threads=1, registry_path=reg, families=['alloys'], targets=[T], force=True)
    assert 'tab_alloys' in [j['id'] for j in plan['jobs']] and not any(j['id'].startswith('tabgrow_') for j in plan['jobs'])
    assert not any(c.get('family') for c in plan.get('carry', []))


def test_the_shipped_nightly_grows_no_table_family(tmp_path, monkeypatch):
    # DEC-046: turning growth back on is a new decision, so this test is meant to be changed with it
    assert SHIPPED_GROW_SEEDS == 0
    monkeypatch.setattr(N, 'TAB_GROW_SEEDS', SHIPPED_GROW_SEEDS)
    reg, _, T = _registry_with(tmp_path, ['alloys', 'polymers'])
    plan = N.build_nightly_plan(device='cuda', smoke=False, ram_gb=64, cpu_threads=1, registry_path=reg, families=['alloys', 'polymers'], targets=[T])
    assert not any(j['id'].startswith(('tab_', 'tabgrow_', 'base_')) for j in plan['jobs'])
    assert not any(c.get('family') for c in plan.get('carry', []))
    n = plan['nightly']
    assert {'tab:alloys', 'tab:polymers'} <= set(n['skipped']) and not any(k.startswith('tab:') for k in n['retrain'])
    assert not n.get('tab_waiting') and not any('tab:' in k for k in n.get('grow', {}))
    assert not any('grow' in x.lower() and 'tab:' in x for x in plan['notes'])


def test_the_registry_takes_a_grown_family_only_with_every_seed(tmp_path):
    reg, old, T = _registry_with(tmp_path, ['alloys'])
    plan = N.build_nightly_plan(device='cuda', smoke=False, ram_gb=64, cpu_threads=1, registry_path=reg, families=['alloys'], targets=[T])
    pipe = tmp_path / 'runs' / '20261210T061700Z_nightly'
    (pipe / 'jobs').mkdir(parents=True)
    (pipe / 'state.json').write_text(json.dumps({'jobs': {'tabgrow_alloys_s516': {'status': 'done'}}}))
    t = {'family': 'alloys', 'status': 'ok', 'target': 'MPa', 'methods': {'trees': {'mae': 60.0}, 'network': {'mae': 63.0}}, 'fairness': {'blend': {'mae': 59.0}}}
    N.update_registry(pipe, plan, {'tabular': [{**t, 'seeds': _seeds(11, 7)}]})              # three of the new seeds are missing
    assert json.loads(reg.read_text())['tasks']['tab:alloys']['folder'] == str(old)          # last night's entry is kept
    N.update_registry(pipe, plan, {'tabular': [{**t, 'seeds': _seeds(11, 10)}]})
    e = json.loads(reg.read_text())['tasks']['tab:alloys']
    assert e['folder'] == str(pipe) and e['seeds'] == _seeds(11, 10) and e['mae'] == 60.0   # alloys' recipe recommends trees
    assert 'tab:alloys grew from 5 to 10 network seeds' in '\n'.join(N.registry_lines(plan, pipe)) and 'DEC-044' in '\n'.join(N.registry_lines(plan, pipe))


# ---- real training: seeds trained by a later run are the seeds one run would have trained ---------------------------------------

def test_two_runs_pool_to_exactly_the_ensemble_of_one_run(tmp_path):
    from gpu.pipeline.plan import tabular_grid
    grid = tmp_path / 'alloys.json'
    grid.write_text(json.dumps(tabular_grid('alloys', 'smoke')))

    def train(root, seed, members, tag):
        subprocess.run([sys.executable, '-m', 'gpu.train_tabular', '--family', 'alloys', '--mode', 'cv', '--device', 'cpu', '--members', str(members),
                        '--seed', str(seed), '--grid', str(grid), '--runs-root', str(root), '--tag', tag], cwd=str(REPO), check=True, capture_output=True)

    one, two = tmp_path / 'one', tmp_path / 'two'
    train(one / 'jobs' / 'tab_alloys', 11, 4, 'sweep')
    train(two / 'jobs' / 'tab_alloys', 11, 2, 'sweep')
    train(two / 'jobs' / 'tabgrow_alloys_s213', 213, 2, 'grow')
    a, b = A.tab_sweep(one, 'alloys'), A.tab_sweep(two, 'alloys')
    assert a['seeds'] == b['seeds'] == _seeds(11, 4)
    assert np.array_equal(a['P']['cv_val'], b['P']['cv_val'])                                 # bit-identical on the CPU
