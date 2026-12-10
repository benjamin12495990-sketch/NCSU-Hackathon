"""The split interval's pieces (gpu/split_interval.py).  python -m gpu.tests.test_split_interval"""
import numpy as np

from gpu import split_interval as SI
from gpu.pipeline.analyze import _q


def test_gate_fail_probability_matches_the_pilot_threshold():
    assert SI.gate_fail_probability(0.9) < 0.02                      # the pilot's false-fail bound at nominal coverage
    assert abs(SI.gate_fail_probability(0.7) - 0.3504) < 1e-3        # binomial CDF(6; 10, 0.7)


def test_widths_per_stratum_and_fallback():
    rng = np.random.default_rng(0)
    res = np.concatenate([rng.normal(0, 1, 200), rng.normal(0, 3, 50)])
    flag = np.r_[np.zeros(200, bool), np.ones(50, bool)]
    wf, wu, whole, fell = SI.widths(res, flag)
    assert wf == _q(np.abs(res[flag]), 0.9) and wu == _q(np.abs(res[~flag]), 0.9) and whole == _q(np.abs(res), 0.9)
    assert wf > whole > wu and fell == []
    few = flag & (np.arange(250) < 220)                              # 20 flagged rows: below MIN_ROWS
    wf2, _, whole2, fell2 = SI.widths(res, few)
    assert fell2 == ['flagged'] and wf2 == whole2


def test_cross_conformal_uses_only_the_other_folds():
    res = np.array([1.0, 2, 3, 4, 100, 100, 100, 100] * 10)
    flag = np.zeros(len(res), bool)
    folds = np.repeat(np.arange(2), 40)
    res[folds == 1] *= 1000                                          # fold 1's own residuals must not set fold 1's width
    w_split, w_single, _ = SI.cross_conformal(res, flag, folds)
    assert np.all(w_single[folds == 1] == _q(np.abs(res[folds == 0]), 0.9))
    assert np.all(w_split[folds == 0] == _q(np.abs(res[folds == 1]), 0.9))


def test_pilot_widths_follow_the_committed_verdicts():
    m, wf, nf, wu, nu = SI.pilot_widths('cleaning_pcmc')                 # adopted: two widths
    assert m == 'trees' and wf > wu and 'DEC-041' in nf
    m, wf, nf, wu, nu = SI.pilot_widths('cleaning_tension')              # not adopted: one width, flagged marked
    assert m == 'trees' and wf == wu and nf.startswith('NOT VALIDATED')


if __name__ == '__main__':
    for t in (test_gate_fail_probability_matches_the_pilot_threshold, test_widths_per_stratum_and_fallback,
              test_cross_conformal_uses_only_the_other_folds, test_pilot_widths_follow_the_committed_verdicts):
        t()
    print('4/4 passed')
