#!/usr/bin/env python3
"""Export a 3D chain segment of every measured monomer, for the 3D view on the copolymer designer's result card
(src/components/PolymerChains.jsx, drawn by src/components/MoleculeViewer.jsx).

  python3 -I domains/polymers/export_conformers.py            writes public/model/polymers/conformers.json
  python3 -I domains/polymers/export_conformers.py --check    exits 1 if the committed file differs from what this script makes

What each segment is, so the page's caption can say it plainly:
  - UNITS (3) copies of the repeat unit from monomers.json, joined head to tail: the second attachment point (*) of one unit, in
    the order the canonical SMILES writes them, bonds to the first attachment point of the next. The two free ends are capped with
    hydrogen. Every hydrogen is kept (the file stays well under the 1.5 MB the page can afford);
  - geometry from RDKit only: NCONF conformers embedded with ETKDGv3 from a fixed seed (SEED), each optimised with MMFF94 (UFF when
    MMFF94 lacks a parameter for the segment; the file records which), and the one with the lowest force-field energy kept. It is
    one low-energy conformer of an isolated segment in vacuum, not a chain in a polymer: real chains are far longer, coil, and
    pack against their neighbours. Stereocentres and double-bond geometry are not given in the data (no tacticity), so the
    embedding chooses them; the network on the page never sees any of this geometry;
  - coordinates centred on the segment's centroid and turned to its principal axes (x the longest), rounded to 0.01 angstrom.

Per monomer (keyed by its SMILES in monomers.json) the file holds: e (element symbols), xyz (x, y, z of each atom, flattened),
b (bonds as atom index, atom index, order; 1.5 is aromatic), u (atoms in each repeat unit: atoms are stored unit by unit, heavy
atoms before hydrogens, the cap hydrogens with their end units), ff (MMFF94 or UFF), energy (kcal/mol of the force field kept,
for reference only: MMFF94 and UFF energies are not comparable) and n (how many optimised conformers it was the lowest of; ETKDGv3
can return fewer than NCONF for the largest segments). A monomer whose segment fails to embed or optimise is listed under
failed with the reason instead, and the page shows that note in place of the picture.
Before writing, the script checks every segment: each bond within 25% of the sum of the two covalent radii; single C-C bonds
between 1.45 and 1.60 angstrom (0.01 allowed for the rounding; not for a carbon with a triple bond, whose single bonds are
shorter); aromatic rings flat to 0.1 angstrom; no two unbonded atoms closer than MIN_GAP. A segment that fails a check is moved
to failed with the reason.
"""
import argparse
import json
import sys
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
MONOMERS = ROOT / 'public' / 'model' / 'polymers' / 'monomers.json'
OUT = ROOT / 'public' / 'model' / 'polymers' / 'conformers.json'

UNITS = 3  # repeat units per segment: enough to show how units link and how side groups sit along the backbone
NCONF = 10  # conformers embedded per segment; the lowest-energy one after optimisation is kept
SEED = 42  # the project's usual seed
MAX_ITERS = 5000  # force-field steps per conformer; a conformer that has not converged by then is not used
MIN_GAP = 0.9  # angstrom: two atoms that are not bonded and closer than this mean a broken embedding
CC_SINGLE = (1.45, 1.60)  # angstrom: the range a single bond between two carbons must fall in
ROUNDING = 0.01  # angstrom: the checks run on the rounded coordinates the page draws, so a length may move by up to this much
FLAT = 0.1  # angstrom: largest distance of an aromatic ring atom from the ring's mean plane


def segment(smi):
    """The capped, hydrogen-complete segment of UNITS repeat units, atoms ordered unit by unit (heavy atoms, then hydrogens)."""
    from rdkit import Chem
    unit = Chem.MolFromSmiles(smi)
    stars = [a.GetIdx() for a in unit.GetAtoms() if a.GetAtomicNum() == 0]
    if len(stars) != 2:
        raise ValueError(f'{len(stars)} attachment points')
    for a in unit.GetAtoms():
        a.SetIntProp('unit', 0)
    n = unit.GetNumAtoms()
    whole = unit
    for k in range(1, UNITS):
        copy = Chem.Mol(unit)
        for a in copy.GetAtoms():
            a.SetIntProp('unit', k)
        whole = Chem.CombineMols(whole, copy)
    rw = Chem.RWMol(whole)
    # Unit k occupies atoms k*n .. k*n+n-1. Join the atom behind the second * of unit k to the atom behind the first * of unit k+1.
    nb = [unit.GetAtomWithIdx(s).GetNeighbors()[0].GetIdx() for s in stars]
    kinds = [unit.GetBondBetweenAtoms(s, t).GetBondType() for s, t in zip(stars, nb)]
    drop = []
    for k in range(UNITS - 1):
        rw.AddBond(k * n + nb[1], (k + 1) * n + nb[0], kinds[1])
        drop += [k * n + stars[1], (k + 1) * n + stars[0]]
    # The two free ends: the * becomes a hydrogen atom (a cap), bonded as the * was.
    for idx in (stars[0], (UNITS - 1) * n + stars[1]):
        rw.GetAtomWithIdx(idx).SetAtomicNum(1)
        rw.GetAtomWithIdx(idx).SetNoImplicit(True)
    for idx in sorted(drop, reverse=True):
        rw.RemoveAtom(idx)
    mol = rw.GetMol()
    Chem.SanitizeMol(mol)
    mol = Chem.AddHs(mol)
    for a in mol.GetAtoms():
        if not a.HasProp('unit'):
            a.SetIntProp('unit', a.GetNeighbors()[0].GetIntProp('unit'))
    order = sorted(range(mol.GetNumAtoms()), key=lambda i: (mol.GetAtomWithIdx(i).GetIntProp('unit'), mol.GetAtomWithIdx(i).GetAtomicNum() == 1, i))
    mol = Chem.RenumberAtoms(mol, order)
    if mol.GetNumHeavyAtoms() != UNITS * unit.GetNumHeavyAtoms():
        raise ValueError('the joined segment lost or gained heavy atoms')
    return mol


def embed(mol):
    """ETKDGv3 conformers from the fixed seed; random starting coordinates only when the default start finds none (recorded)."""
    from rdkit.Chem import rdDistGeom
    p = rdDistGeom.ETKDGv3()
    p.randomSeed = SEED
    p.numThreads = 0
    cids = list(rdDistGeom.EmbedMultipleConfs(mol, NCONF, p))
    if cids:
        return cids, 'ETKDGv3'
    p.useRandomCoords = True
    cids = list(rdDistGeom.EmbedMultipleConfs(mol, NCONF, p))
    return cids, 'ETKDGv3 (random starting coordinates)'


def optimise(mol):
    """MMFF94 when it has every parameter, else UFF. Returns (force field, [(converged, energy)] per conformer)."""
    from rdkit.Chem import AllChem
    if AllChem.MMFFHasAllMoleculeParams(mol):
        res = AllChem.MMFFOptimizeMoleculeConfs(mol, numThreads=0, maxIters=MAX_ITERS, mmffVariant='MMFF94')
        return 'MMFF94', [(flag == 0, e) for flag, e in res]
    if AllChem.UFFHasAllMoleculeParams(mol):
        res = AllChem.UFFOptimizeMoleculeConfs(mol, numThreads=0, maxIters=MAX_ITERS)
        return 'UFF', [(flag == 0, e) for flag, e in res]
    raise ValueError('neither MMFF94 nor UFF has parameters for every atom')


# Covalent radii (angstrom) of the elements in the data: Cordero et al., Dalton Trans. (2008) 2832, doi:10.1039/b801115j
# (C sp3 value). Used only for the bond-length check here; the page has its own copy for sphere sizes.
COVALENT = {'H': 0.31, 'C': 0.76, 'N': 0.71, 'O': 0.66, 'F': 0.57, 'Si': 1.11, 'S': 1.05, 'Cl': 1.02, 'Br': 1.20}


def check(rec):
    """The checks the docstring lists, on the rounded coordinates the page will draw. Returns a reason, or None."""
    import numpy as np
    e, b = rec['e'], rec['b']
    xyz = np.array(rec['xyz']).reshape(-1, 3)
    bonded = set()
    arom = {}
    # A triple-bonded carbon (nitrile, alkyne) makes shorter single bonds (benzonitrile's ring-CN bond is about 1.44 A), so the C-C
    # range is for carbons without a triple bond; bonds to them get the covalent-radius check only.
    sp = {x for i in range(0, len(b), 3) if b[i + 2] == 3 for x in (b[i], b[i + 1]) if e[x] == 'C'}
    for i in range(0, len(b), 3):
        p, q, o = b[i], b[i + 1], b[i + 2]
        bonded.add((min(p, q), max(p, q)))
        d = float(np.linalg.norm(xyz[p] - xyz[q]))
        ref = COVALENT[e[p]] + COVALENT[e[q]]
        if abs(d - ref) > 0.25 * ref:
            return f'bond {e[p]}{p}-{e[q]}{q} is {d:.2f} A, sum of covalent radii {ref:.2f} A'
        if o == 1 and e[p] == 'C' and e[q] == 'C' and p not in sp and q not in sp and not CC_SINGLE[0] - ROUNDING <= d <= CC_SINGLE[1] + ROUNDING:
            return f'single C-C bond {p}-{q} is {d:.2f} A'
        if o == 1.5:
            arom.setdefault(p, []).append(q)
            arom.setdefault(q, []).append(p)
    diff = xyz[:, None, :] - xyz[None, :, :]
    dist = np.sqrt((diff ** 2).sum(-1))
    n = len(e)
    for p in range(n):
        for q in range(p + 1, n):
            if dist[p, q] < MIN_GAP and (p, q) not in bonded:
                return f'unbonded atoms {p} and {q} are {dist[p, q]:.2f} A apart'
    for ring in rings(arom):
        pts = xyz[ring] - xyz[ring].mean(0)
        normal = np.linalg.svd(pts)[2][-1]
        dev = float(np.abs(pts @ normal).max())
        if dev > FLAT:
            return f'aromatic ring {ring} is {dev:.2f} A out of plane'
    return None


def rings(adj):
    """The smallest ring through each aromatic bond (atom lists), from the aromatic bonds alone."""
    found = set()
    for p in adj:
        for q in adj[p]:
            if p > q:
                continue
            # Shortest path from q back to p that does not use the bond p-q.
            prev = {q: None}
            todo = [q]
            while todo and p not in prev:
                nxt = []
                for a in todo:
                    for c in adj[a]:
                        if (a == q and c == p) or c in prev:
                            continue
                        prev[c] = a
                        nxt.append(c)
                todo = nxt
            if p in prev:
                path = []
                a = p
                while a is not None:
                    path.append(a)
                    a = prev[a]
                found.add(tuple(sorted(path)))
    return [list(r) for r in sorted(found)]


def build_one(smi):
    from rdkit.Chem import rdMolTransforms
    mol = segment(smi)
    cids, how = embed(mol)
    if not cids:
        raise ValueError('ETKDGv3 found no conformer, also from random starting coordinates')
    ff, res = optimise(mol)
    ok = [(e, cid) for cid, (conv, e) in zip(cids, res) if conv]
    if not ok:
        raise ValueError(f'{ff} did not converge in {MAX_ITERS} steps for any of the {len(cids)} conformers')
    energy, cid = min(ok)
    conf = mol.GetConformer(cid)
    rdMolTransforms.CanonicalizeConformer(conf, ignoreHs=False)  # centroid of all atoms to the origin, principal axes along x, y, z
    pos = conf.GetPositions()
    rec = {
        'e': [a.GetSymbol() for a in mol.GetAtoms()],
        'xyz': [round(float(v), 2) + 0.0 for v in pos.reshape(-1)],
        'b': [],
        'u': [sum(1 for a in mol.GetAtoms() if a.GetIntProp('unit') == k) for k in range(UNITS)],
        'ff': ff,
        'energy': round(float(energy), 1),
        'n': len(ok),
        **({'embed': how} if how != 'ETKDGv3' else {}),
    }
    for bd in mol.GetBonds():
        o = bd.GetBondTypeAsDouble()
        rec['b'] += [bd.GetBeginAtomIdx(), bd.GetEndAtomIdx(), int(o) if o == int(o) else o]
    rec['xyz'] = [0.0 if v == 0 else v for v in rec['xyz']]  # no -0.0 in the file
    return rec, len(ok)


def build(verbose=False):
    from rdkit import RDLogger, rdBase
    RDLogger.DisableLog('rdApp.*')
    data = json.loads(MONOMERS.read_text())
    out, failed = {}, {}
    counts = {'MMFF94': 0, 'UFF': 0}
    t0 = time.time()
    for k, m in enumerate(data['monomers']):
        smi = m['smiles']
        t = time.time()
        try:
            rec, nok = build_one(smi)
            why = check(rec)
            if why:
                failed[smi] = f'segment failed a geometry check: {why}'
            else:
                out[smi] = rec
                counts[rec['ff']] += 1
        except Exception as exc:  # any RDKit refusal becomes a recorded failure, never a crash of the page
            failed[smi] = str(exc)
        if verbose:
            print(f'{k + 1:3d}/{len(data["monomers"])} {m["name"][:28]:28s} {time.time() - t:6.1f} s {"FAILED: " + failed[smi] if smi in failed else ""}',
                  file=sys.stderr)
    return {
        'about': '3D chain segments of the measured monomers, for the 3D view on the copolymer designer\'s result card. Written by '
                 'domains/polymers/export_conformers.py; see its docstring.',
        'source': data['source'] + ' Geometry computed here with RDKit from the repeat-unit SMILES in monomers.json.',
        'method': {
            'rdkit': rdBase.rdkitVersion,
            'units': UNITS,
            'caps': 'hydrogen',
            'join': 'head to tail: the second * of each repeat unit (in the canonical SMILES) bonds to the first * of the next',
            'embed': f'ETKDGv3, {NCONF} conformers, random seed {SEED}',
            'optimise': f'MMFF94 (UFF when MMFF94 lacks a parameter), at most {MAX_ITERS} steps; lowest energy kept',
            'coordinates': 'angstrom, centred on the centroid, principal axes along x, y, z, rounded to 0.01',
            'not': 'one low-energy conformer of an isolated segment in vacuum; real chains are longer, coil and pack together; the '
                   'stereocentres and double-bond geometry are the embedding\'s choice (the data give no tacticity); the network does '
                   'not use this geometry',
        },
        'fields': {'e': 'element symbols', 'xyz': 'x, y, z per atom, flattened', 'b': 'bonds: atom, atom, order (1.5 aromatic)',
                   'u': 'atoms per repeat unit, in storage order', 'ff': 'force field', 'energy': 'force-field energy, kcal/mol',
                   'n': 'converged conformers the kept one was the lowest of'},
        'counts': {'monomers': len(data['monomers']), 'segments': len(out), **counts, 'failed': len(failed)},
        'segments': out,
        'failed': failed,
        '_seconds': round(time.time() - t0),
    }


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--check', action='store_true', help='compare with the committed file instead of writing it')
    ap.add_argument('-v', '--verbose', action='store_true', help='print each monomer and its time to stderr')
    a = ap.parse_args(argv)
    out = build(a.verbose)
    seconds = out.pop('_seconds')
    text = json.dumps(out, separators=(',', ':')) + '\n'
    c = out['counts']
    print(f"{c['segments']} of {c['monomers']} monomers have a segment (MMFF94 {c['MMFF94']}, UFF {c['UFF']}), {c['failed']} failed; "
          f"{len(text) / 1024:.0f} KB; {seconds} s")
    for smi, why in out['failed'].items():
        print(f'  failed: {smi}: {why}')
    if a.check:
        same = OUT.exists() and OUT.read_text() == text
        print('committed file matches' if same else f'{OUT.name} differs from what this script makes')
        return 0 if same else 1
    OUT.write_text(text)
    print(f'wrote {OUT.relative_to(ROOT)}')
    return 0


if __name__ == '__main__':
    sys.exit(main())
