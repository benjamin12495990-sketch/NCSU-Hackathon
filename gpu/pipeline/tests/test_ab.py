"""One-off A/B tests (gpu/pipeline/ab.py, run_pipeline --ab): the verdict rule, and a one-off folder never counting as the main run.

  python3 -m pytest gpu/pipeline/tests/test_ab.py -q
"""
import json

import numpy as np

from gpu.pipeline.ab import TESTS, compare
from gpu.run_pipeline import find_pipeline, run


def test_compare_verdicts():
    rng = np.random.default_rng(0)
    y = rng.normal(size=600)
    groups = np.repeat(np.arange(200), 3)
    base = y + rng.normal(scale=0.5, size=600)
    better = y + rng.normal(scale=0.2, size=600)
    worse = y + rng.normal(scale=1.0, size=600)
    assert compare(y, groups, base, better)['verdict'] == 'clearly better with the new rows'
    w = compare(y, groups, base, worse)
    assert w['verdict'] == 'clearly worse with the new rows' and w['ci95'][0] > 0
    assert compare(y, groups, base, base)['verdict'] == 'no clear difference'


def test_a_one_off_folder_is_never_the_main_run(tmp_path):
    for name, plan in (('20261201T000000Z_overnight', {'profile': 'standard'}),
                       ('20261202T000000Z_ab_insulators_mp', {'profile': 'standard', 'oneoff': {'kind': 'ab', 'test': 'insulators_mp'}})):
        d = tmp_path / name
        d.mkdir()
        (d / 'plan.json').write_text(json.dumps(plan))
        (d / 'state.json').write_text('{}')
    assert find_pipeline(tmp_path, smoke=False).name == '20261201T000000Z_overnight'


def test_the_ab_plan_trains_both_families_and_nothing_else(capsys):
    assert run(['--ab', 'insulators_mp', '--device', 'cpu', '--dry-run']) == 0
    out = capsys.readouterr().out
    t = TESTS['insulators_mp']
    for jid in (f'tab_{t["base"]}', f'tab_{t["arm"]}', f'base_{t["base"]}', f'base_{t["arm"]}'):
        assert jid in out
    assert 'struct_' not in out and 'One-off A/B test insulators_mp' in out


def test_ab_refuses_other_profiles():
    assert run(['--ab', 'insulators_mp', '--profile', 'nightly', '--dry-run']) == 4
