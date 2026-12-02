#!/usr/bin/env python3
"""Choose the homopolymers from PolyMetriX (non-PoLyInfo rows) and OpenPoly that may join the polymer family as extra TRAINING rows,
and compute their model inputs exactly as domains/polymers/work/prepare.py computes them (DEC-030).

  python3 domains/polymers/select_homopolymers.py            writes work/data/homopolymers_added.json
  python3 domains/polymers/select_homopolymers.py --check    exits 1 if the committed file differs from what this script makes

Sources (trimmed copies in work/data/homopolymers/, see the README there):
  A. PolyMetriX curated Tg, Kunchapu and Jablonka 2025, https://doi.org/10.5281/zenodo.15210035, CC BY 4.0. Only the 197 rows whose
     source is not GREA: the GREA rows trace to PoLyInfo, whose terms forbid redistribution, so they are held for rights.
  B. OpenPoly benchmark, Wang et al. 2025, https://github.com/WangGroupFDU/Openpoly_benchmark (commit ccaa669), MIT licence. Each Tg is
     the source's mean over the reports it found, not a single measurement.

The rule, written before any model was scored with these rows. A structure is kept only if all of these hold:
  1. its repeat unit parses, has exactly two polymerisation points and closes into a ring; its Tg is a number between 150 and 800 K;
     a PolyMetriX row marked 'red' (its reports disagree) is left out;
  2. its system (the unit paired with itself) is NOT already in our polymer data, train or test, nor among the PAEK rows (DEC-029).
     Two units are the same when they close into the same ring of 1 or 2 copies, as in select_paek.py;
  3. one value per structure: OpenPoly names that are the same structure are averaged (each is already a mean); a structure in both
     sources keeps the PolyMetriX value, which names its source paper set.
The model inputs reuse prepare.py's functions through select_paek.py, which first checks that they reproduce every original training row
of public/model/polymers/nn_data.json exactly. A new homopolymer has no other system holding its unit, so its Fox inputs fall back to
the training mean, as prepare.py does for any homopolymer without one.
The file also records, as a quality check only, how far each source's values lie from ours on the structures we already have.
"""
import argparse
import csv
import importlib.util
import json
import sys
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
WORK = HERE / 'work'
DATA = WORK / 'data' / 'homopolymers'
PMX = DATA / 'polymetrix_nongrea_tg.csv'
OPENPOLY = DATA / 'openpoly_tg.csv'
PAEK = WORK / 'data' / 'paek_added.json'
OUT = WORK / 'data' / 'homopolymers_added.json'
NN = HERE.parents[1] / 'public' / 'model' / 'polymers' / 'nn_data.json'
TG_RANGE_K = (150.0, 800.0)


def _paek_module():
    spec = importlib.util.spec_from_file_location('select_paek', HERE / 'select_paek.py')
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def build():
    from rdkit import RDLogger
    RDLogger.DisableLog('rdApp.*')
    sp = _paek_module()
    ns = sp.load_prepare()
    nn = json.loads(NN.read_text())
    feats = nn['features']
    use_fp = feats == ns['NAMES'] + ns['FPN']
    assert use_fp or feats == ns['NAMES'], 'nn_data.json features are not prepare.py\'s'
    rows = json.loads((WORK / 'rows.json').read_text())
    train_idx = json.loads((WORK / 'splits.json').read_text())['main_seed42']['train_idx']
    paek = json.loads(PAEK.read_text())

    # 0. The reused functions must reproduce every original training row exactly.
    lookup = {}
    for i in train_idx:
        if rows[i]['pure'] is not None:
            lookup.setdefault(rows[i]['pure'], []).append((int(rows[i]['g']), float(rows[i]['tg'])))
    fill = float(np.mean([rows[i]['tg'] for i in train_idx]))
    for k, i in enumerate(train_idx):
        r = rows[i]
        assert sp.featurize(ns, r['a'], r['b'], r['xa'], r['g'], lookup, fill, use_fp) == nn['train']['X'][k], f'row {i} differs'

    # Units we already have (ours and PAEK's), by ring form, so another spelling of one of them maps to the spelling we use.
    by_form = {}
    for u in sorted({u for r in rows for u in (r['a'], r['b'])} | {u for r in paek['rows'] for u in (r['a'], r['b'])}):
        for f in sp.ring_forms(u):
            by_form.setdefault(f, u)
    ours_tg = {}
    for r in rows:
        if r['a'] == r['b']:
            ours_tg.setdefault(r['a'], []).append(float(r['tg']))
    taken = {tuple(sorted((r['a'], r['b']))) for r in rows} | {(r['a'], r['b']) for r in paek['rows']}

    counts = {}
    def drop(reason):
        counts[reason] = counts.get(reason, 0) + 1

    def unit_key(smiles):
        """(key, canonical) for a repeat unit, or None when it cannot be read: key is our own spelling for a unit we already have."""
        c = ns['canon'](smiles)
        forms = sp.ring_forms(c) if c is not None else set()
        if not forms:
            return None
        hit = sorted({by_form[f] for f in forms if f in by_form})
        if hit:
            return hit[0], c
        for f in forms:
            by_form.setdefault(f, c)
        return by_form[sorted(forms)[0]], c

    found = {}          # key -> {'source', 'tg', ...}, PolyMetriX first
    agree = {'polymetrix': [], 'openpoly': []}   # |their Tg - our Tg| on structures we already have (quality check only)
    with open(PMX, newline='', encoding='utf-8') as f:
        pmx = list(csv.DictReader(f))
    counts['polymetrix_rows'] = len(pmx)
    for r in pmx:
        if r['meta.reliability'] == 'red':
            drop('1 PolyMetriX reports disagree (red)')
            continue
        try:
            tg = float(r['labels.Exp_Tg(K)'])
        except ValueError:
            drop('1 unreadable unit or Tg')
            continue
        uk = unit_key(r['PSMILES'])
        if uk is None or not (TG_RANGE_K[0] <= tg <= TG_RANGE_K[1]):
            drop('1 unreadable unit or Tg')
            continue
        key = uk[0]
        if (key, key) in taken:
            drop('2 PolyMetriX structure already ours')
            if key in ours_tg:
                agree['polymetrix'].append(abs(tg - float(np.mean(ours_tg[key]))))
            continue
        if key in found:
            drop('3 PolyMetriX repeat')
            continue
        found[key] = {'source': 'PolyMetriX', 'paper_set': r['meta.source'], 'tg': tg, 'n_reports': int(r['meta.num_of_points']),
                      'name': '', 'smiles_in_source': r['PSMILES']}

    with open(OPENPOLY, newline='', encoding='utf-8') as f:
        op = list(csv.DictReader(f))
    counts['openpoly_rows'] = len(op)
    op_groups = {}
    for r in op:
        try:
            tg = float(r['Tg (K)'])
        except ValueError:
            drop('1 unreadable unit or Tg')
            continue
        uk = unit_key(r['PSMILES'])
        if uk is None or not (TG_RANGE_K[0] <= tg <= TG_RANGE_K[1]):
            drop('1 unreadable unit or Tg')
            continue
        op_groups.setdefault(uk[0], []).append((r['Name'], tg, r['PSMILES']))
    for key, items in op_groups.items():
        tg = float(np.mean([t for _, t, _ in items]))
        if len(items) > 1:
            counts['3 OpenPoly names merged into one structure'] = counts.get('3 OpenPoly names merged into one structure', 0) + len(items) - 1
        if (key, key) in taken:
            drop('2 OpenPoly structure already ours')
            if key in ours_tg:
                agree['openpoly'].append(abs(tg - float(np.mean(ours_tg[key]))))
            continue
        if key in found:
            drop('3 OpenPoly structure also in PolyMetriX (PolyMetriX kept)')
            found[key].setdefault('openpoly_tg', round(tg, 2))
            continue
        found[key] = {'source': 'OpenPoly', 'paper_set': 'OpenPoly literature mean', 'tg': round(tg, 4), 'n_reports': None,
                      'name': ' / '.join(n for n, _, _ in items), 'smiles_in_source': items[0][2]}

    kept = []
    g0 = max([int(r['g']) for r in rows] + [int(r['g']) for r in paek['rows']]) + 1
    for i, (key, v) in enumerate(found.items()):
        kept.append({'id': f'homo-{i + 1:03d}', 'kind': 'homopolymer', 'a': key, 'b': key, 'xa': 1.0, 'g': g0 + i, **v})
    # Fox inputs: homopolymer Tg values from our training rows, the PAEK homopolymers and these rows, never the row's own system.
    lookup_new = {u: list(v) for u, v in lookup.items()}
    for r in paek['rows']:
        if r['kind'] == 'homopolymer':
            lookup_new.setdefault(r['a'], []).append((int(r['g']), float(r['tg'])))
    for k in kept:
        lookup_new.setdefault(k['a'], []).append((k['g'], k['tg']))
    for k in kept:
        k['X'] = sp.featurize(ns, k['a'], k['b'], k['xa'], k['g'], lookup_new, fill, use_fp)
    counts['kept'] = len(kept)
    counts['kept_polymetrix'] = sum(k['source'] == 'PolyMetriX' for k in kept)
    counts['kept_openpoly'] = sum(k['source'] == 'OpenPoly' for k in kept)
    both = [k for k in found.values() if 'openpoly_tg' in k]

    def stats(d):
        return {'n': len(d), 'median_abs_diff_K': round(float(np.median(d)), 2) if d else None,
                'over_20K': int(sum(x > 20 for x in d))}
    return {'source': ('PolyMetriX curated Tg (Kunchapu and Jablonka 2025), doi:10.5281/zenodo.15210035, CC BY 4.0, non-GREA rows only; '
                       'OpenPoly benchmark (Wang et al. 2025), github.com/WangGroupFDU/Openpoly_benchmark at ccaa669, MIT'),
            'rule': 'domains/polymers/select_homopolymers.py (DEC-030)', 'features': feats, 'counts': counts,
            'checks': {'original_training_rows_reproduced': len(train_idx),
                       'against_our_values_polymetrix': stats(agree['polymetrix']),
                       'against_our_values_openpoly': stats(agree['openpoly']),
                       'polymetrix_vs_openpoly_on_shared_new_structures': stats([abs(k['tg'] - k['openpoly_tg']) for k in both])},
            'rows': kept}


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--check', action='store_true', help='compare with the committed file instead of writing it')
    a = ap.parse_args(argv)
    out = build()
    text = json.dumps(out, indent=1) + '\n'
    for k, v in out['counts'].items():
        print(f'{v:4d}  {k}')
    for k, v in out['checks'].items():
        print(f'{k}: {v}')
    if a.check:
        same = OUT.exists() and OUT.read_text() == text
        print('committed file matches' if same else f'{OUT.name} differs from what this script makes')
        return 0 if same else 1
    OUT.write_text(text)
    print(f'wrote {len(out["rows"])} rows to {OUT}')
    return 0


if __name__ == '__main__':
    sys.exit(main())
