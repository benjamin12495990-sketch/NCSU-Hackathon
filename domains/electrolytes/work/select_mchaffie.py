#!/usr/bin/env python3
"""Choose the rows of the McHaffie et al. table that may join OBELiX as extra TRAINING rows, and write them in OBELiX's layout.

  python3 domains/electrolytes/work/select_mchaffie.py           writes work/data/mchaffie2025_added.csv
  python3 domains/electrolytes/work/select_mchaffie.py --check   exits 1 if the committed file differs from what this script makes

Source: McHaffie, Laskowski, Iton, Bienz and See, "Experimental Li-Ion Conductivity and Crystal Structure Database and
Predictions", Caltech Data (2025), https://doi.org/10.22002/23mvv-6gk43, CC0 1.0; file ionic_conductivity_database.csv, kept
unchanged as work/data/mchaffie2025_ionic_conductivity_database.csv.

The rule, written before any model was scored with these rows (DEC-025). A row is kept only if all of these hold:
  1. its formula parses and its conductivity is a positive number (a leading tab or a phase label such as 'r-' is removed first;
     hydrates, composites and unbalanced brackets are not read);
  2. it was measured near room temperature (lowest_extrapolation_temperature_K is 'na'; the other rows are room-temperature
     values extrapolated from measurements at 353 K or hotter, a different and noisier quantity);
  3. its formula matches no OBELiX row, train or test: no OBELiX row has the same elements with every atomic fraction within
     FRACTION_TOL (a deliberately loose match, so a near-copy counts as already present);
  4. its source paper (DOI) supplied no OBELiX test row, so nothing from a test paper reaches training;
  5. it is not a repeat inside this table: a second row with the same formula, paper and conductivity is dropped (the table
     lists some compounds once per crystal-structure entry).
The OBELiX test partition is read only to apply rules 3 and 4; its conductivities are never read.
"""
import argparse
import collections
import csv
import io
import re
import sys
from pathlib import Path

DATA = Path(__file__).resolve().parent / 'data'
RAW = DATA / 'mchaffie2025_ionic_conductivity_database.csv'
OUT = DATA / 'mchaffie2025_added.csv'
FRACTION_TOL = 0.01
COLUMNS = ['ID', 'Composition', 'Ionic conductivity (S cm-1)', 'DOI', 'icsd_collectioncode', 'source_formula']

_TOKEN = re.compile(r'([A-Z][a-z]?|\(|\)|\[|\])(\d*\.?\d*)')


def parse_formula(text):
    """'LiGd(PO3)4' -> {'Li': 1.0, 'Gd': 1.0, 'P': 4.0, 'O': 12.0}. Parentheses and brackets may nest. None if unreadable.
    Whitespace (a few source cells start with a tab, some put spaces between elements) and a short phase label such as 'r-' or 'b-' are removed; a
    hydrate ('*H2O', '(H2O)' or a trailing 'H2O'), a composite ('+ 1wt% ...') or unbalanced brackets make the formula unreadable, so the
    row is not used: water in the lattice can carry charge by another mechanism, and a formula-only model cannot tell."""
    s = re.sub(r'^[^A-Z(\[]{1,3}-(?=[A-Z(\[])', '', re.sub(r'\s+', '', text))
    if re.search(r'[*·.]\(?\d*H2O|\(H2O\)|H2O\)?$', s):   # water of crystallisation, however it is written
        return None
    stack, pos = [collections.Counter()], 0
    for m in _TOKEN.finditer(s):
        if m.start() != pos:
            return None
        pos = m.end()
        tok, num = m.group(1), m.group(2)
        k = float(num) if num else 1.0
        if tok in '([':
            if num:
                return None
            stack.append(collections.Counter())
        elif tok in ')]':
            if len(stack) == 1:
                return None
            inner = stack.pop()
            for e, v in inner.items():
                stack[-1][e] += v * k
        else:
            stack[-1][tok] += k
    if pos != len(s) or len(stack) != 1 or not stack[0] or any(v <= 0 for v in stack[0].values()):
        return None
    return dict(stack[0])


def fractions(amounts):
    total = sum(amounts.values())
    return {e: v / total for e, v in amounts.items()}


def same_formula(a, b, tol=FRACTION_TOL):
    return set(a) == set(b) and all(abs(a[e] - b[e]) <= tol for e in a)


def obelix_style(amounts):
    """{'Li': 6.2, 'P': 0.8, ...} -> 'Li6.2P0.8...', in the source's element order, with no parentheses, so gpu/data.py reads it."""
    return ''.join(f'{e}{v:g}' for e, v in amounts.items())


def doi_tokens(text):
    """Lower-case DOIs in a cell; a 'https://doi.org/' or 'doi:' prefix is removed, so 'doi.org/10.1/x' and '10.1/x' are one paper."""
    out = set()
    for t in re.split(r'[|;,\s]+', text.strip().lower()):
        t = re.sub(r'^(https?://)?(dx\.)?doi\.org/|^doi:', '', t)
        if t.startswith('10.'):
            out.add(t)
    return out


def select():
    """Returns (rows to write, counts by reason)."""
    read = lambda p: list(csv.DictReader(io.StringIO(p.read_text(encoding='utf-8-sig'))))
    obelix = read(DATA / 'processed.csv')
    test_ids = {r['ID'] for r in read(DATA / 'test_idx.csv')}
    known = []          # (fractions, is_test) of every OBELiX row; conductivities are not used
    test_dois = set()
    for r in obelix:
        f = parse_formula(r['Composition'])
        assert f is not None, r['ID']
        known.append(fractions(f))
        if r['ID'] in test_ids:
            test_dois |= doi_tokens(r['DOI'])
    counts, kept, seen = collections.Counter(), [], set()
    for r in read(RAW):
        amounts = parse_formula(r['compound'])
        try:
            sigma = float(r['conductivity_siemens_per_cm'])
        except ValueError:
            sigma = float('nan')
        if amounts is None or not sigma > 0:
            counts['1 unreadable formula or conductivity'] += 1
            continue
        if r['lowest_extrapolation_temperature_K'].strip().lower() != 'na':
            counts['2 extrapolated from a hotter measurement'] += 1
            continue
        fr = fractions(amounts)
        if any(same_formula(fr, k) for k in known):
            counts['3 formula already in OBELiX'] += 1
            continue
        dois = doi_tokens(r['conductivity_doi'])
        if not dois:
            counts['4 no source DOI'] += 1
            continue
        if dois & test_dois:
            counts['4 paper supplied an OBELiX test row'] += 1
            continue
        key = (tuple(sorted((e, round(v, 6)) for e, v in fr.items())), tuple(sorted(dois)), r['conductivity_siemens_per_cm'].strip().lower())
        if key in seen:
            counts['5 repeat inside the table'] += 1
            continue
        seen.add(key)
        counts['kept'] += 1
        kept.append({'ID': f"mch-{r['icsd_collectioncode'].strip()}", 'Composition': obelix_style(amounts),
                     'Ionic conductivity (S cm-1)': r['conductivity_siemens_per_cm'].strip(), 'DOI': '|'.join(sorted(dois)),
                     'icsd_collectioncode': r['icsd_collectioncode'].strip(), 'source_formula': r['compound'].strip()})
    assert len({k['ID'] for k in kept}) == len(kept), 'ICSD codes must be unique'
    return kept, counts


def to_csv(rows):
    buf = io.StringIO()
    w = csv.DictWriter(buf, fieldnames=COLUMNS, lineterminator='\n')
    w.writeheader()
    w.writerows(rows)
    return buf.getvalue()


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--check', action='store_true', help='compare with the committed file instead of writing it')
    args = ap.parse_args(argv)
    rows, counts = select()
    text = to_csv(rows)
    for reason, n in sorted(counts.items()):
        print(f'{n:4d}  {reason}')
    if args.check:
        same = OUT.exists() and OUT.read_text(encoding='utf-8') == text
        print('committed file matches' if same else f'{OUT.name} differs from what this script makes')
        return 0 if same else 1
    OUT.write_text(text, encoding='utf-8')
    print(f'wrote {len(rows)} rows to {OUT}')
    return 0


if __name__ == '__main__':
    sys.exit(main())
