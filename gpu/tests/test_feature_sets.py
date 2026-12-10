"""The trainer's feature-set option (gpu.train_tabular.feature_mask) and the trial's settings (gpu.trial_evolved_tension)."""
import numpy as np

from gpu.train_tabular import BANK_KEYS, BASE, feature_mask


def test_default_keeps_every_column():
    names = ['mw', 'mfp_12', 'fr_x', 'mfp_900']
    assert BASE['features'] == 'all' and 'features' in BANK_KEYS
    assert feature_mask(names, 'all').all()


def test_no_fingerprint_drops_only_mfp_columns():
    names = ['mw', 'mfp_12', 'fr_x', 'mfp_900']
    assert list(feature_mask(names, 'no_fingerprint')) == [True, False, True, False]
    for bad in (['mw', 'fr_x'], ):
        try:
            feature_mask(bad, 'no_fingerprint')
            raise AssertionError('a family without fingerprint columns must be refused')
        except ValueError:
            pass
    try:
        feature_mask(names, 'some_other_set')
        raise AssertionError('an unknown feature set must be refused')
    except ValueError:
        pass


def test_trial_reads_the_dec038_settings():
    from gpu.trial_evolved_tension import evolved_settings
    a = evolved_settings()
    sets = dict(x.split('=', 1) for x in a[1::2])
    assert a[0::2] == ['--set'] * len(sets)
    assert sets == {'hidden': '[256, 128]', 'lr': '0.008', 'decay': '0.001', 'loss': 'huber', 'epochs': '100', 'batch': '16',
                    'inputClip': '3', 'log1pAuto': 'false', 'features': 'no_fingerprint'}


def test_surface_tension_keeps_189_inputs():
    from gpu.data import load
    ds = load('cleaning_tension')
    m = feature_mask(ds.features, 'no_fingerprint')
    assert len(ds.features) == 670 and int(m.sum()) == 189
    assert all(str(n).startswith('mfp_') for n in np.asarray(ds.features)[~m])


if __name__ == '__main__':
    for t in (test_default_keeps_every_column, test_no_fingerprint_drops_only_mfp_columns, test_trial_reads_the_dec038_settings,
              test_surface_tension_keeps_189_inputs):
        t()
    print('4/4 passed')
