#!/usr/bin/env python3
"""Export the measured monomers of the polymer family for the copolymer generator on the polymer page
(src/components/PolymerGenerator.jsx, built on src/lib/polymerDesign.js).

  python3 -I domains/polymers/export_monomers.py            writes public/model/polymers/monomers.json
  python3 -I domains/polymers/export_monomers.py --check    exits 1 if the committed file differs from what this script makes

The browser network trains on public/model/polymers/nn_data.json only: the 666 rows of experimental_dataset.csv after prepare.py's
clean-up (514 training, 152 test, the seed-42 grouped split). The PAEK rows (select_paek.py) and the extra homopolymers
(select_homopolymers.py) are training rows of the nightly GPU pipeline, not of this page, so they are not exported here.

What the file holds, so that src/lib/polymerDesign.js can rebuild the model inputs of any pair of these monomers at any ratio:
  monomers  every repeat unit in the 666 rows, sorted by canonical SMILES (prepare.py's order of a and b): its 17 RDKit descriptors as
            prepare.py's describe() computes them (full precision), its 16 Morgan count bits (radius 2; the inputs use log1p of them),
            how many rows use it, a name from the source file, and a 2D drawing (RDKit, black-and-white palette, drawn by the page in
            the current text colour);
  rows      the 666 rows in domains/polymers/work/rows.json order: monomer a, monomer b, mole fraction of a, Tg (K, mean of repeats),
            group, split (0 train, 1 test) and the source file's row IDs. The Fox-equation inputs are rebuilt from these rows: the
            homopolymer Tg of a monomer is the mean over TRAINING rows of that pure monomer, never from the row's own group;
  fill      the training mean Tg, which prepare.py uses when neither monomer has a training homopolymer Tg.
Before writing, the script rebuilds every train and test row of nn_data.json from prepare.py's own functions (loaded through
select_paek.load_prepare, not copied) and stops if one differs.
"""
import argparse
import csv
import importlib.util
import json
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
WORK = HERE / 'work'
CSV = WORK / 'data' / 'experimental_dataset.csv'
NN = HERE.parents[1] / 'public' / 'model' / 'polymers' / 'nn_data.json'
OUT = HERE.parents[1] / 'public' / 'model' / 'polymers' / 'monomers.json'

# The 14 monomers of the copolymer rows are named in the source file by abbreviation only. Their full names, checked against the
# SMILES below (the script stops if one does not match), so the page can say what they are.
ABBR = {
    'MMA': ('methyl methacrylate', '*CC(*)(C)C(=O)OC'),
    'EMA': ('ethyl methacrylate', '*CC(*)(C)C(=O)OCC'),
    'BMA': ('n-butyl methacrylate', '*CC(*)(C)C(=O)OCCCC'),
    'iBMA': ('isobutyl methacrylate', '*CC(*)(C)C(=O)OCC(C)C'),
    'tBMA': ('tert-butyl methacrylate', '*CC(*)(C)C(=O)OC(C)(C)C'),
    'MA': ('methyl acrylate', '*CC(*)C(=O)OC'),
    'EA': ('ethyl acrylate', '*CC(*)C(=O)OCC'),
    'BA': ('n-butyl acrylate', '*CC(*)C(=O)OCCCC'),
    'iBA': ('isobutyl acrylate', '*CC(*)C(=O)OCC(C)C'),
    'tBA': ('tert-butyl acrylate', '*CC(*)C(=O)OC(C)(C)C'),
    'EHA': ('2-ethylhexyl acrylate', '*CC(*)C(=O)OCC(CC)CCCC'),
    'AN': ('acrylonitrile', '*CC(*)C#N'),
    'VC': ('vinyl chloride', '*CC(*)Cl'),
    'S': ('styrene', '*CC(*)c1ccccc1'),
}


def load_prepare():
    spec = importlib.util.spec_from_file_location('select_paek', HERE / 'select_paek.py')
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod, mod.load_prepare()


def drawing(smi):
    """A compact 2D drawing: viewBox size, one path of bond strokes and the atom labels, from RDKit's SVG without FreeType."""
    from rdkit import Chem
    from rdkit.Chem import rdDepictor
    from rdkit.Chem.Draw import rdMolDraw2D
    m = Chem.MolFromSmiles(smi)
    rdDepictor.SetPreferCoordGen(True)
    rdDepictor.Compute2DCoords(m)
    d = rdMolDraw2D.MolDraw2DSVG(-1, -1, -1, -1, True)
    o = d.drawOptions()
    o.useBWAtomPalette()
    o.clearBackground = False
    o.fixedBondLength = 18
    o.padding = 0.08
    o.bondLineWidth = 1.5
    d.DrawMolecule(m)
    d.FinishDrawing()
    svg = d.GetDrawingText()
    w, h = re.search(r"viewBox='0 0 (\S+) (\S+)'", svg).groups()
    path = []
    for el in re.findall(r'<path [^>]*>', svg):
        style = re.search(r"style='([^']*)'", el).group(1)
        assert 'fill:none' in style and 'stroke:#000000' in style, f'unexpected drawing element in {smi}: {style}'
        path.append(re.search(r" d='([^']*)'", el).group(1).replace(' L ', 'L').replace('M ', 'M').strip())
    labels = []
    for x, y, style, text in re.findall(r"<text x='([^']*)' y='([^']*)' [^>]*style='([^']*)' >([^<]*)</text>", svg):
        assert 'text-anchor:start' in style, f'unexpected label anchor in {smi}'
        size = int(re.search(r'font-size:(\d+)px', style).group(1))
        labels.append([float(x), float(y), text] + ([size] if size != 10 else []))
    assert svg.count('<text') == len(labels), f'a label was not read in {smi}'
    return {'w': float(w), 'h': float(h), 'd': ''.join(path), 't': labels}


def build():
    from rdkit import Chem, RDLogger
    RDLogger.DisableLog('rdApp.*')
    sp, ns = load_prepare()
    nn = json.loads(NN.read_text())
    feats = nn['features']
    assert feats == ns['NAMES'] + ns['FPN'], 'nn_data.json features are not prepare.py\'s descriptors plus Morgan bits'
    rows = json.loads((WORK / 'rows.json').read_text())
    split = json.loads((WORK / 'splits.json').read_text())['main_seed42']
    train_idx, test_idx = split['train_idx'], split['test_idx']
    assert train_idx == sorted(train_idx) and test_idx == sorted(test_idx)

    # 1. prepare.py's functions must rebuild every row of nn_data.json, train and test (test rows look up homopolymer Tg in training
    #    rows only, as prepare.py's task() does).
    lookup = {}
    for i in train_idx:
        if rows[i]['pure'] is not None:
            lookup.setdefault(rows[i]['pure'], []).append((int(rows[i]['g']), float(rows[i]['tg'])))
    fill = float(np.mean([rows[i]['tg'] for i in train_idx]))
    for side, idx in (('train', train_idx), ('test', test_idx)):
        assert len(idx) == len(nn[side]['X'])
        for k, i in enumerate(idx):
            r = rows[i]
            x = sp.featurize(ns, r['a'], r['b'], r['xa'], r['g'], lookup, fill, True)
            assert x == nn[side]['X'][k] and r['tg'] == nn[side]['y'][k] and r['g'] == nn[side]['g'][k], f'{side} row {k} differs'

    # 2. The source file's row IDs and names behind each cleaned row, with prepare.py's own clean-up (canon, a < b, mole fraction).
    ids = defaultdict(list)
    names = defaultdict(Counter)
    with open(CSV, newline='', encoding='utf-8') as f:
        for r in csv.DictReader(f):
            s0 = ns['canon'](r['SMILES_0'])
            s1 = ns['canon'](r['SMILES_1']) if r['SMILES_1'] else None
            if s0 is None or (r['SMILES_1'] and s1 is None):
                continue
            names[s0][r['Poly1']] += 1
            if s1 is not None:
                names[s1][r['Poly2']] += 1
            x0 = float(r['comp_0']) / 100.0
            if s1 is None or s1 == s0:
                a = b = s0
                xa = 1.0
            else:
                a, b = sorted([s0, s1])
                xa = x0 if a == s0 else 1 - x0
            ids[(a, b, round(float(xa), 6))].append(int(r['ID']))
    keys = [(r['a'], r['b'], r['xa']) for r in rows]
    assert set(ids) == set(keys) and all(r['id'] == ids[k][0] for r, k in zip(rows, keys)), 'source IDs do not match rows.json'

    # 3. Monomers, in sorted SMILES order (Python's string order, the same as JavaScript's for these ASCII strings).
    monos = sorted({r['a'] for r in rows} | {r['b'] for r in rows})
    at = {s: i for i, s in enumerate(monos)}
    abbr_of = {}
    for ab, (full, smi) in ABBR.items():
        c = ns['canon'](smi)
        assert c in at and names[c][ab] > 0, f'{ab} is not {smi} in the data'
        abbr_of[c] = (ab, full)
    out_m = []
    for s in monos:
        desc, fp_log, stars = ns['describe'](s)
        assert stars == 2, f'{s} has {stars} polymerisation points'
        counts = ns['fpgen'].GetCountFingerprintAsNumPy(Chem.MolFromSmiles(s)).astype(int)
        assert np.array_equal(np.log1p(counts.astype(float)), fp_log)
        used = [r for r in rows if s in (r['a'], r['b'])]
        name, full = abbr_of.get(s, (names[s].most_common(1)[0][0], None))
        rec = {
            'smiles': s,
            'name': name,
            **({'full': full} if full else {}),
            'desc': [float(v) for v in desc],
            'fp': [int(v) for v in counts],
            'rows': len(used),
            'copolymerRows': sum(1 for r in used if r['a'] != r['b'] and 0 < r['xa'] < 1),
            'draw': drawing(s),
        }
        out_m.append(rec)

    split_of = {i: 0 for i in train_idx} | {i: 1 for i in test_idx}
    out_rows = [[at[r['a']], at[r['b']], r['xa'], r['tg'], int(r['g']), split_of[i], ids[k]] for i, (r, k) in enumerate(zip(rows, keys))]
    return {
        'about': 'Measured monomers of the polymer family, for the copolymer generator. Written by domains/polymers/export_monomers.py; '
                 'see its docstring.',
        'source': 'Bhati, Afzal, Chew, Browning and Halls, Zenodo (2026), doi:10.5281/zenodo.19242815, file experimental_dataset.csv; '
                  'CC BY 4.0. The file gives no paper or measurement method for each value.',
        'features': feats,
        'descriptors': ns['DESC'],
        'morganBits': ns['NFP'],
        'round': 'every input is rounded to 6 significant digits, as prepare.py writes it',
        'fill': fill,
        'rowFields': ['a', 'b', 'xa', 'tg', 'group', 'split (0 train, 1 test)', 'source row IDs'],
        'rows': out_rows,
        'monomers': out_m,
        'checks': {'nn_data_rows_rebuilt_in_python': len(train_idx) + len(test_idx), 'train': len(train_idx), 'test': len(test_idx)},
    }


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--check', action='store_true', help='compare with the committed file instead of writing it')
    a = ap.parse_args(argv)
    out = build()
    text = json.dumps(out, separators=(',', ':')) + '\n'
    print(f"{len(out['monomers'])} monomers, {len(out['rows'])} rows; all {out['checks']['nn_data_rows_rebuilt_in_python']} rows of "
          f"nn_data.json rebuilt exactly in Python; {len(text) / 1024:.0f} KB")
    if a.check:
        same = OUT.exists() and OUT.read_text() == text
        print('committed file matches' if same else f'{OUT.name} differs from what this script makes')
        return 0 if same else 1
    OUT.write_text(text)
    print(f'wrote {OUT}')
    return 0


if __name__ == '__main__':
    sys.exit(main())
