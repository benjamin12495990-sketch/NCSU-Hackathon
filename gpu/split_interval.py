"""Split 90% interval for the SURFPRO families: one width for compounds the outside-training rule flags (DEC-040), one for the rest.
Rule v1, fixed 2026-12-10 before evaluating it.

THE RULE
  Two half-widths per family and model, from absolute out-of-fold residuals: the split-conformal quantile (the ceil((n+1) * 0.9)-th
  smallest, gpu.pipeline.analyze._q, the nightly's own) over the flagged rows, and the same over the unflagged rows. A stratum with fewer
  than MIN_ROWS = 30 calibration rows uses the unsplit quantile instead (counted in the result). The interval is prediction +/- width.

  Why: the nightly's single interval held 70% of flagged surface-tension values against 94% of the rest (DEC-040). A pilot batch of
  new compounds, most of them flagged, would then fail the pilot's coverage gate about a third of the time from calibration alone.

EVALUATION (pre-registered; cross-conformal, the nightly's method with two strata)
  Errors: the nightly's out-of-fold predictions (public/pipeline/tab_<family>.json), GroupKFold(5) on measurement-reference groups.
  Flags: as in DEC-040, each row against the rows of the other folds. For each fold k, both widths come from the rows of the other
  folds only, and are applied to fold k; coverage is pooled over folds. Primary model: the recommended one (trees for both families).
  The split interval is adopted for a family only if ALL hold, for the recommended model:
    (1) coverage of flagged rows >= 0.85;
    (2) coverage of unflagged rows >= 0.85;
    (3) neither stratum is clearly below 90%: the upper end of each stratum's 95% coverage interval (2,000 resamples of whole groups,
        numpy default_rng(42)) is at least 0.90.
  "Better than the single interval on flagged rows" is reported but is not a criterion: a wider interval can only hold more of them.
  Also reported, deciding nothing: the network and the blend; mean widths; the widths fitted on all rows (what a pilot batch would use);
  and the chance that a 10-sample pilot batch of flagged compounds fails the pilot's coverage gate (6 or fewer of 10 inside).
  Known simplification: a calibration row's flag was computed against the other folds, which include the fold being tested.

    python -m gpu.split_interval --family cleaning_tension --out gpu/split_interval_cleaning_tension_2026-12-10.json
"""
import argparse
import json
from math import comb
from pathlib import Path

import numpy as np

from gpu import outside_training as O
from gpu.pipeline.analyze import _q

LEVEL = 0.9
MIN_ROWS = 30
REPO = O.REPO
# The committed results (DEC-041). The flag command reads the widths a pilot batch should use from these.
RESULTS = {'cleaning_tension': 'gpu/split_interval_cleaning_tension_2026-12-10.json', 'cleaning_pcmc': 'gpu/split_interval_cleaning_pcmc_2026-12-10.json'}


def pilot_widths(family):
    """The 90% half-widths for the recommended model's predictions, fitted on all rows (DEC-041), as
    (model, flagged width, flagged note, unflagged width, unflagged note). Where the split interval was not adopted, every sample gets the
    single width and a flagged sample's note says that its interval is not validated."""
    r = json.loads((REPO / RESULTS[family]).read_text())
    model = r['recommended_model']
    m = r['models'][model]
    w = m['half_width_fitted_on_all_rows']
    if r['verdict'] == 'adopted':
        return model, w['flagged'], 'split interval, flagged width (DEC-041)', w['unflagged'], 'split interval, unflagged width (DEC-041)'
    cov = m['single_interval']['flagged']['coverage']
    return (model, w['single'], f'NOT VALIDATED: the single interval held {cov:.0%} of flagged rows in cross-validation (DEC-041)',
            w['single'], 'single interval (the nightly method)')


def oof(family):
    """Rows as the loader gives them, the nightly's out-of-fold predictions per model, the export's interval, and the DEC-040 flags."""
    ds, smiles, refs = O.family_rows(family)
    fp, bad = O.fingerprints(smiles)
    assert not bad
    O.check_fingerprints(ds, fp)
    S = O.tanimoto(fp, fp)
    folds, groups = np.asarray(ds.folds), np.asarray(ds.groups)
    n_src = np.zeros(len(smiles), int)
    for k in np.unique(folds):
        q, t = folds == k, folds != k
        n_src[q], _ = O.support(S[np.ix_(q, t)], groups[t])
    flag = n_src < O.MIN_SOURCES
    export_path = REPO / 'public/pipeline' / f'tab_{family}.json'
    ex = json.loads(export_path.read_text())
    by = {r['label']['smiles']: r for r in ex['rows']}
    assert len(by) == len(smiles) == ex['rows_total']
    er = [by[s] for s in smiles]
    assert all(str(r['group']) == str(g) for r, g in zip(er, groups))
    assert np.allclose([r['y'] for r in er], ds.y, rtol=0, atol=6e-4)
    preds = {m: np.array([r[m] for r in er], float) for m in ('trees', 'network', 'blend')}
    return ds, folds, groups, flag, preds, ex, export_path


def widths(res, flag):
    """(flagged width, unflagged width, unsplit width, list of strata that fell back to the unsplit width)."""
    a = np.abs(res)
    whole = _q(a, LEVEL)
    fell = []
    out = []
    for name, m in (('flagged', flag), ('unflagged', ~flag)):
        if m.sum() < MIN_ROWS:
            fell.append(name)
            out.append(whole)
        else:
            out.append(_q(a[m], LEVEL))
    return out[0], out[1], whole, fell


def cross_conformal(res, flag, folds):
    """Per row: the split width and the unsplit width, each fitted on the other folds."""
    w_split, w_single, fallbacks = np.zeros(len(res)), np.zeros(len(res)), []
    for k in np.unique(folds):
        t, q = folds != k, folds == k
        wf, wu, whole, fell = widths(res[t], flag[t])
        w_split[q] = np.where(flag[q], wf, wu)
        w_single[q] = whole
        fallbacks += [f'fold {int(k)}: {s}' for s in fell]
    return w_split, w_single, fallbacks


def boot_coverage(inside, groups, n=2000, seed=42):
    """Coverage with a 95% interval from resampling whole groups."""
    ug, inv = np.unique(groups, return_inverse=True)
    G = len(ug)
    s, c = np.bincount(inv, inside.astype(float), G), np.bincount(inv, minlength=G).astype(float)
    rng = np.random.default_rng(seed)
    vals = []
    for _ in range(n):
        p = rng.integers(0, G, G)
        if c[p].sum() > 0:
            vals.append(s[p].sum() / c[p].sum())
    lo, hi = (float(x) for x in np.percentile(vals, [2.5, 97.5]))
    return {'coverage': float(inside.mean()), 'ci95': [lo, hi], 'n_rows': int(len(inside)), 'n_groups': int(G)}


def gate_fail_probability(p, n=10, fail_at_or_below=6):
    """Chance that n samples with true coverage p give fail_at_or_below or fewer inside (the pilot's coverage gate for n = 10)."""
    return float(sum(comb(n, k) * p ** k * (1 - p) ** (n - k) for k in range(fail_at_or_below + 1)))


def evaluate(family, out):
    from gpu.common import git_info, sha256_file, write_json_new
    ds, folds, groups, flag, preds, ex, export_path = oof(family)
    recommended = json.loads((REPO / 'gpu/recipes.json').read_text())['tabular'][family]['recommended']
    models = {}
    for m, pred in preds.items():
        res = pred - ds.y
        w_split, w_single, fallbacks = cross_conformal(res, flag, folds)
        ins_split, ins_single = np.abs(res) <= w_split, np.abs(res) <= w_single
        wf, wu, whole, fell = widths(res, flag)
        r = {
            'flagged': boot_coverage(ins_split[flag], groups[flag]),
            'unflagged': boot_coverage(ins_split[~flag], groups[~flag]),
            'all_rows': float(ins_split.mean()),
            'single_interval': {'flagged': boot_coverage(ins_single[flag], groups[flag]),
                                'unflagged': float(ins_single[~flag].mean()), 'all_rows': float(ins_single.mean())},
            'mean_half_width': {'flagged': float(w_split[flag].mean()), 'unflagged': float(w_split[~flag].mean()),
                                'single': float(w_single.mean())},
            'fallbacks': fallbacks,
            'half_width_fitted_on_all_rows': {'flagged': wf, 'unflagged': wu, 'single': whole, 'fallbacks': fell},
        }
        r['pilot_gate_fail_probability_10_flagged_samples'] = {
            'single': gate_fail_probability(r['single_interval']['flagged']['coverage']),
            'split': gate_fail_probability(r['flagged']['coverage'])}
        models[m] = r
    p = models[recommended]
    checks = {'flagged_coverage_at_least_0.85': p['flagged']['coverage'] >= 0.85,
              'unflagged_coverage_at_least_0.85': p['unflagged']['coverage'] >= 0.85,
              'no_stratum_clearly_below_0.90': p['flagged']['ci95'][1] >= 0.90 and p['unflagged']['ci95'][1] >= 0.90}
    result = {
        'family': family, 'rule_version': 1, 'level': LEVEL, 'recommended_model': recommended,
        'strata': 'flagged / unflagged by the DEC-040 outside-training rule, each row against the other folds',
        'pass_rule': 'adopt only if, for the recommended model, flagged coverage >= 0.85, unflagged coverage >= 0.85, and the upper end of '
                     'each stratum\'s 95% group-bootstrap coverage interval is >= 0.90 (cross-conformal over the nightly folds)',
        'checks': checks, 'verdict': 'adopted' if all(checks.values()) else 'not adopted',
        'n_rows': int(len(flag)), 'n_flagged': int(flag.sum()), 'models': models,
        'inputs': {'export': str(export_path.relative_to(REPO)), 'export_sha256': sha256_file(export_path),
                   'export_generated': ex.get('generated'), 'export_trained': ex.get('trained')},
        'git': git_info(),
    }
    write_json_new(Path(out), result)
    hw = p['half_width_fitted_on_all_rows']
    print(f"{family} ({recommended}): flagged coverage {p['flagged']['coverage']:.1%} (95% {p['flagged']['ci95'][0]:.1%} to "
          f"{p['flagged']['ci95'][1]:.1%}), unflagged {p['unflagged']['coverage']:.1%} (95% {p['unflagged']['ci95'][0]:.1%} to "
          f"{p['unflagged']['ci95'][1]:.1%}); single interval on flagged rows {p['single_interval']['flagged']['coverage']:.1%}. "
          f"Widths on all rows: flagged {hw['flagged']:.3g}, unflagged {hw['unflagged']:.3g}, single {hw['single']:.3g} -> {result['verdict']}")
    return result


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--family', required=True, choices=O.FAMILIES)
    ap.add_argument('--out', required=True, help='new JSON path (refused if it exists)')
    a = ap.parse_args(argv)
    evaluate(a.family, a.out)


if __name__ == '__main__':
    main()
