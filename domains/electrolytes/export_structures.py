#!/usr/bin/env python3
"""Writes public/model/electrolytes/structures.json: the measured crystal structure of every OBELiX record that has a CIF, for the
3D view of the electrolyte designer (src/components/sim/ElectrolyteStructure.jsx).

Usage: python3 -I export_structures.py <all_cifs.zip> <processed.csv> <out structures.json>

The CIFs come with the OBELiX dataset (Therrien et al., DOI 10.1039/D5DD00441A, CC BY 4.0, LICENSE.txt in work/data), written by
pymatgen. OBELiX marks each record's CIF as 'Match' or 'Close Match' to the measured composition (processed.csv, column CIF); that
mark is copied to `match`, because a close match is the structure of a related composition, and neither is guaranteed to be the exact
experimental geometry (work/data/README.md). They are
untrusted downloads: this script only reads them as text (no CIF library, nothing executed), run it with python3 -I.

For each CIF: the cell from a, b, c, alpha, beta, gamma (pymatgen's convention), every symmetry operation applied to every listed site,
positions wrapped into the cell and merged when closer than 1e-3 (fractional), and the count of each site checked against the
multiplicity the CIF states. A structure that fails a check is left out and listed in the output's `skipped`.
Disorder is kept, not hidden: P holds, for every position the CIF fills only partly (e.g. Li 0.875) or shares between elements
(e.g. Ge 0.5 and P 0.5), its elements and occupancies ("Ge:0.5|P:0.5"); fully occupied single-element positions have ''. The page
draws each group of such positions with its elements in proportion to the occupancies and the rest empty (src/lib/electrolyteCell.js).
"""
import csv, json, math, os, re, shlex, sys, zipfile
from fractions import Fraction

MERGE = 1e-3
MAX_ATOMS = 600  # larger cells are left out (listed in `skipped`): too many spheres for a phone


def lattice(a, b, c, al, be, ga):
    al, be, ga = (math.radians(v) for v in (al, be, ga))
    cx = c * math.cos(be)
    cy = c * (math.cos(al) - math.cos(be) * math.cos(ga)) / math.sin(ga)
    cz = math.sqrt(max(c * c - cx * cx - cy * cy, 0.0))
    return [[a, 0.0, 0.0], [b * math.cos(ga), b * math.sin(ga), 0.0], [cx, cy, cz]]


def parse_op(text):
    """'-x+y, -x, z+2/3' -> three (coefficients [cx, cy, cz], translation) pairs."""
    parts = text.replace(' ', '').lower().split(',')
    if len(parts) != 3:
        raise ValueError(f'symmetry operation {text!r}')
    out = []
    for p in parts:
        coef, shift = [0, 0, 0], Fraction(0)
        terms = re.findall(r'[+-]?[^+-]+', p)
        if ''.join(terms) != p or not terms:
            raise ValueError(f'symmetry operation {text!r}')
        for t in terms:
            sign = -1 if t.startswith('-') else 1
            body = t.lstrip('+-')
            m = re.fullmatch(r'(\d+(?:\.\d+)?(?:/\d+)?)?\*?([xyz])', body)
            if m:
                k = Fraction(m.group(1)) if m.group(1) else Fraction(1)
                coef['xyz'.index(m.group(2))] += sign * k
            elif re.fullmatch(r'\d+(?:\.\d+)?(?:/\d+)?', body):
                shift += sign * Fraction(body)
            else:
                raise ValueError(f'symmetry operation {text!r}')
        out.append(([float(v) for v in coef], float(shift)))
    return out


def loops(text):
    """The CIF's loop_ blocks as (column names, rows), and its single-valued tags."""
    lines = [ln.strip() for ln in text.splitlines()]
    tags, blocks, i = {}, [], 0
    while i < len(lines):
        ln = lines[i]
        if ln == 'loop_':
            i += 1
            cols = []
            while i < len(lines) and lines[i].startswith('_'):
                cols.append(lines[i].split()[0])
                i += 1
            rows = []
            while i < len(lines) and lines[i] and not lines[i].startswith(('_', 'loop_', 'data_', '#')):
                vals = shlex.split(lines[i])
                if len(vals) != len(cols):
                    raise ValueError(f'loop row with {len(vals)} values for {len(cols)} columns')
                rows.append(dict(zip(cols, vals)))
                i += 1
            blocks.append((cols, rows))
            continue
        if ln.startswith('_'):
            bits = ln.split(None, 1)
            tags[bits[0]] = bits[1].strip().strip("'\"") if len(bits) > 1 else ''
        i += 1
    return tags, blocks


def num(v):
    x = float(re.sub(r'\(\d+\)$', '', v))  # drop a standard uncertainty such as 0.123(4)
    if not math.isfinite(x):
        raise ValueError('not a finite number')
    return x


def periodic_close(p, q):
    return all(abs(((a - b) + 0.5) % 1.0 - 0.5) < MERGE for a, b in zip(p, q))


def structure(text):
    tags, blocks = loops(text)
    L = lattice(*(num(tags[f'_cell_{k}']) for k in ('length_a', 'length_b', 'length_c', 'angle_alpha', 'angle_beta', 'angle_gamma')))
    ops = None
    for cols, rows in blocks:
        key = next((c for c in cols if c in ('_symmetry_equiv_pos_as_xyz', '_space_group_symop_operation_xyz')), None)
        if key:
            ops = [parse_op(r[key]) for r in rows]
    sites = next((rows for cols, rows in blocks if '_atom_site_fract_x' in cols), None)
    if not ops or not sites:
        raise ValueError('no symmetry operations or no atom sites')
    placed = []  # [pos, element, occupancy]
    for s in sites:
        el = re.match(r'[A-Z][a-z]?', s['_atom_site_type_symbol']).group(0)
        occ = num(s.get('_atom_site_occupancy', '1'))
        x = [num(s[f'_atom_site_fract_{k}']) for k in 'xyz']
        mine = []
        for op in ops:
            p = [(sum(cf * xv for cf, xv in zip(coef, x)) + t) % 1.0 for coef, t in op]
            p = [0.0 if v > 1 - 1e-9 else v for v in p]
            if not any(periodic_close(p, q) for q in mine):
                mine.append(p)
        mult = s.get('_atom_site_symmetry_multiplicity')
        if mult is not None and int(mult) != len(mine):
            raise ValueError(f'site {s.get("_atom_site_label")}: {len(mine)} positions, CIF says {mult}')
        placed += [[p, el, occ] for p in mine]
    # One atom per position: the element with the largest occupancy; the others are counted as mixed.
    merged = []
    for p, el, occ in placed:
        hit = next((m for m in merged if periodic_close(m['p'], p)), None)
        if hit is None:
            merged.append({'p': p, 'els': [(el, occ)]})
        else:
            hit['els'].append((el, occ))
    X, E, P = [], [], []
    for m in merged:
        m['els'].sort(key=lambda e: (-e[1], e[0]))
        X.append([round(v, 4) for v in m['p']])
        E.append(m['els'][0][0])
        full = len(m['els']) == 1 and m['els'][0][1] >= 0.999
        P.append('' if full else '|'.join(f'{e}:{round(o, 4)}' for e, o in m['els']))
    if len(X) > MAX_ATOMS:
        raise ValueError(f'{len(X)} atoms in the cell (more than {MAX_ATOMS})')
    out = {'f': tags.get('_chemical_formula_sum', ''), 'sg': tags.get('_symmetry_space_group_name_H-M', ''),
           'L': [[round(v, 4) for v in row] for row in L], 'X': X, 'E': E}
    if any(P):
        out['P'] = P
    return out


def main(zip_path, csv_path, out_path):
    with open(csv_path, newline='', encoding='utf-8') as f:
        match = {r['ID']: r['CIF'].strip() for r in csv.DictReader(f)}
    z = zipfile.ZipFile(zip_path)
    structures, skipped = {}, {}
    for name in sorted(z.namelist()):
        if not name.endswith('.cif'):
            continue
        rid = os.path.basename(name)[:-4]
        if not re.fullmatch(r'[A-Za-z0-9_-]{1,32}', rid):
            skipped[name[:40]] = 'unexpected file name'
            continue
        try:
            structures[rid] = structure(z.read(name).decode('utf-8', errors='replace'))
            structures[rid]['match'] = match.get(rid, '')
        except (ValueError, KeyError, ZeroDivisionError) as e:
            skipped[rid] = str(e)[:160]
    out = {
        'about': 'Crystal structures of the OBELiX records with a CIF (Therrien et al., OBELiX, DOI 10.1039/D5DD00441A, CC BY 4.0), written by '
                 'domains/electrolytes/export_structures.py. Per record id: f formula of the CIF, sg space group, L lattice vectors '
                 '(angstrom, rows), X fractional positions with every symmetry operation applied, E the element with the largest '
                 'occupancy at each position, P the elements and occupancies of each partly filled or shared position ("Ge:0.5|P:0.5"; '
                 'empty when fully occupied by one element; only when some are), match the OBELiX mark of the CIF against the measured composition '
                 '(Match or Close Match). Not guaranteed to be the exact experimental geometry.',
        'structures': structures,
        'skipped': skipped,
    }
    with open(out_path, 'w') as f:
        json.dump(out, f, separators=(',', ':'))
    atoms = [len(s['X']) for s in structures.values()]
    print(f'wrote {out_path}: {len(structures)} structures, {len(skipped)} skipped, {os.path.getsize(out_path)} bytes; '
          f'atoms per cell median {sorted(atoms)[len(atoms) // 2]}, max {max(atoms)}; '
          f'{sum("P" in s for s in structures.values())} with partly filled or shared sites')
    for k, v in list(skipped.items())[:12]:
        print('  skipped', k, v)


if __name__ == '__main__':
    main(*sys.argv[1:4])
