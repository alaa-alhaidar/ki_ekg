from app.services.validation_diagnostics import summarize_beats


def make_beat(i, accepted, reason, pq=None, qrs=None, qt=None):
    return {
        'beat_index': i, 'rpeak_sample': 393+i*94,
        'original_neurokit': {'p_onset': 374+i*94, 'qrs_onset': 382+i*94,
                              'qrs_offset': 398+i*94, 't_offset': 427+i*94},
        'onset_validation': {'accepted': accepted, 'nk_onset': 382+i*94,
                             'consensus_sample': 391+i*94, 'reason': reason,
                             'supporting_leads': ['I', 'II', 'V1', 'V2'],
                             'all_lead_estimates': {'I': 391+i*94, 'II': 390+i*94,
                                                    'V1': 391+i*94}},
        'pq_ms': pq, 'qrs_ms': qrs, 'qt_ms': qt,
    }


def test_stage_counts_3_onset_0_intervals():
    data = [make_beat(i, i<3, 'validated' if i<3 else 'neurokit_multilead_disagreement')
            for i in range(10)]
    report = summarize_beats(data, 100)
    assert report['accepted_qrs_onsets'] == 3
    assert report['valid_interval_counts_before_aggregate_gate'] == {'pq_ms':0,'qrs_ms':0,'qt_ms':0}
    assert report['rejection_reasons'] == {'neurokit_multilead_disagreement':7}
    assert report['beats'][0]['onset_disagreement_ms'] == -90
    assert report['sample_resolution_ms'] == 10


def test_proper_different_interval_counts():
    data = [make_beat(0, True, 'validated', pq=150, qrs=90, qt=380),
            make_beat(1, True, 'validated', qrs=100, qt=400)]
    r = summarize_beats(data, 100)
    assert r['valid_interval_counts_before_aggregate_gate'] == {'pq_ms':1,'qrs_ms':2,'qt_ms':2}


def test_nan_and_none_do_not_crash():
    a = make_beat(0, False, 'missing_neurokit_onset')
    a['onset_validation']['nk_onset'] = float('nan')
    a['onset_validation']['consensus_sample'] = None
    assert summarize_beats([a], 100)['beats'][0]['onset_disagreement_ms'] is None
