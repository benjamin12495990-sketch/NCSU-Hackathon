#!/usr/bin/env python3
"""Choose the dax-ti titanium-alloy hardness rows that may join the alloy family as extra TRAINING rows, and compute their model inputs
exactly as domains/materials/work/prepare.py computes them (DEC-031).

  python3 domains/materials/select_daxti.py            writes work/data/daxti_added.json
  python3 domains/materials/select_daxti.py --check    exits 1 if the committed file differs from what this script makes

Source: Salvador, Zornio, Miyazaki, Sato, Silva, Lopes, Caram and Toledo, "A compilation of experimental data on the mechanical properties
and microstructural features of Ti-alloys", Zenodo record 6089749 (version static-0.1.0), https://doi.org/10.5281/zenodo.6089749,
CC BY 4.0; files kept unchanged in work/data/daxti/.

The rule, written before any model was scored with these rows. A row is kept only if all of these hold:
  1. it has a Vickers hardness, and its formula (at. %) parses into elements that prepare.py's element table holds;
  2. its processing condition maps onto one of the family's processing inputs. The mapping is recorded here and is a judgement:
     As-cast -> CAST; PM (powder metallurgy) -> POWDER; ST-WQ, ST-AC, ST-FC (solution treated, then quenched or cooled) -> ANNEAL,
     the family's label for a heat treatment after forming;
  3. its composition (rounded to 0.001, the family's group key) is NOT one of the MPEA rows with a hardness, train or test;
  4. its paper (DOI) supplied no MPEA row with a hardness, so no batch of one paper's alloys sits on both sides.
Rows of one composition share a group, so repeats and the same alloy in several conditions always fall in the same fold.
The script first checks that prepare.py's functions reproduce every MPEA row's inputs in work/splits.json exactly.
"""
import argparse
import csv
import importlib.util
import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
WORK = HERE / 'work'
SRC = WORK / 'data' / 'daxti' / 'dax-ti-static.csv'
MPEA = WORK / 'data' / 'MPEA_dataset.csv'
OUT = WORK / 'data' / 'daxti_added.json'
NN = HERE.parents[1] / 'public' / 'model' / 'materials' / 'nn_data.json'
CONDITION = {'As-cast': 'CAST', 'PM': 'POWDER', 'ST-WQ': 'ANNEAL', 'ST-AC': 'ANNEAL', 'ST-FC': 'ANNEAL'}


def load_prepare():
    spec = importlib.util.spec_from_file_location('alloy_prepare', WORK / 'prepare.py')
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def doi_key(s):
    s = (s or '').strip().lower()
    for p in ('https://doi.org/', 'http://doi.org/', 'doi.org/', 'doi:'):
        if s.startswith(p):
            s = s[len(p):]
    return s


def build():
    pp = load_prepare()
    nn = json.loads(NN.read_text())
    feats = nn['features']
    elements = [f[2:] for f in feats if f.startswith('x_') and f != 'x_other']
    procs = [f[5:] for f in feats if f.startswith('proc_')]
    desc_names = [f for f in feats if not f.startswith(('x_', 'proc_'))]

    def row_features(frac, proc):   # prepare.py's row_features, with the element and processing lists of nn_data.json
        d = pp.descriptors(frac)
        return ([round(frac.get(el, 0.0), 6) for el in elements]
                + [round(sum(v for el, v in frac.items() if el not in elements), 6)]
                + [1.0 if proc == p else 0.0 for p in procs]
                + [round(d[k], 6) for k in desc_names])

    # 0. prepare.py's functions must reproduce every MPEA row's inputs.
    with open(MPEA, newline='', encoding='utf-8') as f:
        mpea = [r for r in csv.DictReader(f) if (r[pp.HV] or '').strip()]
    spl = json.loads((WORK / 'splits.json').read_text())
    assert spl['features'] == feats and len(spl['X']) == len(mpea)
    ours_groups, ours_dois = set(), set()
    for k, r in enumerate(mpea):
        frac = pp.parse(r[pp.FORMULA])
        proc = (r[pp.PROC] or '').strip().upper() or 'UNKNOWN'
        assert row_features(frac, proc) == spl['X'][k], f'MPEA row {k} differs'
        ours_groups.add(pp.norm_formula(frac))
        if doi_key(r['REFERENCE: doi']):
            ours_dois.add(doi_key(r['REFERENCE: doi']))
    assert ours_groups == set(nn['train']['g']) | set(nn['test']['g'])

    counts = {}
    def drop(reason):
        counts[reason] = counts.get(reason, 0) + 1

    kept = []
    with open(SRC, newline='', encoding='utf-8') as f:
        src = list(csv.DictReader(f))
    counts['rows_in_file'] = len(src)
    for r in src:
        try:
            hv = float(r['HV'])
        except ValueError:
            drop('1 no hardness')
            continue
        try:
            frac = pp.parse(r['formula'])
        except ValueError:
            drop('1 formula does not parse')
            continue
        if any(el not in pp.ELEMENTS for el in frac):
            drop('1 element outside the table')
            continue
        proc = CONDITION.get(r['condition'].strip())
        if proc is None:
            drop('2 condition without a mapping')
            continue
        g = pp.norm_formula(frac)
        if g in ours_groups:
            drop('3 composition already ours')
            continue
        if doi_key(r['R2']) in ours_dois:
            drop('4 paper already in MPEA')
            continue
        kept.append({'id': f"daxti-{int(r['id']):03d}", 'g': g, 'hv': hv, 'condition': r['condition'].strip(), 'proc': proc,
                     'formula': r['formula'], 'eid': r['eid'], 'doi': r['R2'], 'X': row_features(frac, proc)})
    counts['kept'] = len(kept)
    counts['kept_compositions'] = len({k['g'] for k in kept})
    counts['kept_papers'] = len({doi_key(k['doi']) for k in kept})
    return {'source': 'Salvador et al., dax-ti, doi:10.5281/zenodo.6089749 (static-0.1.0), CC BY 4.0',
            'rule': 'domains/materials/select_daxti.py (DEC-031)', 'features': feats, 'condition_mapping': CONDITION, 'counts': counts,
            'checks': {'mpea_rows_reproduced': len(mpea)}, 'rows': kept}


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--check', action='store_true', help='compare with the committed file instead of writing it')
    a = ap.parse_args(argv)
    out = build()
    text = json.dumps(out, indent=1) + '\n'
    for k, v in out['counts'].items():
        print(f'{v:4d}  {k}')
    if a.check:
        same = OUT.exists() and OUT.read_text() == text
        print('committed file matches' if same else f'{OUT.name} differs from what this script makes')
        return 0 if same else 1
    OUT.write_text(text)
    print(f'wrote {len(out["rows"])} rows to {OUT}')
    return 0


if __name__ == '__main__':
    sys.exit(main())
