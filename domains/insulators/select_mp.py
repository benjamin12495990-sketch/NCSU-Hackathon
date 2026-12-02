#!/usr/bin/env python3
"""Choose the current Materials Project dielectric records that may join the insulator family as extra TRAINING rows, and compute their
model inputs exactly as domains/insulators/work/prepare.py computes them (DEC-032).

  python3 domains/insulators/select_mp.py            writes work/data/mp_added.json
  python3 domains/insulators/select_mp.py --check    exits 1 if the committed file differs from what this script makes

Source: the Materials Project dielectric collection (DFPT, the method of Petousis et al. 2017 that made our 1,056 rows), 7,332 records
read through api.materialsproject.org (API 0.88.3) on 2026-12-02, trimmed to work/data/mp_dielectric_2026-12-02.csv. Like our rows,
the values are CALCULATED, not measured. Licence: Materials Project data, CC BY 4.0 [Likely]; the records carry no licence tag and none
is in the GNoME batch, the only data the Materials Project documentation gives other (non-commercial) terms.

The rule, written before any model was scored with these rows. A record is kept only if all of these hold:
  1. every element is in prepare.py's element table, and the record is not deprecated;
  2. its polycrystalline total dielectric constant e_total lies within the range of our 1,056 rows (2.08 to 277.78). The collection
     holds values up to 126,575, which are unconverged or unstable calculations, not dielectric constants; the range keeps the target
     where the family has been checked;
  3. its reduced formula (the family's group key) is NOT one of ours, train or test, so no polymorph of a test compound trains.
Records of one reduced formula (polymorphs) share a group, so they always fall in the same fold.
The script first checks that prepare.py's featurise() reproduces all 1,056 original rows (work/all_rows.json) exactly. It also records,
as a quality check only, how the current values compare with ours on records that match one of ours by reduced formula, space
group and number of sites.
"""
import argparse
import csv
import importlib.util
import json
import math
import sys
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
WORK = HERE / 'work'
SRC = WORK / 'data' / 'mp_dielectric_2026-12-02.csv'
OURS = WORK / 'data' / 'dielectric_table.csv'
OUT = WORK / 'data' / 'mp_added.json'
NN = HERE.parents[1] / 'public' / 'model' / 'insulators' / 'nn_data.json'


def load_prepare():
    spec = importlib.util.spec_from_file_location('insulator_prepare', WORK / 'prepare.py')
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def build():
    pp = load_prepare()
    pp.self_checks()
    nn = json.loads(NN.read_text())
    allrows = json.loads((WORK / 'all_rows.json').read_text())
    assert nn['features'] == pp.FEATURES == allrows['features']
    with open(OURS, newline='') as f:
        ours = list(csv.DictReader(f))
    # 0. featurise() must reproduce every original row, and the group keys must be the family's.
    keys = []
    for k, r in enumerate(ours):
        x, key = pp.featurise(r)
        assert [round(float(v), 6) for v in x] == allrows['X'][k], f'row {k} differs'
        assert allrows['group_names'][allrows['g'][k]] == key
        keys.append(key)
    ours_keys = set(keys)
    lo, hi = min(float(r['poly_total']) for r in ours), max(float(r['poly_total']) for r in ours)
    ours_by_struct = {}
    for r, key in zip(ours, keys):
        ours_by_struct.setdefault((key, int(r['space_group']), int(r['nsites'])), []).append(float(r['poly_total']))

    counts = {}
    def drop(reason):
        counts[reason] = counts.get(reason, 0) + 1

    with open(SRC, newline='') as f:
        src = list(csv.DictReader(f))
    counts['records'] = len(src)
    kept, agree = [], []
    for r in src:
        counts_el = pp.parse(r['formula'])
        if any(el not in pp.EL for el in counts_el):
            drop('1 element outside the table')
            continue
        et = float(r['e_total'])
        key = pp.reduced_key(counts_el)
        match = ours_by_struct.get((key, int(r['space_group']), int(r['nsites'])))
        if match:
            agree.append(abs(math.log10(et) - math.log10(float(np.mean(match)))))
        if not (lo <= et <= hi):
            drop('2 e_total outside our range')
            continue
        if key in ours_keys:
            drop('3 reduced formula already ours')
            continue
        x, k2 = pp.featurise(r)
        assert k2 == key and all(math.isfinite(v) for v in x)
        kept.append({'id': r['material_id'], 'formula': r['formula'], 'group_name': key, 'poly_total': et,
                     'y': round(math.log10(et), 6), 'X': [round(float(v), 6) for v in x]})
    # Groups continue after ours, one per new reduced formula, in sorted order.
    g0 = len(allrows['group_names'])
    gid = {k: g0 + i for i, k in enumerate(sorted({r['group_name'] for r in kept}))}
    for r in kept:
        r['g'] = gid[r['group_name']]
    counts['kept'] = len(kept)
    counts['kept_groups'] = len(gid)
    a = np.array(agree)
    return {'source': 'Materials Project dielectric collection, api.materialsproject.org (API 0.88.3), read 2026-12-02; CC BY 4.0 [Likely]',
            'rule': 'domains/insulators/select_mp.py (DEC-032)', 'features': nn['features'], 'target': 'log10(e_total), DFT-calculated',
            'e_total_range_kept': [lo, hi], 'counts': counts,
            'checks': {'original_rows_reproduced': len(ours),
                       'records_matching_one_of_ours': int(len(a)),
                       'median_abs_log10_difference': round(float(np.median(a)), 4) if len(a) else None,
                       'share_differing_by_over_25pct': round(float(np.mean(a > math.log10(1.25))), 4) if len(a) else None},
            'rows': kept}


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--check', action='store_true', help='compare with the committed file instead of writing it')
    a = ap.parse_args(argv)
    out = build()
    text = json.dumps(out, separators=(',', ':')) + '\n'
    for k, v in out['counts'].items():
        print(f'{v:5d}  {k}')
    print(out['checks'])
    if a.check:
        same = OUT.exists() and OUT.read_text() == text
        print('committed file matches' if same else f'{OUT.name} differs from what this script makes')
        return 0 if same else 1
    OUT.write_text(text)
    print(f'wrote {len(out["rows"])} rows to {OUT}')
    return 0


if __name__ == '__main__':
    sys.exit(main())
