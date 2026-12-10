"""Pre-registered trial: the evolved surface-tension network settings (DEC-038), trained the way the nightly trains, against what the
nightly ships for that family. The rule is in gpu/README.md ("Evolved settings on the nightly's folds"); the one below is the same.

  python -m gpu.trial_evolved_tension run                 # trains; writes gpu/runs/trials/cleaning_tension/<UTC time>_evolved/
  python -m gpu.trial_evolved_tension score --run gpu/runs/trials/cleaning_tension/<that folder> \
      --out gpu/trial_evolved_tension_2026-12-10.json

What is trained: gpu.train_tabular in cv mode on cleaning_tension (the family's GroupKFold(5) folds over measurement-reference
groups, as in the nightly), 5 seeds 11 + 101 i (the nightly's members), with the evolution winner's settings read from
gpu/evolve_tabular_result_2026-12-10.json: 256x128, lr 0.008, decay 0.001, huber loss, 100 epochs, batch 16, input clip 3, and
features=no_fingerprint (the 481 fingerprint counts left out; 189 inputs). The prediction is the average of the 5 seeds.

What it is compared with: the nightly's own out-of-fold predictions in public/pipeline/tab_cleaning_tension.json (trained
2026-11-27, same data): its network (a sweep of 288 settings, the setting for each fold chosen on the other folds only), its trees
(likewise cross-fitted) and its blend (half each). The export rounds predictions to 0.01 mN/m.

Rule (fixed before the run):
  primary   MAE(evolved) - MAE(nightly network) on the rows of the 50 TEST groups of DEC-038 (sha256('evolve-tabular-v1:
            cleaning_tension:<group>') % 100 < 25; 236 rows that played no part in choosing the settings). Paired bootstrap over
            groups with the nightly's own function (gpu.structure.compare_structure._paired: 2,000 resamples, seed 909).
            Passes only if the whole 95% interval is below 0 AND the same difference on all 972 rows is at most 0.
  if pass   a separate reviewed commit makes the nightly train these settings as this family's network instead of its sweep.
  if fail   nothing changes; the settings stay a candidate until data the search has not seen exists (new sources, a pilot batch).
  never     the recommended model (trees) is not decided here. The TEST groups already compared the evolved network with the trees once
            (DEC-038), and the other 726 rows chose the settings, so no line against the trees here is a clean test.
  reported, deciding nothing: on TEST rows and on all rows, evolved vs trees, the blend with the evolved network vs trees and vs the
            nightly blend; per-fold MAE; each seed alone; the 90% cross-conformal half-width and coverage. All-row lines are optimistic
            for the evolved settings: 726 of the 972 rows were the rows the search ranked settings on.
"""
import argparse
import hashlib
import json
import sys
from pathlib import Path

import numpy as np

from gpu.common import REPO, RUNS, git_info, now_iso, write_json_new

FAMILY = 'cleaning_tension'
EVOLVE_RESULT = REPO / 'gpu' / 'evolve_tabular_result_2026-12-10.json'
EXPORT = REPO / 'public' / 'pipeline' / f'tab_{FAMILY}.json'
MEMBERS, SEED = 5, 11
EXPECTED_GENES = {'hidden': '256x128', 'lr': 0.008, 'decay': 0.001, 'loss': 'huber', 'epochs': 100, 'batch': 16, 'inputClip': 3,
                  'log1pAuto': False, 'features': 'no_fingerprint'}
TEST_ROWS, TEST_GROUPS = 236, 50


def evolved_settings():
    """--set arguments for gpu.train_tabular, from the committed evolution result (checked against the settings named in DEC-038)."""
    g = json.loads(EVOLVE_RESULT.read_text())['models']['evolved']['genes']
    assert g == EXPECTED_GENES, f'the evolution result does not hold the DEC-038 settings: {g}'
    hidden = [int(h) for h in g['hidden'].split('x')]
    sets = {'hidden': json.dumps(hidden), 'lr': g['lr'], 'decay': g['decay'], 'loss': g['loss'], 'epochs': g['epochs'], 'batch': g['batch'],
            'inputClip': g['inputClip'], 'log1pAuto': json.dumps(g['log1pAuto']), 'features': g['features']}
    return [x for k, v in sets.items() for x in ('--set', f'{k}={v}')]


def run(device):
    from gpu.train_tabular import main
    argv = ['--family', FAMILY, '--mode', 'cv', '--device', device, '--members', str(MEMBERS), '--seed', str(SEED), *evolved_settings(),
            '--runs-root', str(RUNS / 'trials'), '--tag', 'evolved', '--checkpoint-every', '25']
    _, folder = main(argv)
    print(f'next: python -m gpu.trial_evolved_tension score --run {folder.relative_to(REPO).as_posix()} --out gpu/trial_evolved_tension_<date>.json')


def aligned_export(ds):
    """The nightly's predictions in the loader's row order (checked by SMILES, group and label)."""
    ex = json.loads(EXPORT.read_text())
    by = {r['label']['smiles']: r for r in ex['rows']}
    smiles = [lab['smiles'] for lab in ds.labels]
    assert len(by) == len(smiles) == ex['rows_total'] == len(ds.y), 'the export and the data have different rows'
    er = [by[s] for s in smiles]
    assert all(str(r['group']) == str(g) for r, g in zip(er, ds.groups)), 'groups differ between the export and the data'
    assert np.allclose([r['y'] for r in er], ds.y, rtol=0, atol=6e-4), 'labels differ between the export and the data'
    return ex, {m: np.array([r[m] for r in er], float) for m in ('network', 'trees', 'blend')}


def score(run_dir, out):
    from gpu.data import load
    from gpu.evolve_tabular import test_mask
    from gpu.pipeline.analyze import conformal_cv, verdict
    from gpu.structure.compare_structure import _paired
    run_dir = Path(run_dir).resolve()
    res = json.loads((run_dir / 'result.json').read_text())
    ds = load(FAMILY)
    assert res['data']['data_sha256'] == ds.data_sha256, 'the run was made on other data'
    cfg = res['configs']
    assert len(cfg) == 1 and cfg[0]['features'] == 'no_fingerprint' and cfg[0]['hidden'] == [256, 128] and res['seeds'] == [SEED + 101 * i for i in range(MEMBERS)]
    P = np.load(run_dir / 'predictions.npz')['cv_val'][0]          # [seeds, rows]
    assert np.isfinite(P).all()
    evolved = P.mean(0)
    ex, nightly = aligned_export(ds)
    y, folds = ds.y, np.asarray(ds.folds)
    grp = np.array([str(g) for g in ds.groups], dtype=object)
    test = test_mask(list(grp), FAMILY)
    assert int(test.sum()) == TEST_ROWS and len(set(grp[test])) == TEST_GROUPS, 'the TEST groups are not the ones of DEC-038'
    blend_e = 0.5 * (evolved + nightly['trees'])
    preds = {'evolved': evolved, 'nightly network': nightly['network'], 'trees': nightly['trees'], 'nightly blend': nightly['blend'],
             'blend with evolved': blend_e, 'training mean (per fold)': None}
    mean_pred = np.empty(len(y))
    for f in np.unique(folds):
        mean_pred[folds == f] = y[folds != f].mean()
    preds['training mean (per fold)'] = mean_pred

    def line(a, b, rows):
        d, lo, hi, share = _paired(np.abs(preds[a][rows] - y[rows]), np.abs(preds[b][rows] - y[rows]), grp[rows])
        return {'diff': d, 'ci95': [lo, hi], 'share_groups_first_better': share, 'verdict': verdict(lo, hi)}

    subsets = {'test_groups': test, 'all_rows': np.ones(len(y), bool), 'search_groups': ~test}
    out_d = {name: {'rows': int(m.sum()), 'groups': int(len(set(grp[m]))),
                    'mae': {k: float(np.abs(p[m] - y[m]).mean()) for k, p in preds.items()}} for name, m in subsets.items()}
    for name in ('test_groups', 'all_rows'):
        m = subsets[name]
        out_d[name]['lines'] = {
            'evolved - nightly network': line('evolved', 'nightly network', m),
            'evolved - trees': line('evolved', 'trees', m),
            'blend with evolved - trees': line('blend with evolved', 'trees', m),
            'blend with evolved - nightly blend': line('blend with evolved', 'nightly blend', m),
        }
    prim, guard = out_d['test_groups']['lines']['evolved - nightly network'], out_d['all_rows']['lines']['evolved - nightly network']
    passed = prim['ci95'][1] < 0 and guard['diff'] <= 0
    result = {
        'about': 'Pre-registered trial of the DEC-038 evolved settings on the nightly\'s folds (gpu/README.md, "Evolved settings on the '
                 'nightly\'s folds"; gpu/trial_evolved_tension.py).',
        'family': FAMILY, 'scored': now_iso(), 'git_at_scoring': git_info(),
        'rule': {'primary': 'MAE(evolved) - MAE(nightly network) on the 236 rows of the 50 TEST groups of DEC-038; whole 95% interval '
                            'below 0 (paired group bootstrap, 2,000 resamples, seed 909), and the same difference on all 972 rows at most 0',
                 'recommended_model': 'not decided by this trial'},
        'primary': prim, 'all_rows_guard': guard, 'verdict': 'adopt the evolved settings as the network recipe' if passed else 'no change',
        'subsets': out_d,
        'per_fold_mae': {k: [float(np.abs(preds[k][folds == f] - y[folds == f]).mean()) for f in np.unique(folds)]
                         for k in ('evolved', 'nightly network', 'trees')},
        'single_seed_mae': {'all_rows': [float(np.abs(P[s] - y).mean()) for s in range(len(P))],
                            'test_groups': [float(np.abs(P[s][test] - y[test]).mean()) for s in range(len(P))]},
        'interval90_cross_conformal': {'evolved': conformal_cv(evolved - y, folds)['0.90'], 'nightly (export)': ex['interval90']},
        'run': {'folder': run_dir.relative_to(REPO).as_posix() if run_dir.is_relative_to(REPO) else run_dir.name,
                'device': res['device'], 'wall_seconds': res['wall_seconds'], 'train_git': res['git'], 'config': cfg[0], 'seeds': res['seeds'],
                'predictions_sha256': hashlib.sha256((run_dir / 'predictions.npz').read_bytes()).hexdigest()},
        'inputs': {'export': EXPORT.relative_to(REPO).as_posix(), 'export_trained': ex.get('trained'), 'export_generated': ex.get('generated'),
                   'export_sha256': hashlib.sha256(EXPORT.read_bytes()).hexdigest(), 'data_sha256': ds.data_sha256},
    }
    write_json_new(Path(out), result)
    t = out_d['test_groups']['mae']
    print(f"TEST groups ({TEST_ROWS} rows, {TEST_GROUPS} groups): evolved {t['evolved']:.3f}, nightly network {t['nightly network']:.3f}, "
          f"trees {t['trees']:.3f} mN/m")
    print(f"primary: evolved - nightly network {prim['diff']:+.3f} (95% {prim['ci95'][0]:+.3f} to {prim['ci95'][1]:+.3f}); "
          f"all rows {guard['diff']:+.3f} -> {result['verdict']}")
    return result


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest='cmd', required=True)
    r = sub.add_parser('run')
    r.add_argument('--device', default='auto')
    s = sub.add_parser('score')
    s.add_argument('--run', required=True)
    s.add_argument('--out', required=True, help='new JSON path (refused if it exists)')
    a = ap.parse_args(argv)
    if a.cmd == 'run':
        run(a.device)
    else:
        score(a.run, a.out)


if __name__ == '__main__':
    sys.exit(main())
