#!/usr/bin/env python3
"""Export what the insulator page's "Design new compounds" generator needs (src/lib/insulatorDesign.js):

1. Every row of the insulator family (Petousis et al., the 1,056 rows the page's network uses), with its formula, Materials Project id,
   number of sites, cell volume, space group, calculated band gap, calculated dielectric constant (log10) and whether it is a training or
   a held-out row (the page's split, seed 42). The page rebuilds the network's 42 inputs from these, and scripts/insulator_check.mjs
   checks that they match nn_data.json on every row.
2. The current Materials Project dielectric records (read 2026-12-02, see work/data/MP_README.md; NOT trained on, DEC-032) that could be
   a designed candidate: only 2- and 3-element compounds of elements in the page's element table, without hydrogen, whose reduced formula
   is not one of the 1,056. When the generator proposes one of these (same reduced formula, number of sites and crystal system), the page
   shows Materials Project's calculated value beside the prediction, as a check the network never saw.

Usage: python3 -I export_design.py <dielectric_table.csv> <work/all_rows.json> <mp_dielectric csv> <out compounds.json>
"""
import csv, json, math, sys, importlib.util
from pathlib import Path

spec = importlib.util.spec_from_file_location('prep', Path(__file__).with_name('prepare.py'))
prep = importlib.util.module_from_spec(spec)
spec.loader.exec_module(prep)


def main():
    table, all_rows, mp_csv, out = sys.argv[1:5]
    prep.self_checks()
    rows = list(csv.DictReader(open(table, newline='')))
    a = json.load(open(all_rows))
    assert a['formula'] == [r['formula'] for r in rows] and a['material_id'] == [r['material_id'] for r in rows]
    test = set(a['main_split']['test'])
    known = set()
    out_rows = []
    for i, r in enumerate(rows):
        c = prep.parse(r['formula'])
        known.add(prep.reduced_key(c))
        y = math.log10(float(r['poly_total']))
        assert abs(y - a['y'][i]) < 1e-6
        out_rows.append([r['formula'], r['material_id'], int(r['nsites']), round(float(r['volume']), 6), int(r['space_group']),
                         round(float(r['band_gap']), 4), round(y, 6), 1 if i in test else 0])
    mp, skipped = [], {'other_elements_or_H': 0, 'element_count': 0, 'in_the_1056': 0, 'unparsed': 0, 'not_positive': 0}
    for m in csv.DictReader(open(mp_csv, newline='')):
        try:
            c = prep.parse(m['formula'])
        except AssertionError:
            skipped['unparsed'] += 1; continue
        if 'H' in c or not all(e in prep.EL for e in c):
            skipped['other_elements_or_H'] += 1; continue
        if len(c) not in (2, 3):
            skipped['element_count'] += 1; continue
        if prep.reduced_key(c) in known:
            skipped['in_the_1056'] += 1; continue
        if not float(m['e_total']) > 0:
            skipped['not_positive'] += 1; continue
        mp.append([m['formula'], m['material_id'], int(m['nsites']), int(m['space_group']), round(float(m['volume']), 4),
                   round(float(m['e_total']), 4)])
    doc = {
        'about': ('Inputs for the insulator designer (src/lib/insulatorDesign.js), written by domains/insulators/export_design.py. '
                  'rows: the 1,056 rows of the insulator family (Petousis et al. 2017, Foundry dielectric_constant_v1-1, CC BY 4.0, '
                  'DOI 10.18126/racd-go9m); y = log10 of the DFT-calculated polycrystalline total dielectric constant; test = 1 for the '
                  'page\'s held-out rows. mp: Materials Project dielectric records read 2026-12-02 (DFPT-calculated; Materials Project data '
                  'are licensed CC BY 4.0, https://creativecommons.org/licenses/by/4.0/, per its Terms of Use; cite Jain et al., APL '
                  'Materials 1, 011002 (2013)), not trained on, kept only when they could be a designed candidate (2 or 3 elements from the '
                  'page\'s table, no H, reduced formula not among the rows). Changes: fields subset; rows: volume and y rounded to 6 '
                  'decimals, band gap to 4, dielectric constant taken to log10; mp: volume and dielectric constant rounded to 4 decimals. '
                  'Both are CALCULATED, not measured.'),
        'rowFields': ['formula', 'material_id', 'nsites', 'volume_A3', 'space_group', 'band_gap_eV', 'y_log10_eps', 'test'],
        'rows': out_rows,
        'mpFields': ['formula', 'material_id', 'nsites', 'space_group', 'volume_A3', 'e_total'],
        'mpRead': '2026-12-02',
        'mp': mp,
        'mpSkipped': skipped,
    }
    json.dump(doc, open(out, 'w'), separators=(',', ':'))
    print(json.dumps({'rows': len(out_rows), 'test': len(test), 'mp': len(mp), 'skipped': skipped}))


if __name__ == '__main__':
    main()
