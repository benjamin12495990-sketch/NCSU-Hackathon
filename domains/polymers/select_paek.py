#!/usr/bin/env python3
"""Choose the Leeds/Victrex poly(aryl ether ketone) polymers that may join the polymer family as extra TRAINING rows, and compute their
model inputs exactly as domains/polymers/work/prepare.py computes them.

  python3 domains/polymers/select_paek.py            writes work/data/paek_added.json
  python3 domains/polymers/select_paek.py --check    exits 1 if the committed file differs from what this script makes

Source: Brierley-Croft, Olmsted, Hine, Mandle, Chaplin, Grasmeder and Mattsson, "Polymer Informatics Method for Fast and Accurate
Prediction of the Glass Transition Temperature from Chemical Structure", Macromolecules (2025), https://doi.org/10.1021/acs.macromol.5c00178;
data https://doi.org/10.5518/1596 (University of Leeds), CC BY 4.0. The `Data` sheet is kept as work/data/paek/brierley_croft_2025_Data_sheet.csv.

The rule, written before any model was scored with these rows (DEC-029). A row is kept only if all of these hold:
  1. it is a homopolymer or a copolymer of exactly two repeat units, with a ratio of two numbers adding to 100 (the family's model has
     two units per row; copolymers of three or four units cannot be written in it);
  2. every repeat unit parses and has exactly two polymerisation points, and the Tg is a number;
  3. its system (the unordered pair of repeat units; a homopolymer is a unit paired with itself) is NOT already in our polymer data,
     train or test. Two repeat units are the same when they close into the same ring, so a unit written from another
     starting atom, or doubled, still matches (rings of 1 and 2 copies are compared);
  4. it is not a repeat inside the sheet (the same system and ratio twice; the first is kept).
The model inputs reuse prepare.py's own functions (loaded from it, not copied), and the script first checks that they reproduce every
original training row of public/model/polymers/nn_data.json exactly. The Fox-equation inputs of a new row look up homopolymer Tg values
in the original training rows and in the new homopolymers, never in the row's own system, as prepare.py does.
"""
import argparse
import csv
import json
import re
import sys
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
WORK = HERE / 'work'
SHEET = WORK / 'data' / 'paek' / 'brierley_croft_2025_Data_sheet.csv'
OUT = WORK / 'data' / 'paek_added.json'
NN = HERE.parents[1] / 'public' / 'model' / 'polymers' / 'nn_data.json'
TG_RANGE_K = (150.0, 800.0)


def load_prepare():
    """prepare.py's canon, describe, base_block, fox_block, NAMES and FPN, executed from its own source (it is a script)."""
    src = (WORK / 'prepare.py').read_text()
    head = src.split('# ---- load and clean the copolymer file')[0]
    funcs = re.search(r'(def base_block.*?)(?=\ndef matrix)', src, re.S).group(1)
    names = re.search(r'(NAMES = .*?\nFPN = [^\n]*\n)', src, re.S).group(1)
    ns, saved = {}, sys.argv
    sys.argv = ['prepare.py', '', '', '']   # it reads its three paths at the top
    try:
        exec(compile(head + '\n' + funcs + '\n' + names, str(WORK / 'prepare.py'), 'exec'), ns)
    finally:
        sys.argv = saved
    return ns


def ring_forms(smi, kmax=2):
    """Canonical SMILES of the repeat unit closed into rings of 1 to kmax copies. Two units that share a form are the same polymer:
    one copy catches a unit written from another starting atom, two copies a unit written doubled. (After the polymer audit of
    2026-11-28, ring_selftest.py, which used up to 4 copies; on these large aromatic units 4 copies took over 13 GB of memory.)"""
    from rdkit import Chem
    m0 = Chem.MolFromSmiles(smi)
    Chem.RemoveStereochemistry(m0)
    stars = [a.GetIdx() for a in m0.GetAtoms() if a.GetAtomicNum() == 0]
    if len(stars) != 2:
        return set()
    nb = []
    for s in stars:
        a = m0.GetAtomWithIdx(s)
        if a.GetDegree() != 1:
            return set()
        n = a.GetNeighbors()[0].GetIdx()
        nb.append((n, m0.GetBondBetweenAtoms(s, n).GetBondType()))
    out, N = set(), m0.GetNumAtoms()
    for k in range(1, kmax + 1):
        combo = m0
        for _ in range(k - 1):
            combo = Chem.CombineMols(combo, m0)
        rw = Chem.RWMol(combo)
        ok = True
        for i in range(k):
            tail, head = nb[1][0] + i * N, nb[0][0] + ((i + 1) % k) * N
            if tail == head or rw.GetBondBetweenAtoms(tail, head) is not None:
                ok = False
                break
            rw.AddBond(tail, head, nb[1][1])
        if not ok:
            continue
        for idx in sorted([s + i * N for i in range(k) for s in stars], reverse=True):
            rw.RemoveAtom(idx)
        try:
            mm = rw.GetMol()
            for a in mm.GetAtoms():
                a.SetNoImplicit(False)
            Chem.SanitizeMol(mm)
            out.add(Chem.MolToSmiles(mm))
        except Exception:  # noqa: BLE001 - a ring size that cannot be closed is skipped
            continue
    return out


def featurize(ns, a, b, xa, g, lookup, fill, use_fp):
    """One row of model inputs, as prepare.py's matrix() writes it."""
    mean, diff, fp, wa = ns['base_block'](a, b, xa)
    row = list(mean) + list(diff) + [xa, 4 * xa * (1 - xa)] + ns['fox_block'](a, b, wa, g, lookup, fill)
    if use_fp:
        row += list(fp)
    return [float(f'{v:.6g}') for v in row]


def build():
    from rdkit import RDLogger
    from rdkit.Chem import Descriptors, MolFromSmiles
    RDLogger.DisableLog('rdApp.*')
    ns = load_prepare()
    nn = json.loads(NN.read_text())
    feats = nn['features']
    use_fp = feats == ns['NAMES'] + ns['FPN']
    assert use_fp or feats == ns['NAMES'], 'nn_data.json features are not prepare.py\'s'
    rows = json.loads((WORK / 'rows.json').read_text())
    split = json.loads((WORK / 'splits.json').read_text())['main_seed42']
    train_idx = split['train_idx']

    # 0. The reused functions must reproduce every original training row exactly.
    lookup = {}
    for i in train_idx:
        if rows[i]['pure'] is not None:
            lookup.setdefault(rows[i]['pure'], []).append((int(rows[i]['g']), float(rows[i]['tg'])))
    fill = float(np.mean([rows[i]['tg'] for i in train_idx]))
    for k, i in enumerate(train_idx):
        r = rows[i]
        assert featurize(ns, r['a'], r['b'], r['xa'], r['g'], lookup, fill, use_fp) == nn['train']['X'][k], f'row {i} differs'

    # Units we already have, by ring form, so another spelling of one of them maps to our own SMILES.
    ours = {u for r in rows for u in (r['a'], r['b'])}
    by_form = {}
    for u in sorted(ours):
        for f in ring_forms(u):
            by_form.setdefault(f, u)
    systems_ours = {tuple(sorted((r['a'], r['b']))) for r in rows}

    counts = {'rows_in_sheet': 0, 'kept': 0}
    def drop(reason):
        counts[reason] = counts.get(reason, 0) + 1

    kept, seen = [], set()
    with open(SHEET, newline='', encoding='utf-8') as f:
        sheet = list(csv.DictReader(f))
    for r in sheet:
        counts['rows_in_sheet'] += 1
        units = re.findall(r"'([^']*)'", r['SMILES List'])
        ratio = [] if r['Copolymer ratio'] in ('', 'None') else r['Copolymer ratio'].split('/')
        homo = r['Homopolymer/Copolymer'].lower().startswith('homo')
        if not ((homo and len(units) == 1 and not ratio) or (not homo and len(units) == 2 and len(ratio) == 2)):
            drop('1 not a homopolymer or a two-unit copolymer')
            continue
        try:
            parts = [float(x) for x in ratio]
            tg = float(r['Avg. Tg in Kelvin'])
        except ValueError:
            drop('2 unreadable ratio or Tg')
            continue
        if ratio and abs(sum(parts) - 100) > 1e-6:
            drop('1 not a homopolymer or a two-unit copolymer')
            continue
        canon = [ns['canon'](u) for u in units]
        if any(c is None or len(ring_forms(c)) == 0 for c in canon) or not (TG_RANGE_K[0] <= tg <= TG_RANGE_K[1]):
            drop('2 unreadable unit or Tg')
            continue
        keys = []
        for c in canon:   # our own SMILES when the unit is one of ours, else the first spelling seen in the sheet
            hit = sorted({by_form[f] for f in ring_forms(c) if f in by_form})
            if hit:
                keys.append(hit[0])
            else:
                for f in ring_forms(c):
                    by_form.setdefault(f, c)
                keys.append(by_form[sorted(ring_forms(c))[0]])
        if homo:
            a = b = keys[0]
            xa = 1.0
        else:
            if keys[0] == keys[1]:
                drop('2 unreadable unit or Tg')
                continue
            a, b = sorted(keys)
            xa = parts[0] / 100 if a == keys[0] else parts[1] / 100
        system = (a, b)
        if system in systems_ours:
            drop('3 system already in our data')
            continue
        if (system, round(xa, 6)) in seen:
            drop('4 repeat inside the sheet')
            continue
        seen.add((system, round(xa, 6)))
        mw = [Descriptors.MolWt(MolFromSmiles(c)) for c in canon]
        kept.append({'abbrv': r['Structural Abbrv.'], 'kind': 'homopolymer' if homo else 'copolymer', 'a': a, 'b': b, 'xa': round(float(xa), 6),
                     'tg': tg, 'refs': [x for x in (r['Reference 1'], r['Reference 2']) if x not in ('', 'None')],
                     'sheet_mass': float(r['Repeat unit molar mass (averaged for copolymers)']),
                     'mole_mass': float(sum(p / 100 * m for p, m in zip(parts or [100], mw)))})
    counts['kept'] = len(kept)

    # Groups continue after ours, one per new system, in the order they appear.
    g0 = max(int(r['g']) for r in rows) + 1
    gid = {}
    for k in kept:
        k['g'] = gid.setdefault((k['a'], k['b']), g0 + len(gid))
    # Fox inputs: homopolymer Tg from our training rows and from the new homopolymers (never the row's own system).
    lookup_new = {u: list(v) for u, v in lookup.items()}
    for k in kept:
        if k['kind'] == 'homopolymer':
            lookup_new.setdefault(k['a'], []).append((k['g'], k['tg']))
    for i, k in enumerate(kept):
        k['id'] = f'paek-{i + 1:03d}'
        k['X'] = featurize(ns, k['a'], k['b'], k['xa'], k['g'], lookup_new, fill, use_fp)
    copo = [k for k in kept if k['kind'] == 'copolymer']
    mole_basis = sum(abs(k['sheet_mass'] - k['mole_mass']) <= 1.0 for k in copo)
    for k in kept:
        del k['sheet_mass'], k['mole_mass']
    return {'source': 'Brierley-Croft et al. 2025, Macromolecules, doi:10.1021/acs.macromol.5c00178; data doi:10.5518/1596 (University of Leeds), CC BY 4.0',
            'rule': 'domains/polymers/select_paek.py (DEC-029)', 'features': feats, 'counts': counts,
            'checks': {'original_training_rows_reproduced': len(train_idx),
                       'copolymer_ratio_is_molar': f'{mole_basis} of {len(copo)} kept copolymers: the sheet\'s averaged repeat-unit mass equals the '
                                                   'mole-weighted mean of the two units within 1 g/mol'},
            'rows': kept}


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--check', action='store_true', help='compare with the committed file instead of writing it')
    a = ap.parse_args(argv)
    out = build()
    text = json.dumps(out, indent=1) + '\n'
    for k, v in out['counts'].items():
        print(f'{v:4d}  {k}')
    print(out['checks']['copolymer_ratio_is_molar'])
    if a.check:
        same = OUT.exists() and OUT.read_text() == text
        print('committed file matches' if same else f'{OUT.name} differs from what this script makes')
        return 0 if same else 1
    OUT.write_text(text)
    print(f'wrote {len(out["rows"])} rows to {OUT}')
    return 0


if __name__ == '__main__':
    sys.exit(main())
