"""One-off A/B tests that decide whether a family's nightly training should change, by a rule fixed before the run (run_pipeline --ab).

  python -m gpu.run_pipeline --ab insulators_mp --device cuda          the run: both families' network sweeps and tree baselines
  python -m gpu.pipeline.ab --pipeline <folder>                         (re)write AB_RESULT.md and ab_result.json from a finished run

insulators_mp (DEC-032): the insulator family as the nightly trains it, against the same family plus the 5,697 Materials Project
records. The rule, fixed 2026-12-02 before this run: the RECOMMENDED model (gpu/recipes.json: the blend, half the network average and
half the trees, each chosen on the other folds exactly as the nightly report chooses them) is scored on the 843 ORIGINAL training rows,
with the original folds, in both runs. Adopt the records (load_insulators(extra=True) in the nightly) unless the blend with them is
clearly worse: the whole 95% interval of the difference, bootstrapped over the original rows' formula groups, above 0. The network
average and the trees are reported beside it and decide nothing.
"""
import argparse
import json
import sys
from pathlib import Path

import numpy as np

TESTS = {
    'insulators_mp': {'base': 'insulators', 'arm': 'insulators_mp', 'decision': 'DEC-032', 'model': 'blend',
                      'adopt': 'load_insulators(extra=True) for the nightly insulator family',
                      'rule': 'adopt unless the blend is clearly worse on the original rows (whole 95% interval above 0)'},
}


def oof_models(pipe, family):
    """Out-of-fold predictions of the nightly's three table-family models: {'network average', 'trees', 'blend'}, and the dataset.
    Chosen as analyze_tabular chooses them: the network setting and the tree model per fold from the other folds (cross-fitted)."""
    from gpu.data import load
    from gpu.pipeline.analyze import _first, crossfit, tab_sweep
    sw = tab_sweep(pipe, family)   # the sweep with any seeds added later (DEC-044), as the nightly's analysis pools them
    base = _first(pipe, f'base_{family}', 'baselines.json')
    if sw is None or base is None:
        raise FileNotFoundError(f'{family}: ' + ('the network sweep' if sw is None else 'the baselines') + ' did not finish')
    ds = load(family)
    res, bj = sw['result'], json.loads(base.read_text())
    if res['data']['data_sha256'] != ds.data_sha256 or bj['data_sha256'] != ds.data_sha256:
        raise ValueError(f'{family}: the sweep, the baselines and the current data files disagree (data hashes differ)')
    P = sw['P']
    B = np.load(base.with_name('baselines_predictions.npz'))
    names, groups_of = bj['model_names'], bj['groups']
    net, _ = crossfit(P['cv_val'].mean(axis=1), ds.y, ds.folds)
    trees, _ = crossfit(B['oof'][[i for i, n in enumerate(names) if groups_of[n] == 'trees']], ds.y, ds.folds)
    return ds, {'network average': net, 'trees': trees, 'blend': 0.5 * (net + trees)}


def compare(y, groups, base_pred, arm_pred):
    """MAE(arm) - MAE(base) on the same rows, 95% bootstrap over groups. Negative favours the arm."""
    from gpu.structure.compare_structure import _paired
    d, lo, hi, share = _paired(np.abs(arm_pred - y), np.abs(base_pred - y), np.array([str(g) for g in groups], dtype=object))
    v = 'clearly better with the new rows' if hi < 0 else 'clearly worse with the new rows' if lo > 0 else 'no clear difference'
    return {'base_mae': float(np.abs(base_pred - y).mean()), 'arm_mae': float(np.abs(arm_pred - y).mean()), 'diff': d, 'ci95': [lo, hi],
            'share_groups_better_with_new_rows': share, 'verdict': v}


def run_test(pipe, name):
    t = TESTS[name]
    ds_b, mb = oof_models(pipe, t['base'])
    ds_a, ma = oof_models(pipe, t['arm'])
    n = len(ds_b.y)
    orig = ds_a.subsets['original']
    assert orig.sum() == n and orig[:n].all(), 'the arm must start with the base rows'
    assert np.array_equal(ds_a.X[:n], ds_b.X) and np.array_equal(ds_a.y[:n], ds_b.y) and np.array_equal(ds_a.folds[:n], ds_b.folds)
    rows = {m: compare(ds_b.y, ds_b.groups, mb[m], ma[m][:n]) for m in ('blend', 'network average', 'trees')}
    decided = rows[t['model']]
    adopt = decided['ci95'][0] <= 0
    new = ~orig
    coverage = {m: float(np.abs(ma[m][new] - ds_a.y[new]).mean()) for m in ma}
    return {'test': name, 'pipeline': str(Path(pipe).name), 'decision_row': t['decision'], 'rule': t['rule'], 'model': t['model'],
            'original_rows': int(n), 'added_rows': int(new.sum()), 'on_original_rows': rows,
            'added_rows_mae_with_them_in_training': coverage,
            'outcome': ('ADOPT: ' + t['adopt']) if adopt else 'DO NOT ADOPT: keep the nightly as it is'}


def write(pipe, name):
    out = run_test(pipe, name)
    pipe = Path(pipe)
    (pipe / 'ab_result.json').write_text(json.dumps(out, indent=1))
    f = lambda x: f'{x:.4f}'   # noqa: E731
    plan = json.loads((pipe / 'plan.json').read_text()) if (pipe / 'plan.json').exists() else {}
    smoke = str(plan.get('profile', '')).endswith('smoke')
    out['rehearsal'] = smoke
    if smoke:
        out['outcome'] = 'REHEARSAL ONLY (smoke settings): ' + out['outcome'] + ' -- these numbers decide nothing'
        (pipe / 'ab_result.json').write_text(json.dumps(out, indent=1))
    L = [f'# A/B test {name} ({out["decision_row"]}): {out["outcome"]}', '',
         f'Rule, fixed before the run: {out["rule"]}. Scored on the {out["original_rows"]} original training rows with their original folds; '
         f'{out["added_rows"]} rows added in the second run.', '',
         '| Model | Without the new rows (MAE) | With them (MAE) | Difference | 95% interval | Verdict |', '| --- | --- | --- | --- | --- | --- |']
    for m, r in out['on_original_rows'].items():
        mark = ' (decides)' if m == out['model'] else ''
        L.append(f'| {m}{mark} | {f(r["base_mae"])} | {f(r["arm_mae"])} | {r["diff"]:+.4f} | [{r["ci95"][0]:+.4f}, {r["ci95"][1]:+.4f}] | {r["verdict"]} |')
    L += ['', 'On the added rows themselves (other folds), MAE: ' + ', '.join(f'{m} {f(v)}' for m, v in out['added_rows_mae_with_them_in_training'].items()) + '.', '']
    (pipe / 'AB_RESULT.md').write_text('\n'.join(L))
    return out, pipe / 'AB_RESULT.md'


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--pipeline', required=True, help='the run folder (a name under gpu/runs/pipeline/, or a path)')
    ap.add_argument('--test', default=None, choices=sorted(TESTS), help='default: the one recorded in the folder\'s plan')
    a = ap.parse_args(argv)
    pipe = Path(a.pipeline)
    if not pipe.exists():
        pipe = Path(__file__).resolve().parents[1] / 'runs' / 'pipeline' / a.pipeline
    name = a.test or json.loads((pipe / 'plan.json').read_text())['oneoff']['test']
    out, path = write(pipe, name)
    print(path.read_text())
    return 0


if __name__ == '__main__':
    sys.exit(main())
