"""Outside-training rule for the SURFPRO surfactant families (cleaning_tension, cleaning_pcmc). Rule v1, fixed 2026-12-10 before evaluating it.

THE RULE
  A compound is outside the training data when fewer than MIN_SOURCES = 2 independent sources have measured this property for a similar
  compound. A source is a measurement-reference group, the same unit the model's cross-validation holds out together. Similar means a
  count-Morgan Tanimoto similarity of at least SIM = 0.5: RDKit Morgan count fingerprint, radius 2, 512 bits, counter-ions included (the
  model's own mfp_* inputs), with Tanimoto on counts = sum(min) / sum(max).

  Why: the 2026-12-10 look at the hardest surface-tension fold (DEC-039) found its error comes mostly from one paper's series that no other
  source covers. "How many independent labs have measured something like this?" is the question a lab can check and act on.

EVALUATION (pre-registered; `evaluate`)
  Errors are the nightly's own out-of-fold predictions (public/pipeline/tab_<family>.json), GroupKFold(5) on measurement-reference groups.
  Each row is flagged against the rows of the other four folds only, so its own source never supports it. Primary model: the one recipes.json
  recommends (trees for both families). The rule is adopted for a family only if BOTH hold:
    (1) MAE(flagged) - MAE(unflagged) > 0, with the whole 95% interval above 0 (2,000 resamples of whole groups, numpy default_rng(42));
    (2) between 5% and 50% of the rows are flagged.
  Also reported, deciding nothing: the same for the network and the blend; how often the nightly's 90% interval (its fixed half-width) holds
  the measured value, flagged and unflagged; and a grid of SIM in {0.4, 0.5, 0.6, 0.7} by MIN_SOURCES in {1, 2, 3}.
  cleaning_tension is not an independent test: the rule was written after looking at its errors. cleaning_pcmc is the cleaner check
  (same compounds, different property; its errors by source were not examined before this rule was fixed).

FLAGGING NEW COMPOUNDS (`flag`; fills the pilot's outside_training and interval_validated columns)
  Input: a CSV with sample_code and smiles columns. Support counts use every row of the family (what the final model trains on). Output: a
  new CSV with sample_code, outside_training (yes/no), interval_validated (yes/no), n_sources, nearest_similarity and the nearest sources'
  references, plus the 90% half-width a pilot batch uses for the recommended model's prediction (gpu/split_interval.py, DEC-041; for
  surface tension a flagged sample's width is marked NOT VALIDATED and its interval_validated is no, because the split interval was not
  adopted there, so the pilot leaves it out of the coverage test, DEC-042). The output must
  sit outside the repository or in a git-ignored folder (pilot/private/), because lab samples must never be committed. Needs RDKit
  (not part of the GPU environment; the cloud container has it).

    python -m gpu.outside_training evaluate --family cleaning_tension --out gpu/outside_training_cleaning_tension_2026-12-10.json
    python -m gpu.outside_training flag --family cleaning_tension --input pilot/private/candidates.csv --out pilot/private/flags.csv
"""
import argparse
import csv
import json
import subprocess
import sys
from pathlib import Path

import numpy as np

REPO = Path(__file__).resolve().parents[1]
FAMILIES = ('cleaning_tension', 'cleaning_pcmc')
SIM = 0.5
MIN_SOURCES = 2
NBITS, RADIUS = 512, 2
RULE = (f'outside training when fewer than {MIN_SOURCES} measurement-reference groups have measured a compound with count-Morgan '
        f'(radius {RADIUS}, {NBITS} bits) Tanimoto similarity >= {SIM}')
GRID_SIM, GRID_MIN = (0.4, 0.5, 0.6, 0.7), (1, 2, 3)
TASK_COLUMN = {'cleaning_tension': 'AW_ST_CMC', 'cleaning_pcmc': 'pCMC'}


def fingerprints(smiles):
    """Morgan count fingerprints, radius 2, 512 bits: the generator domains/cleaning/work/train_surfpro.py uses for the mfp_* inputs."""
    try:
        from rdkit import Chem, RDLogger
        from rdkit.Chem import rdFingerprintGenerator
    except ImportError:
        sys.exit('needs RDKit (pip install rdkit in a separate environment; do not add it to .venv-gpu)')
    RDLogger.DisableLog('rdApp.*')
    gen = rdFingerprintGenerator.GetMorganGenerator(radius=RADIUS, fpSize=NBITS)
    out, bad = np.zeros((len(smiles), NBITS)), []
    for i, s in enumerate(smiles):
        m = Chem.MolFromSmiles(s)
        if m is None:
            bad.append(i)
            continue
        out[i] = gen.GetCountFingerprintAsNumPy(m)
    return out, bad


def tanimoto(A, B):
    """Count Tanimoto, sum(min) / sum(max), between every row of A and every row of B. Two empty fingerprints have similarity 0."""
    from scipy.spatial.distance import cdist
    A, B = np.asarray(A, float), np.asarray(B, float)
    tot = A.sum(1)[:, None] + B.sum(1)[None, :]
    l1 = cdist(A, B, 'cityblock') if len(A) and len(B) else np.zeros((len(A), len(B)))
    mins, maxs = (tot - l1) / 2, (tot + l1) / 2      # sum(min(a, b)) and sum(max(a, b)) for non-negative counts
    return np.where(maxs > 0, mins / np.where(maxs > 0, maxs, 1), 0.0)


def support(S, train_groups, sim=SIM):
    """For each query row of the similarity matrix S (queries x training rows): the number of distinct training groups with a row at
    similarity >= sim, and the nearest similarity."""
    train_groups = np.asarray(train_groups)
    n = np.array([len(set(train_groups[S[i] >= sim].tolist())) for i in range(S.shape[0])])
    nearest = S.max(1) if S.shape[1] else np.zeros(S.shape[0])
    return n, nearest


def family_rows(family):
    """The family's labelled rows as the loader gives them (order, groups, folds), with SMILES and each group's reference DOIs."""
    from gpu.data import load
    ds = load(family)
    smiles = [lab['smiles'] for lab in ds.labels]
    rows = list(csv.DictReader(open(REPO / 'domains/cleaning/work/cleaned/surfpro_clean.csv', encoding='utf-8')))
    col = TASK_COLUMN[family]
    refs = {}
    for r in rows:
        if r[col] not in ('', None):
            refs.setdefault(int(float(r[f'group_meas_{col}'])), set()).update(r[f'meas_ref_{col}'].split('|'))
    return ds, smiles, {g: sorted(v) for g, v in refs.items()}


def check_fingerprints(ds, fp):
    """The recomputed fingerprints must equal the model's mfp_* inputs wherever the loader kept that bit."""
    cols = [(j, int(name[4:])) for j, name in enumerate(ds.features) if name.startswith('mfp_')]
    worst = max(float(np.abs(ds.X[:, j] - fp[:, b]).max()) for j, b in cols)
    if worst > 0:
        sys.exit(f'recomputed fingerprints differ from the model inputs (largest difference {worst}); RDKit version mismatch?')
    return len(cols)


def group_boot_diff(err, flag, groups, n=2000, seed=42):
    """MAE(flagged) - MAE(unflagged), with a 95% interval from resampling whole groups."""
    ug, inv = np.unique(groups, return_inverse=True)
    G = len(ug)
    ef, cf = np.bincount(inv, err * flag, G), np.bincount(inv, flag.astype(float), G)
    eu, cu = np.bincount(inv, err * ~flag, G), np.bincount(inv, (~flag).astype(float), G)
    rng = np.random.default_rng(seed)
    diffs = []
    for _ in range(n):
        p = rng.integers(0, G, G)
        if cf[p].sum() > 0 and cu[p].sum() > 0:
            diffs.append(ef[p].sum() / cf[p].sum() - eu[p].sum() / cu[p].sum())
    lo, hi = (float(x) for x in np.percentile(diffs, [2.5, 97.5]))
    return {'diff': float(err[flag].mean() - err[~flag].mean()), 'ci95': [lo, hi], 'resamples_used': len(diffs)}


def evaluate(family, out):
    from gpu.common import git_info, sha256_file, write_json_new
    ds, smiles, refs = family_rows(family)
    fp, bad = fingerprints(smiles)
    assert not bad, f'{len(bad)} training SMILES did not parse'
    n_bits_checked = check_fingerprints(ds, fp)
    S = tanimoto(fp, fp)
    folds, groups = np.asarray(ds.folds), np.asarray(ds.groups)

    export_path = REPO / 'public/pipeline' / f'tab_{family}.json'
    ex = json.loads(export_path.read_text())
    by_smiles = {}
    for r in ex['rows']:
        assert r['label']['smiles'] not in by_smiles, 'duplicate SMILES in the export'
        by_smiles[r['label']['smiles']] = r
    assert len(by_smiles) == len(smiles) == ex['rows_total'], 'export and loader disagree on the rows'
    er = [by_smiles[s] for s in smiles]
    assert all(str(r['group']) == str(g) for r, g in zip(er, groups)), 'export and loader disagree on the groups'
    assert np.allclose([r['y'] for r in er], ds.y, rtol=0, atol=6e-4), 'export and loader disagree on the labels'   # export rounds to 3 decimals
    recommended = json.loads((REPO / 'gpu/recipes.json').read_text())['tabular'][family]['recommended']

    def flags_at(sim, min_sources):
        n_src, near = np.zeros(len(smiles), int), np.zeros(len(smiles))
        for k in np.unique(folds):
            q, t = folds == k, folds != k
            n_src[q], near[q] = support(S[np.ix_(q, t)], groups[t], sim)
        return n_src < min_sources, n_src, near

    flag, n_src, near = flags_at(SIM, MIN_SOURCES)
    models = {}
    for m in ('trees', 'network', 'blend'):
        pred = np.array([r[m] for r in er], float)
        err = np.abs(pred - ds.y)
        hw = ex['interval90'][m]['half_width']
        inside = err <= hw
        models[m] = {'mae_flagged': float(err[flag].mean()), 'mae_unflagged': float(err[~flag].mean()),
                     'flagged_minus_unflagged': group_boot_diff(err, flag, groups),
                     'interval90_half_width': hw, 'coverage_flagged': float(inside[flag].mean()),
                     'coverage_unflagged': float(inside[~flag].mean())}
    p = models[recommended]
    share = float(flag.mean())
    passed = p['flagged_minus_unflagged']['ci95'][0] > 0 and 0.05 <= share <= 0.50
    err_rec = np.abs(np.array([r[recommended] for r in er], float) - ds.y)
    grid = []
    for s in GRID_SIM:
        for mn in GRID_MIN:
            f, _, _ = flags_at(s, mn)
            grid.append({'sim': s, 'min_sources': mn, 'share_flagged': float(f.mean()),
                         'mae_diff': float(err_rec[f].mean() - err_rec[~f].mean()) if 0 < f.sum() < len(f) else None})
    by_group = {}
    for g in np.unique(groups[flag]):
        by_group[int(g)] = {'rows_flagged': int((flag & (groups == g)).sum()), 'rows': int((groups == g).sum()), 'refs': refs.get(int(g), [])}
    top = sorted(by_group.items(), key=lambda kv: -kv[1]['rows_flagged'])[:10]
    result = {
        'family': family, 'rule': RULE, 'rule_version': 1, 'recommended_model': recommended,
        'pass_rule': 'adopt only if MAE(flagged) - MAE(unflagged) has its whole 95% group-bootstrap interval above 0 for the recommended model '
                     'and 5% to 50% of rows are flagged',
        'verdict': 'adopted' if passed else 'not adopted',
        'n_rows': int(len(smiles)), 'n_groups': int(len(np.unique(groups))), 'share_flagged': share, 'n_flagged': int(flag.sum()),
        'n_groups_with_a_flagged_row': len(by_group), 'n_sources_distribution': {int(k): int(v) for k, v in zip(*np.unique(n_src, return_counts=True))},
        'nearest_similarity_quartiles': [float(x) for x in np.percentile(near, [25, 50, 75])],
        'models': models, 'grid_decides_nothing': grid, 'groups_with_most_flagged_rows': dict(top),
        'inputs': {'export': str(export_path.relative_to(REPO)), 'export_sha256': sha256_file(export_path), 'export_generated': ex.get('generated'),
                   'export_trained': ex.get('trained'), 'fingerprint_bits_checked_against_model_inputs': n_bits_checked},
        'git': git_info(),
    }
    write_json_new(Path(out), result)
    d = p['flagged_minus_unflagged']
    print(f"{family}: {share:.1%} of {len(smiles)} rows flagged ({len(by_group)} groups). {recommended}: MAE flagged {p['mae_flagged']:.3f}, "
          f"unflagged {p['mae_unflagged']:.3f}, difference {d['diff']:+.3f} (95% {d['ci95'][0]:+.3f} to {d['ci95'][1]:+.3f}); "
          f"90% interval holds {p['coverage_flagged']:.0%} flagged, {p['coverage_unflagged']:.0%} unflagged -> {result['verdict']}")
    return result


def committable(path):
    """True if git would commit this path (inside the repository and not ignored)."""
    path = Path(path).resolve()
    try:
        path.relative_to(REPO)
    except ValueError:
        return False
    return subprocess.run(['git', '-C', str(REPO), 'check-ignore', '-q', str(path)]).returncode != 0


def flag(family, inp, out):
    if committable(out):
        sys.exit(f'{out} is inside the repository and not ignored by git. Lab samples go under pilot/private/ or outside the repository.')
    if Path(out).exists():
        sys.exit(f'{out} exists; refusing to overwrite')
    with open(inp, encoding='utf-8', newline='') as fh:
        cand = [r for r in csv.DictReader(fh) if any(v.strip() for v in r.values() if v)]
    missing = {'sample_code', 'smiles'} - set(cand[0] if cand else {})
    if missing:
        sys.exit(f'{inp} needs the columns sample_code and smiles (missing: {sorted(missing)})')
    qfp, bad = fingerprints([r['smiles'] for r in cand])
    if bad:
        sys.exit('these SMILES did not parse: ' + ', '.join(cand[i]['sample_code'] for i in bad))
    ds, smiles, refs = family_rows(family)
    tfp, tbad = fingerprints(smiles)
    assert not tbad
    check_fingerprints(ds, tfp)
    S = tanimoto(qfp, tfp)
    groups = np.asarray(ds.groups)
    n_src, near = support(S, groups)
    from gpu.split_interval import pilot_widths   # here, not at the top: split_interval imports this module
    model, w_flag, note_flag, w_in, note_in = pilot_widths(family)
    with open(out, 'x', encoding='utf-8', newline='') as fh:
        w = csv.writer(fh, lineterminator='\n')
        w.writerow(['sample_code', 'outside_training', 'interval_validated', 'n_sources', 'nearest_similarity', 'nearest_sources', 'rule',
                    'interval90_model', 'interval90_half_width', 'interval90_note'])
        for i, r in enumerate(cand):
            order = np.argsort(-S[i])
            near_groups = []
            for j in order:
                if S[i, j] < SIM or len(near_groups) == 3:
                    break
                if int(groups[j]) not in near_groups:
                    near_groups.append(int(groups[j]))
            names = '; '.join('/'.join(refs.get(g, [f'group {g}'])) for g in near_groups) or 'none'
            out_tr = n_src[i] < MIN_SOURCES
            # The pilot leaves a sample out of its coverage test when its interval is not validated (DEC-042).
            validated = not (out_tr and note_flag.startswith('NOT VALIDATED'))
            w.writerow([r['sample_code'], 'yes' if out_tr else 'no', 'yes' if validated else 'no', int(n_src[i]), f'{near[i]:.2f}', names,
                        f'v1 {family}', model, f'{w_flag if out_tr else w_in:.4g}', note_flag if out_tr else note_in])
    n_yes = int((n_src < MIN_SOURCES).sum())
    print(f'{len(cand)} samples: {n_yes} outside training ({RULE}); wrote {out}')


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest='cmd', required=True)
    e = sub.add_parser('evaluate')
    e.add_argument('--family', required=True, choices=FAMILIES)
    e.add_argument('--out', required=True, help='new JSON path (refused if it exists)')
    f = sub.add_parser('flag')
    f.add_argument('--family', required=True, choices=FAMILIES)
    f.add_argument('--input', required=True, help='CSV with sample_code and smiles')
    f.add_argument('--out', required=True, help='new CSV path, outside the repository or git-ignored')
    a = ap.parse_args(argv)
    if a.cmd == 'evaluate':
        evaluate(a.family, a.out)
    else:
        flag(a.family, a.input, a.out)


if __name__ == '__main__':
    main()
