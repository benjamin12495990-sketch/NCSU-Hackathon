"""The outside-training rule's pieces (gpu/outside_training.py).  python -m gpu.tests.test_outside_training"""
import numpy as np

from gpu import outside_training as O


def test_count_tanimoto():
    A = np.array([[2, 0, 1], [0, 0, 0]], float)
    B = np.array([[1, 1, 1], [2, 0, 1], [0, 0, 0]], float)
    S = O.tanimoto(A, B)
    assert abs(S[0, 0] - 2 / 4) < 1e-12          # min sum 1+0+1 = 2, max sum 2+1+1 = 4
    assert S[0, 1] == 1.0 and S[0, 2] == 0.0
    assert S[1, 2] == 0.0                          # two empty fingerprints: 0, not NaN


def test_support_counts_distinct_groups_at_the_threshold():
    S = np.array([[0.9, 0.6, 0.5, 0.49], [0.2, 0.1, 0.0, 0.3]])
    n, near = O.support(S, ['a', 'a', 'b', 'c'], sim=0.5)
    assert n.tolist() == [2, 0]                    # a counts once; b sits exactly on the threshold; c is below
    assert near.tolist() == [0.9, 0.3]


def test_flag_refuses_an_output_git_would_commit():
    assert O.committable(O.REPO / 'gpu' / 'some_flags.csv')
    assert not O.committable(O.REPO / 'pilot' / 'private' / 'flags.csv')


def test_fingerprints_match_the_model_inputs():
    try:
        import rdkit  # noqa: F401
    except ImportError:
        print('  skipped: no RDKit')
        return
    ds, smiles, _ = O.family_rows('cleaning_tension')
    fp, bad = O.fingerprints(smiles[:50])
    assert not bad
    cols = [(j, int(n[4:])) for j, n in enumerate(ds.features) if n.startswith('mfp_')]
    assert max(abs(ds.X[:50, j] - fp[:, b]).max() for j, b in cols) == 0


if __name__ == '__main__':
    for t in (test_count_tanimoto, test_support_counts_distinct_groups_at_the_threshold, test_flag_refuses_an_output_git_would_commit,
              test_fingerprints_match_the_model_inputs):
        t()
    print('4/4 passed')
