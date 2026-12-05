"""The crystal-structure network (CGCNN, gpu/structure/model.py) on Materials Project dielectric constants.

  python -m gpu.structure.fetch_mp_dielectric                     # once: the structures (about 1 minute)
  python -m gpu.structure.train_dielectric --epochs 150           # CPU is fine (about 1 hour on 4 cores); add --device cuda on the GPU

Why: the insulator page's network sees only averaged element properties, cell volume and crystal system (42 numbers), learns from
843 compounds, and ties with tree models (0.121 log10 on 213 held-out compounds). A large dielectric constant comes from the
structure (soft lattice vibrations), which those inputs cannot show. This run asks whether a network that sees the atoms and their
neighbours, trained on the 7,332 Materials Project dielectric records (about 8x the data), does clearly better.

Target: log10 of the polycrystalline total dielectric constant (e_total), DFPT-calculated (PBE), each record paired with the
structure of its own dielectric calculation (fetch_mp_dielectric.py checks the volumes agree). Values above 1000 are left out
and counted: they come from unstable lattice modes, not real compounds (the largest is 126,575).

Split, by reduced formula (no formula on two sides), from gpu/structure/dielectric_holdout.json (scripts/dielectric_holdout.mjs):
  test      every record whose formula is one of the insulator page's 193 held-out formulas, so the comparison is on the page's own
            test compounds (scored here with Materials Project's current values);
  backtest  every record whose formula the insulator designer can propose: never trained on, scored separately, so the designer's
            back-test stays independent;
  train/val the rest, sha256('dielectric-split-v1:' + formula) % 100 < 90 -> train, else validation (picks the best epoch).

The training itself is train_structure.main, unchanged (same model, loss, schedule, checkpoints, run folder). Afterwards this script
adds, in dielectric_summary.json in the run folder:
  - gradient-boosted trees on the page's 42 inputs (domains/insulators/prepare.py featurise), trained on the same training records
    with the page's tuned settings: more data but no structure; the gap between them and the CGCNN is what the structure adds;
  - the CGCNN, the trees, the ridge and mean baselines on the same test records (those the page's inputs can describe);
  - the high tail (true value above 30): median prediction / truth, as on the page;
  - the CGCNN on the backtest records;
  - test_rows.json, so scripts/dielectric_page_net.mjs can score the page's own network on exactly these records.
"""
import argparse
import hashlib
import importlib.util
import io
import json
import math
import sys
import zipfile
from pathlib import Path

import numpy as np

from gpu.common import CACHE, sha256_bytes, write_json_new
from gpu.structure import train_structure as ts
from gpu.structure.graph import build_graph, collate

ROOT = Path(__file__).resolve().parents[2]
HOLDOUT = Path(__file__).with_name('dielectric_holdout.json')
STRUCTURES = CACHE / 'mp_dielectric' / 'structures_2026-12-02.json.zip'
TARGET = 'mp_dielectric_total'
MAX_EPS = 1000.0
TREES = dict(n_estimators=600, max_depth=6, learning_rate=0.03, subsample=0.8, random_state=42)  # the insulator page's tuned trees


def load(path):
    with zipfile.ZipFile(path) as z:
        return json.loads(z.read(z.namelist()[0]))


def training_zip(recs):
    """The records train_structure.load_records reads: jid, atoms and the target, with the unphysical values left out."""
    keep = [{'jid': r['jid'], 'atoms': r['atoms'], TARGET: r['e_total']} for r in recs if r['e_total'] <= MAX_EPS]
    body = json.dumps(keep, separators=(',', ':')).encode()
    out = CACHE / 'mp_dielectric' / f'train_{sha256_bytes(body)[:16]}.json.zip'
    if not out.exists():
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, 'w', zipfile.ZIP_DEFLATED) as z:
            z.writestr(zipfile.ZipInfo('records.json', (2026, 1, 1, 0, 0, 0)), body)
        out.write_bytes(buf.getvalue())
    return out, len(recs) - len(keep)


def make_parts(hold):
    test, back = set(hold['test_formulas']), set(hold['backtest_formulas'])

    def part(formula):
        if formula in test:
            return 'test'
        if formula in back:
            return 'backtest'
        return 'train' if int(hashlib.sha256(f'dielectric-split-v1:{formula}'.encode()).hexdigest(), 16) % 100 < 90 else 'val'

    def parts_of(recs, mode='formula'):
        if mode != 'formula':
            sys.exit('train_dielectric.py splits by formula only')
        return np.array([part(r['formula']) for r in recs])
    return parts_of


def page_features():
    spec = importlib.util.spec_from_file_location('insulator_prepare', ROOT / 'domains' / 'insulators' / 'prepare.py')
    prep = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(prep)

    def feats(r):
        try:
            return prep.featurise({'formula': r['formula'], 'nsites': len(r['atoms']['elements']), 'volume': r['volume'],
                                   'space_group': r['space_group']})[0]
        except (KeyError, ValueError, AssertionError):
            return None  # an element outside the page's table
    return feats


def tail(p, y, above=math.log10(30)):
    m = y > above
    return {'rows': int(m.sum()), 'median_pred_over_true': float(np.median(10 ** (p[m] - y[m]))) if m.any() else None}


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--structures', default=str(STRUCTURES))
    ap.add_argument('--no-trees', action='store_true', help='skip the tree comparison')
    a, rest = ap.parse_known_args(argv)
    src = Path(a.structures)
    if not src.exists():
        sys.exit(f'{src} not found: run python -m gpu.structure.fetch_mp_dielectric first')
    raw = load(src)
    by_jid = {r['jid']: r for r in raw}
    data, unphysical = training_zip(raw)
    hold = json.loads(HOLDOUT.read_text())

    ts.TARGETS[TARGET] = {'transform': 'log10', 'unit': 'log10',
                          'label': 'log10(total dielectric constant, polycrystalline average), DFPT (PBE), Materials Project'}
    ts.SPLIT_RULES['formula'] = ('dielectric_holdout.json: the insulator page\'s held-out formulas -> test, the designer\'s formulas -> '
                                 'backtest (never trained on); else sha256(\'dielectric-split-v1:\' + reduced formula) % 100 < 90 -> train, else val')
    ts.parts_of = make_parts(hold)
    result, run = ts.main(['--data', str(data), '--target', TARGET, '--tag', 'dielectric', *rest])

    # Rebuild the records and split exactly as the run did.
    recs, _, _ = ts.load_records(argparse.Namespace(synthetic=0, data=str(data), target=TARGET, limit=result['config']['limit'], seed=0))
    parts = ts.parts_of(recs)
    y = np.array([r['y'] for r in recs])
    idx = {p: np.where(parts == p)[0] for p in ('train', 'val', 'test', 'backtest')}
    pred = np.load(run / 'predictions.npz')
    cg_test = dict(zip(pred['test_jid'].tolist(), pred['test_pred'].tolist()))

    import torch
    from gpu.structure.model import CGCNN
    cfg = result['config']
    model = CGCNN(cfg['atom_features'], cfg['conv'], cfg['hidden'], cfg['cutoff'], atom_input=cfg.get('atom_input', 'embedding'))
    model.load_state_dict(torch.load(run / 'best_model.pt', map_location='cpu', weights_only=False))
    model.eval()
    ym, ys = float(y[idx['train']].mean()), float(y[idx['train']].std() or 1.0)
    bt_graphs = [build_graph(recs[i]['atoms'], cfg['cutoff'], cfg['max_neighbors'], result['graphs']['neighbor_ties']) for i in idx['backtest']]
    bt_pred = []
    with torch.no_grad():
        for s in range(0, len(bt_graphs), 256):
            b = {k: (torch.as_tensor(v) if k != 'n_graphs' else v) for k, v in collate(bt_graphs[s:s + 256]).items()}
            bt_pred.append(model(b['Z'], b['src'], b['dst'], b['dist'].float(), b['batch'], b['n_graphs']).numpy() * ys + ym)
    bt_pred = np.concatenate(bt_pred) if bt_pred else np.zeros(0)

    summary = {'about': 'Comparison for the insulator family: see the docstring of gpu/structure/train_dielectric.py. Errors are in log10 of '
                        'the dielectric constant (0.121 = a typical miss of a factor 1.32).',
               'records': len(raw), 'left_out_above_1000': unphysical,
               'sizes': {p: int(len(v)) for p, v in idx.items()},
               'formulas': {p: len({recs[i]['formula'] for i in v}) for p, v in idx.items()},
               'cgcnn_all_test': result['cgcnn']['test'], 'cgcnn_best_epoch': result['cgcnn']['best_epoch_by_val'],
               'backtest_cgcnn': {**ts.metrics(bt_pred, y[idx['backtest']]), **tail(bt_pred, y[idx['backtest']])} if len(bt_pred) else None,
               'page_reference': {'page_network_test_mae_log10': 0.1211, 'page_trees_test_mae_log10': '0.112-0.117',
                                  'note': 'on the page\'s 213 rows with the 2017 values; the comparison below uses the same formulas with '
                                          'Materials Project\'s current values, so score the page network on test_rows.json for a like-for-like number'}}
    if not a.no_trees:
        from sklearn.ensemble import GradientBoostingRegressor
        feats = page_features()
        F = [feats(by_jid[r['jid']]) for r in recs]
        ok = np.array([f is not None for f in F])
        tr, te = idx['train'][ok[idx['train']]], idx['test'][ok[idx['test']]]
        X = np.array([f if f is not None else [0.0] * 42 for f in F])
        gb = GradientBoostingRegressor(**TREES).fit(X[tr], y[tr])
        p_gb = gb.predict(X[te])
        p_cg = np.array([cg_test[recs[i]['jid']] for i in te])
        yt = y[te]
        summary['same_test_rows'] = {
            'rows': int(len(te)), 'formulas': len({recs[i]['formula'] for i in te}),
            'left_out_no_page_inputs': {'train': int((~ok[idx['train']]).sum()), 'test': int((~ok[idx['test']]).sum())},
            'mean_of_training': ts.metrics(np.full(len(te), y[tr].mean()), yt),
            'trees_on_page_inputs_trained_here': {**ts.metrics(p_gb, yt), **tail(p_gb, yt), 'settings': TREES, 'train_rows': int(len(tr))},
            'cgcnn': {**ts.metrics(p_cg, yt), **tail(p_cg, yt)},
            'cgcnn_minus_trees_mae': float(np.abs(p_cg - yt).mean() - np.abs(p_gb - yt).mean()),
        }
        # Paired bootstrap over formulas: is the CGCNN's lead (or deficit) larger than the noise of which compounds are in the test set?
        groups = np.array([recs[i]['formula'] for i in te])
        uniq = np.unique(groups)
        d = np.abs(p_cg - yt) - np.abs(p_gb - yt)
        per = {g: d[groups == g] for g in uniq}
        rng = np.random.default_rng(42)
        boots = []
        for _ in range(2000):
            pick = rng.choice(uniq, len(uniq))
            boots.append(np.concatenate([per[g] for g in pick]).mean())
        summary['same_test_rows']['cgcnn_minus_trees_95ci'] = [float(np.percentile(boots, 2.5)), float(np.percentile(boots, 97.5))]
        write_json_new(run / 'test_rows.json', {'about': 'The test records of this run that the page\'s inputs can describe, for '
                                                          'scripts/dielectric_page_net.mjs: y is log10 of Materials Project\'s current value.',
                                                 'rows': [{'jid': recs[i]['jid'], 'formula': by_jid[recs[i]['jid']]['formula'],
                                                           'nsites': len(recs[i]['atoms']['elements']), 'volume': by_jid[recs[i]['jid']]['volume'],
                                                           'space_group': by_jid[recs[i]['jid']]['space_group'], 'y': float(y[i]),
                                                           'cgcnn': float(cg_test[recs[i]['jid']]), 'trees': float(p_gb[k])}
                                                          for k, i in enumerate(te)]})
    write_json_new(run / 'dielectric_summary.json', summary)
    print(json.dumps({k: summary[k] for k in ('sizes', 'cgcnn_all_test', 'backtest_cgcnn')}, indent=1))
    if 'same_test_rows' in summary:
        s = summary['same_test_rows']
        print(f"same {s['rows']} test rows: mean {s['mean_of_training']['mae']:.4f}  trees(42 page inputs) "
              f"{s['trees_on_page_inputs_trained_here']['mae']:.4f}  CGCNN {s['cgcnn']['mae']:.4f}  "
              f"difference {s['cgcnn_minus_trees_mae']:+.4f} (95% CI {s['cgcnn_minus_trees_95ci'][0]:+.4f} to {s['cgcnn_minus_trees_95ci'][1]:+.4f})")
    return summary, run


if __name__ == '__main__':
    main()
