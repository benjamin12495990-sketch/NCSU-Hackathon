"""Generations of tabular networks for one family: an evolutionary search over network traits, a random-search control of the
same size, and one held-out test of the survivor. Pre-registered in gpu/README.md ("Evolution on the weakest family") before
the first full run; the rule below is the one that counts.

  python -m gpu.evolve_tabular --family cleaning_tension               # the run; rerun the same command to resume
  python -m gpu.evolve_tabular --family cleaning_tension --quick       # smoke test: tiny search, 3 epochs, separate folder

Why cleaning_tension: in the 2026-12-09 nightly it is the family where the models add least over predicting the training mean
(trees 4.84 against 5.55 mN/m, 13% skill), and the only one where trees are clearly better than the network (5.22). Its network
settings were never tuned ("no agent choice yet" in gpu/train_tabular.py).

Design, with the lessons it follows (docs/DECISIONS.md):
  split      25% of the family's groups are TEST: sha256('evolve-tabular-v1:<family>:<group>') % 100 < 25. TEST rows score,
             rank, mutate and select nothing until the search is finished and every finalist is fixed (DEC-015).
  fitness    grouped 5-fold CV on the SEARCH rows (GroupKFold on the same groups): MAE of the average of 2 seeds per fold
             (single networks are noisy: LES-010).
  traits     each individual ("node") is one setting of: layers, learning rate, weight decay, loss, epochs, batch, input clip and
             the feature set (all; without the 481 fingerprint counts; also without fragment counts). log1p of skewed inputs
             (log1pAuto) was dropped after the smoke test: gpu.train_tabular.Prep turns a validation value below -1 in a column
             whose training values were all >= 0 into NaN, so those individuals cannot be scored. An individual with any
             non-finite prediction is recorded as failed and ranked last.
  evolution  generation 0 = the family's current settings + 11 random individuals. Each later generation: the best two so far
             survive as parents, and 8 children each change two traits of a parent (a neighbouring value, a random jump 20% of
             the time; gpu.pipeline.evolve.mutate). 4 later generations: 44 individuals.
  control    random search of the same size: generation 0 plus 32 more random individuals (DEC-007). An individual met by both
             arms is trained once and counted in both.
  finalists  the evolution winner, the random-search winner and the current settings, each retrained on all SEARCH rows on
             5 fresh seeds (21 + 101 i) with its own epochs, averaged, scored once on TEST (DEC-015, LES-013: no finalist gets
             more epochs than its own setting). Trees: the strongest tree model of gpu.baselines_tabular's zoo by the same search
             CV, fitted on all SEARCH rows, scored on TEST. The best ridge and the training mean are shown for reference.
  rule       primary: evolved network minus trees, TEST MAE difference, 2,000 bootstrap resamples of whole TEST groups (numpy
             default_rng(42)); "better" only if the whole 95% interval is below 0. Secondary, same test: evolved vs the current
             settings; evolved vs the random-search winner; blend (0.5 evolved + 0.5 trees, no fitted weight) vs trees.
             The search curve is optimistic by construction (best of many on the same rows); only the TEST lines count. A result
             changes gpu/recipes.json only through a reviewed commit.
  caveat     TEST rows were inside the nightly's 5-fold CV, which chose "trees" for this family; nothing in this run was chosen
             on them, but they are not rows nobody has ever looked at.

Resumable and write-once: each individual is stored once by its traits (individuals/<id>.json + .npz); a rerun of the same
command reuses everything stored and proposes exactly the same generations. The script refuses to resume if this file changed
since the run began. Holds the pipeline lock (gpu/runs/pipeline/RUNNING.lock), so it never shares a machine with a nightly.
Runs go to gpu/runs/evolve_tabular/ (git ignores gpu/runs/).
"""
import argparse
import hashlib
import json
import sys
import time
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np

from gpu.common import RUNS, git_info, hardware, now_iso, sha256_file, write_json_new
from gpu.pipeline.evolve import gkey, mutate, random_genes

RULE_SALT = 'evolve-tabular-v1'
TEST_SHARE = 25
FOLDS = 5
SPACE = {
    'hidden': ['32', '64', '64x32', '128', '128x64', '128x64x32', '256', '256x128'],
    'lr': [5e-4, 1e-3, 2e-3, 4e-3, 8e-3],
    'decay': [0.0, 1e-4, 1e-3, 1e-2, 3e-2, 1e-1],
    'loss': ['squared', 'huber'],
    'epochs': [50, 100, 200, 300],
    'batch': [16, 32, 64],
    'inputClip': [0, 3, 5],
    'log1pAuto': [False],   # True gives NaN predictions here (see the docstring); kept as a fixed trait so the genes stay complete
    'features': ['all', 'no_fingerprint', 'core_descriptors'],
}
FULL = dict(population=12, generations=4, children=8, search_seeds=[11, 112], final_seeds=[21 + 101 * i for i in range(5)], epoch_cap=None)
QUICK = dict(population=4, generations=1, children=2, search_seeds=[11], final_seeds=[21, 122], epoch_cap=3)


def feature_mask(names, choice):
    fp = np.array([n.startswith('mfp_') for n in names])
    frag = np.array([n.startswith('fr_') for n in names])
    if choice == 'all':
        return np.ones(len(names), bool)
    if choice == 'no_fingerprint':
        return ~fp
    if choice == 'core_descriptors':
        return ~fp & ~frag
    raise ValueError(choice)


def space_for(names):
    """The feature-set trait exists only where there are fingerprint columns to leave out."""
    s = dict(SPACE)
    if not any(n.startswith('mfp_') for n in names):
        s['features'] = ['all']
    return s


def default_genes(family):
    from gpu.train_tabular import BASE, FAMILY_DEFAULTS
    c = {**BASE, **FAMILY_DEFAULTS[family]}
    g = {'hidden': 'x'.join(str(h) for h in c['hidden']), 'lr': c['lr'], 'decay': c['decay'], 'loss': c['loss'], 'epochs': c['epochs'],
         'batch': c['batch'], 'inputClip': c['inputClip'], 'log1pAuto': bool(c['log1pAuto']), 'features': 'all'}
    for k, v in g.items():
        assert v in SPACE[k], f'the current setting {k}={v} is not in the search space'
    return g


def config_of(genes, family, epoch_cap=None):
    from gpu.train_tabular import BASE, FAMILY_DEFAULTS
    c = {**BASE, **FAMILY_DEFAULTS[family]}
    c.update(hidden=[int(h) for h in genes['hidden'].split('x')], lr=float(genes['lr']), decay=float(genes['decay']), loss=genes['loss'],
             epochs=int(genes['epochs']), batch=int(genes['batch']), inputClip=genes['inputClip'], log1pAuto=bool(genes['log1pAuto']))
    if epoch_cap:
        c['epochs'] = min(c['epochs'], epoch_cap)
    return c


def ind_id(genes):
    return 'i_' + hashlib.sha256(gkey(genes).encode()).hexdigest()[:10]


def test_mask(groups, family):
    return np.array([int(hashlib.sha256(f'{RULE_SALT}:{family}:{g}'.encode()).hexdigest(), 16) % 100 < TEST_SHARE for g in groups])


_DS = {}


def _data(family):
    if family not in _DS:
        from gpu.data import group_kfold, load
        ds = load(family)
        test = test_mask([str(g) for g in ds.groups], family)
        s = ~test
        _DS[family] = dict(ds=ds, test=test, Xs=ds.X[s], ys=ds.y[s], gs=ds.groups[s], folds=group_kfold(ds.groups[s], FOLDS),
                           Xt=ds.X[test], yt=ds.y[test], gt=ds.groups[test],
                           data_hash=hashlib.sha256(np.ascontiguousarray(ds.X).tobytes() + np.ascontiguousarray(ds.y).tobytes()).hexdigest()[:16])
    return _DS[family]


def _init_worker():
    import torch
    torch.set_num_threads(1)


def fit_predict(genes, family, Xtr, ytr, evals, seeds, ckpt_dir, unit, data_hash, epoch_cap):
    """Trains one bank (one member per seed) with gpu.train_tabular.train_unit; returns the seed average per eval set."""
    import torch
    from gpu.train_tabular import BANK_KEYS, train_unit
    cfg = config_of(genes, family, epoch_cap)
    spec = {'shared': {k: cfg[k] for k in BANK_KEYS}, 'members': [(0, s) for s in seeds]}
    ident = hashlib.sha256(json.dumps([gkey(genes), seeds, unit, data_hash, epoch_cap]).encode()).hexdigest()
    Path(ckpt_dir).mkdir(parents=True, exist_ok=True)
    preds, _, seconds, _ = train_unit(unit, spec, [cfg], Xtr, ytr, evals, torch.device('cpu'), torch.float32, Path(ckpt_dir), ident, 0, 0)
    return {k: np.asarray(v).mean(0) for k, v in preds.items()}, seconds


def evaluate(task):
    """One individual: grouped CV on the SEARCH rows. Write-once: an individual already stored is read back, not retrained."""
    family, root, genes, seeds, epoch_cap = task
    iid = ind_id(genes)
    out = Path(root) / 'individuals' / f'{iid}.json'
    if out.exists():
        return json.loads(out.read_text())
    d = _data(family)
    m = feature_mask(d['ds'].features, genes['features'])
    X, y, folds = d['Xs'][:, m], d['ys'], d['folds']
    oof, secs, t0 = np.zeros(len(y)), 0.0, time.time()
    for f in range(FOLDS):
        tr, va = folds != f, folds == f
        p, s = fit_predict(genes, family, X[tr], y[tr], {'va': X[va]}, seeds, Path(root) / 'ckpt' / iid, f'fold{f}', d['data_hash'], epoch_cap)
        oof[va] = p['va']
        secs += s
    err = np.abs(oof - y)
    bad = int((~np.isfinite(oof)).sum())
    res = {'id': iid, 'genes': genes, 'cv_mae': None if bad else float(err.mean()),
           'fold_mae': None if bad else [float(err[folds == f].mean()) for f in range(FOLDS)], 'nonfinite_predictions': bad,
           'n_rows': int(len(y)), 'n_features': int(m.sum()), 'seeds': seeds, 'epoch_cap': epoch_cap, 'train_seconds': round(secs, 1),
           'wall_seconds': round(time.time() - t0, 1), 'finished': now_iso()}
    npz = out.with_suffix('.npz')
    npz.parent.mkdir(parents=True, exist_ok=True)
    if not npz.exists():
        np.savez(npz, oof=oof)
    write_json_new(out, res)
    return res


def score(r):
    """Ranking value: CV MAE, or infinity for a failed individual."""
    return r['cv_mae'] if r.get('cv_mae') is not None else float('inf')


def boot_cmp(a, b, y, groups, n=2000, seed=42):
    """MAE(a) - MAE(b) on the same rows, with a 95% interval from resampling whole groups (pipeline convention)."""
    ug, inv = np.unique(groups, return_inverse=True)
    G = len(ug)
    sa, sb, cnt = (np.bincount(inv, w, G) for w in (np.abs(a - y), np.abs(b - y), np.ones(len(y))))
    rng = np.random.default_rng(seed)
    diffs = np.empty(n)
    for r in range(n):
        pick = rng.integers(0, G, G)
        diffs[r] = (sa[pick].sum() - sb[pick].sum()) / cnt[pick].sum()
    lo, hi = (float(x) for x in np.percentile(diffs, [2.5, 97.5]))
    diff = float(np.abs(a - y).mean() - np.abs(b - y).mean())
    verdict = 'first clearly better' if hi < 0 else 'second clearly better' if lo > 0 else 'not distinguishable'
    return {'diff': diff, 'ci95': [lo, hi], 'verdict': verdict, 'n_rows': int(len(y)), 'n_groups': int(G)}


def describe(genes, base):
    diff = [f'{k} {genes[k]}' for k in genes if genes[k] != base[k]]
    return ', '.join(diff) if diff else 'the current settings'


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--family', required=True)
    ap.add_argument('--quick', action='store_true', help='smoke test: tiny search, 3 epochs, separate folder')
    ap.add_argument('--workers', type=int, default=4, help='parallel CPU processes for the search (one thread each)')
    ap.add_argument('--threads', type=int, default=4, help='threads for the tree models')
    ap.add_argument('--root', help='run folder (default gpu/runs/evolve_tabular/<family>_v1, or <family>_quick with --quick)')
    a = ap.parse_args(argv)
    from gpu.run_pipeline import LockBusy, RunLock
    try:
        with RunLock(RUNS / 'pipeline'):
            return run(a)
    except LockBusy as e:
        sys.exit(f'not started: {e}')


def run(a):
    plan = QUICK if a.quick else FULL
    root = Path(a.root) if a.root else RUNS / 'evolve_tabular' / (f'{a.family}_quick' if a.quick else f'{a.family}_v1')
    root.mkdir(parents=True, exist_ok=True)
    me = Path(__file__).resolve()
    start = root / 'started.json'
    if start.exists():
        s = json.loads(start.read_text())
        if s['script_sha256'] != sha256_file(me):
            sys.exit(f'{me.name} changed since this run began ({start}); the rule is frozen for a run. Use a new --root.')
    else:
        write_json_new(start, {'family': a.family, 'plan': plan, 'script_sha256': sha256_file(me), 'git': git_info(), 'started': now_iso(),
                               'hardware': hardware(), 'rule_salt': RULE_SALT, 'test_share_percent': TEST_SHARE})
    d = _data(a.family)
    ds = d['ds']
    space = space_for(ds.features)
    base = default_genes(a.family)
    split = {'n_rows': int(len(ds.y)), 'n_groups': int(len(set(ds.groups.tolist()))), 'search_rows': int((~d['test']).sum()),
             'test_rows': int(d['test'].sum()), 'test_groups': sorted({str(g) for g in d['gt'].tolist()}), 'data_hash': d['data_hash']}
    sp = root / 'split.json'
    if sp.exists():
        if json.loads(sp.read_text())['data_hash'] != split['data_hash']:
            sys.exit('the data changed since this run began; use a new --root')
    else:
        write_json_new(sp, split)
    print(f'{a.family}: {split["search_rows"]} SEARCH rows, {split["test_rows"]} TEST rows in {len(split["test_groups"])} groups', flush=True)

    mut_space = {k: v for k, v in space.items() if len(v) > 1}
    rng = lambda arm, gen: np.random.default_rng(int(hashlib.sha256(f'{RULE_SALT}:{a.family}:{arm}:{gen}'.encode()).hexdigest()[:12], 16))  # noqa: E731
    tasks = lambda gl: [(a.family, str(root), g, plan['search_seeds'], plan['epoch_cap']) for g in gl]  # noqa: E731
    lineage = {'evolution': [], 'random': []}

    with ProcessPoolExecutor(max_workers=a.workers, initializer=_init_worker) as pool:
        def run_set(genes_list):
            uniq = {ind_id(g): g for g in genes_list}
            res = {r['id']: r for r in pool.map(evaluate, tasks(list(uniq.values())))}
            return [res[ind_id(g)] for g in genes_list]

        r0 = rng('gen0', 0)
        gen0, tries = [dict(base)], 0
        while len(gen0) < plan['population'] and tries < 1000:
            tries += 1
            g = random_genes(r0, space)
            if gkey(g) not in {gkey(x) for x in gen0}:
                gen0.append(g)
        t0 = time.time()
        for r in run_set(gen0):
            for arm in lineage:
                lineage[arm].append({'gen': 0, 'parent': None, **r})
        print(f'generation 0: {len(gen0)} individuals, best {min(score(r) for r in lineage["evolution"]):.3f} ({time.time() - t0:.0f} s)', flush=True)

        for gen in range(1, plan['generations'] + 1):
            ranked = sorted(lineage['evolution'], key=lambda r: (score(r), r['id']))
            parents = ranked[:2]
            seen = {gkey(r['genes']) for r in lineage['evolution']}
            re_, kids, tries = rng('evolution', gen), [], 0
            while len(kids) < plan['children'] and tries < 400:
                tries += 1
                par = parents[len(kids) % len(parents)]
                g = mutate(par['genes'], re_, space=mut_space)
                if gkey(g) in seen or gkey(g) in {gkey(k[0]) for k in kids}:
                    continue
                kids.append((g, par['id']))
            rr, rand, tries = rng('random', gen), [], 0
            seen_r = {gkey(r['genes']) for r in lineage['random']}
            while len(rand) < plan['children'] and tries < 1000:
                tries += 1
                g = random_genes(rr, space)
                if gkey(g) in seen_r or gkey(g) in {gkey(x) for x in rand}:
                    continue
                rand.append(g)
            t0 = time.time()
            out = run_set([k[0] for k in kids] + rand)
            for (g, par), r in zip(kids, out[:len(kids)]):
                lineage['evolution'].append({'gen': gen, 'parent': par, **r})
            for r in out[len(kids):]:
                lineage['random'].append({'gen': gen, 'parent': None, **r})
            be = min(score(r) for r in lineage['evolution'])
            br = min(score(r) for r in lineage['random'])
            print(f'generation {gen}: best so far evolution {be:.3f}, random {br:.3f} ({time.time() - t0:.0f} s)', flush=True)

    def best(arm):
        return min(lineage[arm], key=lambda r: (score(r), r['id']))

    curve = {arm: [None if not np.isfinite(v) else float(v) for v in np.minimum.accumulate([score(r) for r in lineage[arm]])] for arm in lineage}
    frozen = root / 'search_done.json'
    summary = {'evolution_winner': best('evolution'), 'random_winner': best('random'), 'current_settings': next(r for r in lineage['evolution'] if r['genes'] == base),
               'n_evaluated': {arm: len(v) for arm, v in lineage.items()}, 'n_failed': {arm: sum(r['cv_mae'] is None for r in v) for arm, v in lineage.items()},
               'best_so_far_curve': curve, 'lineage': lineage, 'frozen': now_iso()}
    if frozen.exists():
        prev = json.loads(frozen.read_text())
        if prev['evolution_winner']['id'] != summary['evolution_winner']['id'] or prev['random_winner']['id'] != summary['random_winner']['id']:
            sys.exit('the search gave different winners from the frozen search_done.json; refusing to continue')
    else:
        write_json_new(frozen, summary)
    print(f'search frozen: evolution winner {summary["evolution_winner"]["cv_mae"]:.3f} ({describe(summary["evolution_winner"]["genes"], base)}); '
          f'random winner {summary["random_winner"]["cv_mae"]:.3f}; current settings {summary["current_settings"]["cv_mae"]:.3f}', flush=True)
    return finalists(a, plan, root, d, base, summary)


def finalists(a, plan, root, d, base, summary):
    """Only now are TEST rows used: every finalist and the tree model were fixed by the search CV above."""
    out_path = root / 'result.json'
    if out_path.exists():
        print(f'already scored: {out_path}')
        return json.loads(out_path.read_text())
    ds = d['ds']
    preds, info = {}, {}
    fin = {'evolved': summary['evolution_winner']['genes'], 'random_search': summary['random_winner']['genes'], 'current_settings': base}
    for name, genes in fin.items():
        m = feature_mask(ds.features, genes['features'])
        p, secs = fit_predict(genes, a.family, d['Xs'][:, m], d['ys'], {'test': d['Xt'][:, m]}, plan['final_seeds'], root / 'final' / name,
                              'final', d['data_hash'], plan['epoch_cap'])
        preds[name] = p['test']
        info[name] = {'genes': genes, 'differs_from_current': describe(genes, base), 'search_cv_mae': float(next(
            r['cv_mae'] for r in summary['lineage']['evolution'] + summary['lineage']['random'] if r['genes'] == genes)),
            'final_seeds': plan['final_seeds'], 'train_seconds': round(secs, 1)}
        print(f'  finalist {name}: trained on {len(d["ys"])} rows, {len(plan["final_seeds"])} seeds', flush=True)

    from gpu.baselines_tabular import model_zoo
    zoo = model_zoo(ds, a.threads, 11)
    if a.quick:
        zoo = {k: v for k, v in zoo.items() if k in ('mean', 'ridge_alpha10', 'extratrees_leaf3_mf0.5')}
    cv = {}
    for name, (grp, make) in zoo.items():
        oof = np.zeros(len(d['ys']))
        for f in range(FOLDS):
            tr, va = d['folds'] != f, d['folds'] == f
            oof[va] = make().fit(d['Xs'][tr], d['ys'][tr]).predict(d['Xs'][va])
        cv[name] = {'group': grp, 'search_cv_mae': float(np.abs(oof - d['ys']).mean())}
    pick = {grp: min((n for n in cv if cv[n]['group'] == grp), key=lambda n: cv[n]['search_cv_mae']) for grp in ('trees', 'linear', 'mean')}
    for grp, name in pick.items():
        preds[grp] = zoo[name][1]().fit(d['Xs'], d['ys']).predict(d['Xt'])
        info[grp] = {'model': name, 'search_cv_mae': cv[name]['search_cv_mae']}
    preds['blend'] = 0.5 * preds['evolved'] + 0.5 * preds['trees']

    y, g = d['yt'], d['gt']
    test_mae = {k: float(np.abs(v - y).mean()) for k, v in preds.items()}
    rule = {'primary_evolved_vs_trees': boot_cmp(preds['evolved'], preds['trees'], y, g),
            'evolved_vs_current_settings': boot_cmp(preds['evolved'], preds['current_settings'], y, g),
            'evolved_vs_random_search': boot_cmp(preds['evolved'], preds['random_search'], y, g),
            'blend_vs_trees': boot_cmp(preds['blend'], preds['trees'], y, g),
            'current_settings_vs_trees': boot_cmp(preds['current_settings'], preds['trees'], y, g)}
    result = {'family': a.family, 'quick': bool(a.quick), 'test_mae': test_mae, 'rule': rule, 'models': info, 'tree_zoo_search_cv': cv,
              'n_evaluated': summary['n_evaluated'], 'best_so_far_curve': summary['best_so_far_curve'],
              'split': json.loads((root / 'split.json').read_text()), 'started': json.loads((root / 'started.json').read_text()),
              'scored': now_iso(), 'git_at_scoring': git_info()}
    np.savez(root / 'test_predictions.npz', y=y, groups=g, **preds)
    write_json_new(out_path, result)
    print('TEST MAE: ' + ', '.join(f'{k} {v:.3f}' for k, v in test_mae.items()))
    for k, v in rule.items():
        print(f'  {k}: {v["diff"]:+.3f} (95% {v["ci95"][0]:+.3f} to {v["ci95"][1]:+.3f}) {v["verdict"]}')
    return result


if __name__ == '__main__':
    main()
