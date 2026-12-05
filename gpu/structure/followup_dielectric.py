"""Dielectric follow-up (after DEC-036): can the crystal network improve the insulator designer's own estimates?

  python -m gpu.structure.followup_dielectric --device cuda            # the test; stopped? run the same command again, it continues
  python -m gpu.structure.followup_dielectric --device cpu --quick     # pipeline check (2 epochs); decides nothing

The rule, fixed before this script was first run, is in gpu/README.md section 4 ("Follow-up: the designer's own estimates"). In short:
  1. Weight decay: train seed 11 with each of 0, 0.01, 0.05 and 0.2; keep the one with the lowest validation error (ties: the smaller).
  2. Train seeds 12 to 15 with it. Each run keeps its best epoch by validation (train_dielectric.py, the same split as DEC-036).
  3. Build every usable check of gpu/structure/dielectric_checks.json (the designer's back-test: designed compounds Materials Project has
     calculated) the way the designer builds it: the parent's stored structure (public/model/insulators/structures/), the swapped element
     put on its sites, the cell scaled to the designer's volume guess. The parent is scored on its stored structure at its own volume.
     Each check's own Materials Project structures are scored too, to measure what the built structure costs.
  4. scripts/dielectric_followup_score.mjs compares the designer's estimate (parent value + predicted change) made with the average of
     the five crystal networks against the same estimate made with the page's network, and writes the verdict.

Needs the Materials Project structures (gpu/data_cache/mp_dielectric/): if they are missing and MP_API_KEY is set, they are fetched
first (gpu/structure/fetch_mp_dielectric.py). Holds the pipeline's lock (gpu/runs/pipeline/RUNNING.lock, the same RunLock the pipelines
use) while it works: it refuses to start while a pipeline runs, and a nightly that starts meanwhile skips that night instead of
sharing the GPU or pulling new code under it.
Runs go to gpu/runs/dielectric_followup/ (gpu/runs/dielectric_followup_quick/ with --quick); git ignores both.
"""
import argparse
import datetime
import json
import math
import os
import shutil
import subprocess
import sys
from pathlib import Path

import numpy as np

from gpu.common import REPO, RUNS
from gpu.structure import train_dielectric as td
from gpu.structure import train_structure as ts
from gpu.structure.graph import build_graph, collate

CHECKS = Path(__file__).with_name('dielectric_checks.json')
STRUCTURES_DIR = REPO / 'public' / 'model' / 'insulators' / 'structures'
FULL = {'epochs': 150, 'weight_decays': (0.0, 0.01, 0.05, 0.2), 'seeds': (11, 12, 13, 14, 15), 'root': RUNS / 'dielectric_followup'}
QUICK = {'epochs': 2, 'weight_decays': (0.0, 0.05), 'seeds': (11, 12), 'root': RUNS / 'dielectric_followup_quick'}


def say(msg):
    print(f'[{datetime.datetime.now():%H:%M:%S}] {msg}', flush=True)


def find_runs(root, tag):
    d = root / 'structure'
    return sorted([p for p in d.glob(f'*_{tag}') if p.is_dir()] + [p for p in d.glob(f'*_{tag}-*') if p.is_dir()]) if d.exists() else []


def train(plan, a, tag, seed, wd):
    """One run of train_dielectric.py: skipped when finished, continued from its checkpoint when stopped, else started."""
    runs = find_runs(plan['root'], tag)
    done = [p for p in runs if (p / 'result.json').exists() and (p / 'best_model.pt').exists()]
    if done:
        say(f'{tag}: finished earlier ({done[-1].name})')
        return done[-1]
    args = ['--epochs', str(plan['epochs']), '--seed', str(seed), '--weight-decay', str(wd), '--device', a.device, '--tag', tag,
            '--no-trees', '--runs-root', str(plan['root'])] + (['--threads', str(a.threads)] if a.threads else [])
    stopped = [p for p in runs if (p / 'ckpt' / 'last.pt').exists()]
    if stopped:
        say(f'{tag}: continuing {stopped[-1].name} from its checkpoint')
        args += ['--resume', str(stopped[-1])]
    else:
        say(f'{tag}: training (seed {seed}, weight decay {wd:g}, {plan["epochs"]} epochs)')
    _, run = td.main(args)
    return run


def val_of(run):
    r = json.loads((run / 'result.json').read_text(encoding='utf-8'))
    return {'run': run.name, 'val_mae': r['cgcnn']['val']['mae'], 'best_epoch': r['cgcnn']['best_epoch_by_val'],
            'train_seconds': round(r['timing']['train_seconds'])}


def scaled(L, volume):
    f = (volume / abs(np.linalg.det(np.array(L, dtype=float)))) ** (1 / 3)
    return [[v * f for v in row] for row in L]


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--device', default='cuda')
    ap.add_argument('--threads', type=int, default=0)
    ap.add_argument('--quick', action='store_true', help='pipeline check: 2 epochs, two weight decays, two seeds; decides nothing')
    a = ap.parse_args(argv)
    plan = QUICK if a.quick else FULL
    from gpu.run_pipeline import LockBusy, RunLock
    try:
        with RunLock(RUNS / 'pipeline'):
            return run(plan, a)
    except LockBusy as e:
        sys.exit(f'not started: {e}')


def run(plan, a):
    if not td.STRUCTURES.exists():
        if not os.environ.get('MP_API_KEY'):
            sys.exit(f'{td.STRUCTURES} is missing. Set MP_API_KEY in this window first (gpu/README.md section 4 shows how), then run this again.')
        say('fetching the Materials Project structures (about 1 minute)')
        from gpu.structure import fetch_mp_dielectric
        fetch_mp_dielectric.main([])
    prov = json.loads(td.STRUCTURES.with_name(td.STRUCTURES.name + '.provenance.json').read_text(encoding='utf-8'))
    say(f'structures: {prov["kept"]} records, sha256 {prov["json_sha256"][:16]} (the 2026-12-05 read was 09e69402e4a2a89d)')
    plan['root'].mkdir(parents=True, exist_ok=True)

    # 1. weight decay, chosen on validation only
    sweep = [{'weight_decay': wd, **val_of(train(plan, a, f'fu_wd{wd:g}_s11', 11, wd))} for wd in plan['weight_decays']]
    best = min(sweep, key=lambda s: (round(s['val_mae'], 6), s['weight_decay']))
    wd = best['weight_decay']
    sel = plan['root'] / 'selection.json'
    if sel.exists() and json.loads(sel.read_text(encoding='utf-8'))['chosen_weight_decay'] != wd:
        sys.exit(f'{sel} chose another weight decay earlier; the runs have changed under it. Stopping.')
    sel.write_text(json.dumps({'rule': 'lowest validation MAE of seed 11; ties: the smaller weight decay', 'sweep': sweep,
                               'chosen_weight_decay': wd}, indent=1) + '\n')
    say('validation MAE by weight decay: ' + ', '.join(f'{s["weight_decay"]:g}: {s["val_mae"]:.4f}' for s in sweep) + f' -> {wd:g}')

    # 2. the other seeds
    seeds = [{'seed': 11, **{k: best[k] for k in ('run', 'val_mae', 'best_epoch', 'train_seconds')}}]
    for s in plan['seeds'][1:]:
        seeds.append({'seed': s, **val_of(train(plan, a, f'fu_wd{wd:g}_s{s}', s, wd))})
    runs = [plan['root'] / 'structure' / s['run'] for s in seeds]

    # 3. predictions on the designer-built structures, the parents, and the checks' own structures
    import torch
    from gpu.structure.model import CGCNN
    raw = td.load(td.STRUCTURES)
    by_jid = {r['jid']: r for r in raw}
    keep = [r for r in raw if 0 < r['e_total'] <= td.MAX_EPS]
    parts = td.make_parts(json.loads(td.HOLDOUT.read_text(encoding='utf-8')))([{'formula': ts.reduced_formula(r['atoms']['elements'])} for r in keep])
    ytr = np.array([math.log10(r['e_total']) for r, p in zip(keep, parts) if p == 'train'])
    ym, ys = float(ytr.mean()), float(ytr.std() or 1.0)
    cfg = json.loads((runs[0] / 'result.json').read_text(encoding='utf-8'))['config']
    for run in runs:
        r = json.loads((run / 'result.json').read_text(encoding='utf-8'))
        assert r['split']['sizes']['train'] == len(ytr), f'{run.name} trained on {r["split"]["sizes"]["train"]} records, not {len(ytr)}'
        assert all(r['config'][k] == cfg[k] for k in ('cutoff', 'max_neighbors', 'atom_features', 'conv', 'hidden')), run.name
    ties = cfg.get('neighbor_ties', 'first')
    graph = lambda atoms: build_graph(atoms, cfg['cutoff'], cfg['max_neighbors'], ties)  # noqa: E731
    stored = {}
    for f in sorted(STRUCTURES_DIR.glob('s*.json')):
        stored.update(json.loads(f.read_text(encoding='utf-8'))['structures'])
    checks = [c for c in json.loads(CHECKS.read_text(encoding='utf-8'))['checks'] if c['usable']]
    child_g, parent_g, real_g, real_of = [], [], [], []
    for c in checks:
        s = stored[c['parent']['id']]
        child_g.append(graph({'lattice_mat': scaled(s['L'], c['volume']), 'coords': s['X'], 'cartesian': False,
                              'elements': [c['to'] if e == c['from'] else e for e in s['E']]}))
        parent_g.append(graph({'lattice_mat': scaled(s['L'], c['parent']['volume']), 'coords': s['X'], 'elements': s['E'], 'cartesian': False}))
        ids = [m for m in c['mp'] if m in by_jid]
        real_of.append(list(range(len(real_g), len(real_g) + len(ids))))
        real_g += [graph(by_jid[m]['atoms']) for m in ids]

    def predict(model, graphs):
        out = []
        with torch.no_grad():
            for s in range(0, len(graphs), 256):
                b = {k: (torch.as_tensor(v) if k != 'n_graphs' else v) for k, v in collate(graphs[s:s + 256]).items()}
                out.append(model(b['Z'], b['src'], b['dst'], b['dist'].float(), b['batch'], b['n_graphs']).numpy())
        return np.concatenate(out) * ys + ym if out else np.zeros(0)

    P = {'child': [], 'parent': [], 'real': []}
    for run in runs:
        model = CGCNN(cfg['atom_features'], cfg['conv'], cfg['hidden'], cfg['cutoff'], atom_input=cfg.get('atom_input', 'embedding'))
        model.load_state_dict(torch.load(run / 'best_model.pt', map_location='cpu', weights_only=False))
        model.eval()
        P['child'].append(predict(model, child_g)); P['parent'].append(predict(model, parent_g)); P['real'].append(predict(model, real_g))
    rows = [{'id': c['id'], 'child': [float(p[i]) for p in P['child']], 'parent': [float(p[i]) for p in P['parent']],
             'real': [float(np.median(p[real_of[i]])) for p in P['real']] if real_of[i] else None, 'real_records': len(real_of[i])}
            for i, c in enumerate(checks)]
    out = plan['root'] / 'predictions.json'
    out.write_text(json.dumps({
        'about': 'Crystal-network predictions (log10) for the usable checks of gpu/structure/dielectric_checks.json, one value per seed: child = '
                 'the candidate built as the designer builds it, parent = the parent on its stored structure, real = median over the '
                 'check\'s own Materials Project structures. Written by gpu/structure/followup_dielectric.py; scored by '
                 'scripts/dielectric_followup_score.mjs.',
        'quick': a.quick, 'created': datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='seconds'), 'device': a.device,
        'structures_json_sha256': prov['json_sha256'], 'epochs': plan['epochs'], 'weight_decay_sweep': sweep, 'chosen_weight_decay': wd,
        'seeds': seeds, 'train_mean': ym, 'train_std': ys, 'neighbor_ties': ties, 'rows': rows}, indent=1) + '\n')
    say(f'wrote {out} ({len(rows)} checks, {sum(r["real"] is not None for r in rows)} with their own structures)')

    # 4. the verdict
    node = shutil.which('node')
    cmd = [node or 'node', str(REPO / 'scripts' / 'dielectric_followup_score.mjs'), str(out)]
    if not node:
        say('node was not found; run this to score:  node scripts/dielectric_followup_score.mjs ' + str(out))
        return out
    subprocess.run(cmd, check=True, cwd=REPO)
    return out


if __name__ == '__main__':
    main()
