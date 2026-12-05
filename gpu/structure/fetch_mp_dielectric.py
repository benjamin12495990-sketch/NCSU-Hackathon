"""Fetches the crystal structure of every record in the Materials Project dielectric read, for train_dielectric.py.

  python -m gpu.structure.fetch_mp_dielectric                        # reads domains/insulators/work/data/mp_dielectric_2026-12-02.csv

The dielectric read (7,332 DFPT-calculated records, 2026-12-02) holds values, not structures. The structure that goes with a value
is the one its own dielectric calculation used: this asks the Materials Project API for each record's origin task
(materials/dielectric, field `origins`) and then for that task's output structure (materials/tasks, field `output.structure`).
The material's current summary structure is not used: it was relaxed again for many records (in a first try, 1,227 of 7,332 had a
different number of sites and a quarter of the rest a volume more than 5% off). Requests go in batches through curl: Python's
urllib is refused by the proxy some sessions use, and curl takes the API key on standard input (from MP_API_KEY, if set), so the key
never appears in a command line, a file or the output. Only the API is used; the Materials Project terms forbid scraping the website.

Writes gpu/data_cache/mp_dielectric/structures_<read date>.json.zip (not in git: Materials Project data, CC BY 4.0, used here
for training and not redistributed) and a .provenance.json beside it. A record is kept only when Materials Project returns exactly
one ordered structure for it (one element per site), not tagged with a licence other than BY-C, whose number of sites matches the dielectric record; the
volume must equal the dielectric record's to 1e-4 relative (it is the same calculation). Every skip is counted. Re-running with the zip present does nothing unless --force.
"""
import argparse
import csv
import datetime
import io
import json
import os
import subprocess
import sys
import zipfile
from pathlib import Path

from gpu.common import CACHE, sha256_bytes

CSV = Path(__file__).resolve().parents[2] / 'domains' / 'insulators' / 'work' / 'data' / 'mp_dielectric_2026-12-02.csv'
API = 'https://api.materialsproject.org/materials/'
BATCH = 100


def get(endpoint, query):
    url = f'{API}{endpoint}/?{query}&_limit=1000'
    key = os.environ.get('MP_API_KEY')
    args = ['curl', '-sS', '--fail', '--max-time', '300', '--retry', '3', '-H', 'accept: application/json'] + (['-H', '@-'] if key else []) + [url]
    out = subprocess.run(args, input=(f'X-API-KEY: {key}\n' if key else '').encode(), capture_output=True, check=True)
    return json.loads(out.stdout)['data']


def to_atoms(structure):
    """pymatgen Structure dict -> the JARVIS 'atoms' dict gpu/structure/graph.py reads, or None for a disordered structure."""
    elements, coords = [], []
    for s in structure['sites']:
        sp = s['species']
        if len(sp) != 1 or abs(sp[0].get('occu', 1) - 1) > 1e-6:
            return None
        elements.append(sp[0]['element'])
        coords.append([round(float(v), 8) for v in s['abc']])
    return {'lattice_mat': [[round(float(v), 8) for v in row] for row in structure['lattice']['matrix']], 'coords': coords,
            'elements': elements, 'cartesian': False}


def det3(m):
    (a, b, c), (d, e, f), (g, h, i) = m
    return a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g)


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--csv', default=str(CSV))
    ap.add_argument('--force', action='store_true')
    a = ap.parse_args(argv)
    src = Path(a.csv)
    read = src.stem.rsplit('_', 1)[-1]  # the dielectric read's date, from the file name
    out = CACHE / 'mp_dielectric' / f'structures_{read}.json.zip'
    if out.exists() and not a.force:
        print(f'{out} exists; use --force to fetch again')
        return out
    rows = list(csv.DictReader(src.open()))
    by_id = {r['material_id']: r for r in rows}
    recs, skipped = [], {'no_dielectric_doc': 0, 'licence_not_BY-C': 0, 'no_dielectric_task': 0, 'task_not_returned': 0, 'disordered': 0,
                         'nsites_differs': 0, 'volume_differs': 0}
    vol_diff = []
    ids = list(by_id)
    for s in range(0, len(ids), BATCH):
        part = ids[s:s + BATCH]
        docs = {d['material_id']: d for d in get('dielectric', f'material_ids={",".join(part)}&_fields=material_id,origins,builder_meta')}
        task_of = {}
        for mid in part:
            d = docs.get(mid)
            if d is None:
                skipped['no_dielectric_doc'] += 1; continue
            # Dielectric records carry no licence tag (null): Materials Project's own calculations are CC BY 4.0 under its Terms of Use.
            # A record tagged with anything else (BY-NC, as GNoME-derived data is) is left out.
            if (d.get('builder_meta') or {}).get('license') not in (None, 'BY-C'):
                skipped['licence_not_BY-C'] += 1; continue
            t = [o['task_id'] for o in d.get('origins') or [] if o.get('name') == 'dielectric']
            if len(t) != 1:
                skipped['no_dielectric_task'] += 1; continue
            task_of[mid] = t[0]
        tasks = {t['task_id']: t for t in get('tasks', f'task_ids={",".join(task_of.values())}&_fields=task_id,output.structure')} if task_of else {}
        for mid, tid in task_of.items():
            r, t = by_id[mid], tasks.get(tid)
            if t is None or not (t.get('output') or {}).get('structure'):
                skipped['task_not_returned'] += 1; continue
            atoms = to_atoms(t['output']['structure'])
            if atoms is None:
                skipped['disordered'] += 1; continue
            if len(atoms['elements']) != int(r['nsites']):
                skipped['nsites_differs'] += 1; continue
            dv = abs(det3(atoms['lattice_mat'])) / float(r['volume']) - 1
            vol_diff.append(dv)
            if abs(dv) > 1e-4:
                skipped['volume_differs'] += 1; continue
            recs.append({'jid': mid, 'task_id': tid, 'formula': r['formula'], 'space_group': int(r['space_group']),
                         'volume': float(r['volume']), 'e_total': float(r['e_total']), 'e_ionic': float(r['e_ionic']),
                         'e_electronic': float(r['e_electronic']), 'atoms': atoms})
        print(f'\r{min(s + BATCH, len(ids))}/{len(ids)} asked, {len(recs)} kept', end='', file=sys.stderr, flush=True)
    print(file=sys.stderr)
    body = json.dumps(recs, separators=(',', ':')).encode()
    out.parent.mkdir(parents=True, exist_ok=True)
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, 'w', zipfile.ZIP_DEFLATED) as z:
        z.writestr(zipfile.ZipInfo(f'structures_{read}.json', (2026, 1, 1, 0, 0, 0)), body)  # fixed time stamp: same records, same zip
    out.write_bytes(buf.getvalue())
    ad = sorted(abs(x) for x in vol_diff)
    prov = {'about': 'Materials Project structures for the dielectric read, fetched by gpu/structure/fetch_mp_dielectric.py. Materials Project '
                     '(A. Jain et al., APL Materials 1, 011002 (2013)), CC BY 4.0, https://creativecommons.org/licenses/by/4.0/; dielectric values '
                     'from the same read (I. Petousis et al., Scientific Data 4, 160134 (2017) describe the method). Used for training only; '
                     'not redistributed.',
            'dielectric_csv': str(src.relative_to(Path(__file__).resolve().parents[2])), 'dielectric_read': read,
            'structures_read': datetime.date.today().isoformat(), 'records_in_csv': len(rows), 'kept': len(recs), 'skipped': skipped,
            'json_sha256': sha256_bytes(body),
            'task_volume_vs_dielectric_record': {'median_abs_rel_diff': ad[len(ad) // 2] if ad else None, 'max_abs_rel_diff': ad[-1] if ad else None}}
    out.with_name(out.name + '.provenance.json').write_text(json.dumps(prov, indent=1) + '\n')
    print(json.dumps({k: prov[k] for k in ('kept', 'skipped', 'task_volume_vs_dielectric_record')}))
    return out


if __name__ == '__main__':
    main()
