"""Where does the surface-tension search error come from? A post-hoc look at the evolution run (DEC-038); it decides nothing.

SEARCH rows only: the evolution TEST groups are left out. Uses the out-of-fold predictions the search saved (evolved, random-search
and current-settings individuals, so the run folder gpu/runs/evolve_tabular/cleaning_tension_v1 must exist), plus out-of-fold trees
(histgb lr 0.05, 15 leaves, seed 11) on the same five folds. Prints tables and writes a JSON summary (refused if it exists).

    python -m gpu.evolve_tabular_hard_fold gpu/evolve_tabular_hard_fold_2026-12-10.json
"""
import csv
import json
import re
import sys
from collections import Counter
from pathlib import Path

import numpy as np
from sklearn.ensemble import HistGradientBoostingRegressor

import gpu.evolve_tabular as E

REPO = Path(__file__).resolve().parents[1]
OUT = sys.argv[1]
RUN = REPO / 'gpu/runs/evolve_tabular/cleaning_tension_v1'
D = E._data('cleaning_tension')
ds, test, folds = D['ds'], D['test'], D['folds']
Xs, ys, gs = D['Xs'], D['ys'], D['gs']
search_idx = np.where(~test)[0]

rows = list(csv.DictReader(open(REPO / 'domains/cleaning/work/cleaned/surfpro_clean.csv', encoding='utf-8')))
keep = [i for i, r in enumerate(rows) if r['AW_ST_CMC'] not in ('', None)]
assert len(keep) == len(ds.y) and np.allclose([float(rows[i]['AW_ST_CMC']) for i in keep], ds.y)
meta = [rows[keep[i]] for i in search_idx]
assert np.allclose([float(m['AW_ST_CMC']) for m in meta], ys)


def flags(smi):
    ions = re.findall(r'\[(Br|Cl|I|F)-\]', smi)
    no_ions = re.sub(r'\[[^\]]*\]', lambda m: '' if m.group(0) in ('[Br-]', '[Cl-]', '[I-]', '[F-]') else m.group(0), smi)
    n_f = len(re.findall(r'F(?![a-z])', no_ions.replace('[F-]', '')))
    return {'halide_counterion': bool(ions), 'covalent_F': n_f, 'Si': 'Si' in smi,
            'n_charged': len(re.findall(r'[+-]\]', smi))}


F = [flags(m['SMILES']) for m in meta]
types = np.array([m['Surfactant_Type'] for m in meta])
temp = np.array([float(m['temp_C_cmc']) if m['temp_C_cmc'] not in ('', None) else np.nan for m in meta])
ref = np.array([m['meas_ref_AW_ST_CMC'] for m in meta])
halide = np.array([f['halide_counterion'] for f in F])
fluor = np.array([f['covalent_F'] > 0 for f in F])
si = np.array([f['Si'] for f in F])

oof = {}
for name, iid in (('evolved', 'i_6bb5c53cae'), ('random_winner', 'i_1eed1ae269'), ('current', 'i_8712e56c22')):
    oof[name] = np.load(RUN / 'individuals' / f'{iid}.npz')['oof']
t = np.zeros(len(ys))
for k in range(5):
    tr, va = folds != k, folds == k
    m = HistGradientBoostingRegressor(learning_rate=0.05, max_leaf_nodes=15, max_iter=300, early_stopping=False, random_state=11)
    t[va] = m.fit(Xs[tr], ys[tr]).predict(Xs[va])
oof['trees'] = t
# predicting the training-fold mean
oof['mean'] = np.array([ys[folds != folds[i]].mean() for i in range(len(ys))])
err = {k: np.abs(v - ys) for k, v in oof.items()}
summary = {'n_search_rows': int(len(ys)), 'oof_mae': {k: float(v.mean()) for k, v in err.items()}}
print('OOF MAE (search rows):', {k: round(v, 3) for k, v in summary['oof_mae'].items()})

# per fold
pf = []
for k in range(5):
    m = folds == k
    pf.append({'fold': k, 'rows': int(m.sum()), 'groups': int(len(set(gs[m]))), 'y_mean': float(ys[m].mean()), 'y_sd': float(ys[m].std()),
               'mae': {n: float(e[m].mean()) for n, e in err.items()},
               'types': dict(Counter(types[m]).most_common()), 'halide_counterion': float(halide[m].mean()),
               'fluorinated': float(fluor[m].mean()), 'Si': float(si[m].mean()), 'temp_given': float(np.isfinite(temp[m]).mean())})
    print(f"fold {k}: rows {m.sum()} y {ys[m].mean():.1f}±{ys[m].std():.1f} MAE evolved {err['evolved'][m].mean():.2f} trees {err['trees'][m].mean():.2f} "
          f"mean {err['mean'][m].mean():.2f} | halide {halide[m].mean():.2f} F {fluor[m].mean():.2f} Si {si[m].mean():.2f} | {dict(Counter(types[m]).most_common(4))}")
summary['per_fold'] = pf

# groups of fold 0, by their share of the fold's error
m0 = folds == 0
gl = []
for g in sorted(set(gs[m0])):
    mg = gs == g
    gl.append({'group': int(g), 'rows': int(mg.sum()), 'refs': sorted(set(ref[mg])), 'y_mean': float(ys[mg].mean()),
               'y_range': [float(ys[mg].min()), float(ys[mg].max())], 'types': dict(Counter(types[mg])),
               'halide': float(halide[mg].mean()), 'fluorinated': float(fluor[mg].mean()), 'Si': float(si[mg].mean()),
               'err_sum': {n: float(e[mg].sum()) for n, e in err.items()}, 'mae': {n: float(e[mg].mean()) for n, e in err.items()},
               'bias_evolved': float((oof['evolved'][mg] - ys[mg]).mean()), 'bias_trees': float((oof['trees'][mg] - ys[mg]).mean())})
tot = err['evolved'][m0].sum()
gl.sort(key=lambda r: -r['err_sum']['evolved'])
print(f'\nfold 0 groups by share of the evolved error (fold total {tot:.0f}):')
for r in gl[:12]:
    print(f"  g{r['group']:>3} n={r['rows']:>3} share {r['err_sum']['evolved'] / tot:.2f} y {r['y_mean']:.1f} [{r['y_range'][0]:.0f}-{r['y_range'][1]:.0f}] "
          f"MAE ev {r['mae']['evolved']:.1f} tr {r['mae']['trees']:.1f} bias ev {r['bias_evolved']:+.1f} tr {r['bias_trees']:+.1f} "
          f"halide {r['halide']:.1f} F {r['fluorinated']:.1f} {r['types']} {r['refs'][0][:60]}")
summary['fold0_groups'] = gl

# all search rows: error by class and by value range
def table(label, keys, masks):
    out = []
    print(f'\n{label}:')
    for k, mm in zip(keys, masks):
        if mm.sum() == 0:
            continue
        out.append({'class': k, 'rows': int(mm.sum()), 'groups': int(len(set(gs[mm]))), 'y_mean': float(ys[mm].mean()),
                    'mae': {n: float(e[mm].mean()) for n, e in err.items()},
                    'bias_evolved': float((oof['evolved'][mm] - ys[mm]).mean()), 'bias_trees': float((oof['trees'][mm] - ys[mm]).mean())})
        r = out[-1]
        print(f"  {k:<28} n={r['rows']:>4} groups {r['groups']:>3} y {r['y_mean']:.1f} MAE ev {r['mae']['evolved']:.2f} tr {r['mae']['trees']:.2f} "
              f"mean {r['mae']['mean']:.2f} bias ev {r['bias_evolved']:+.2f} tr {r['bias_trees']:+.2f}")
    return out

ut = [k for k, _ in Counter(types).most_common()]
summary['by_type'] = table('by surfactant type', ut, [types == k for k in ut])
summary['by_flag'] = table('by structure flag', ['halide counterion', 'no halide counterion', 'fluorinated', 'siloxane (Si)', 'none of F/Si'],
                           [halide, ~halide, fluor, si, ~fluor & ~si])
bins = [(0, 30), (30, 40), (40, 50), (50, 80)]
summary['by_value'] = table('by measured value (mN/m)', [f'{a}-{b}' for a, b in bins], [(ys >= a) & (ys < b) for a, b in bins])
summary['by_temp'] = table('by CMC temperature', ['given', 'missing'], [np.isfinite(temp), ~np.isfinite(temp)])

# the group that carries most of fold 0's error: within-series trend, how far predictions follow it, error without it
top = gl[0]['group']
mt = gs == top
n_carbon = np.array([len(re.findall(r'C(?!l)|c', m['SMILES'])) for m in meta])
all_y = np.array([float(rows[i]['AW_ST_CMC']) for i in keep])
all_g = np.array([int(float(rows[i]['group_meas_AW_ST_CMC'])) for i in keep])
gmeans = {g: all_y[all_g == g].mean() for g in set(all_g)}
summary['dominant_group'] = {
    'group': int(top), 'refs': gl[0]['refs'], 'rows': int(mt.sum()), 'share_of_fold0_evolved_error': gl[0]['err_sum']['evolved'] / float(tot),
    'share_of_all_search_evolved_error': float(err['evolved'][mt].sum() / err['evolved'].sum()), 'share_of_search_rows': float(mt.mean()),
    'rows_above_50_in_family': int((all_y > 50).sum()), 'rows_above_50_in_group': int((ys[mt] > 50).sum()),
    'corr_value_vs_carbon_count_in_group': float(np.corrcoef(ys[mt], n_carbon[mt])[0, 1]),
    'corr_evolved_prediction_vs_value_in_group': float(np.corrcoef(oof['evolved'][mt], ys[mt])[0, 1]),
    'evolved_prediction_range': [float(oof['evolved'][mt].min()), float(oof['evolved'][mt].max())],
    'value_range': [float(ys[mt].min()), float(ys[mt].max())],
    'oof_mae_without_group': {n: float(e[~mt].mean()) for n, e in err.items()},
    'oof_mae_in_group': {n: float(e[mt].mean()) for n, e in err.items()},
}
summary['share_of_label_variance_between_reference_groups_all_rows'] = float(np.var([gmeans[g] for g in all_g]) / all_y.var())
print('\ndominant group:', {k: v for k, v in summary['dominant_group'].items() if not isinstance(v, dict)})
print('without it, OOF MAE:', {k: round(v, 3) for k, v in summary['dominant_group']['oof_mae_without_group'].items()})
print('share of label variance between reference groups (all 972 rows): %.2f' % summary['share_of_label_variance_between_reference_groups_all_rows'])

with open(OUT, 'x') as fh:
    json.dump(summary, fh, indent=1)
print('\nwrote', OUT)
