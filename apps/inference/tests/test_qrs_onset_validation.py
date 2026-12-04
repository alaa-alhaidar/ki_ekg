"""Run from apps/inference: python -m pytest -q tests/test_qrs_onset_validation.py."""
from pathlib import Path
import numpy as np
import pytest
from app.services.qrs_onset_validation import (
    _slow_wave_check,
    validate_neurokit_intervals,
    validate_qrs_onset,
)

LEADS = ["I", "II", "III", "AVR", "AVL", "AVF", "V1", "V2", "V3", "V4", "V5", "V6"]


def load_fixture():
    p = Path(__file__).resolve().parent / "fixtures" / "00001_lr.dat"
    # The PTB-XL fixture has WFDB format 16, 12 channels, gain 1000 per mV.
    raw = np.fromfile(p, dtype="<i2")
    return raw.reshape(-1, 12).astype(float) / 1000.0


def test_early_neurokit_boundary_is_rejected():
    x = load_fixture()
    result = validate_qrs_onset(x, 100, rpeak=393, neurokit_onset=382, lead_names=LEADS)
    assert result.accepted is False
    assert result.onset_sample is None
    assert result.reason == "neurokit_multilead_disagreement"
    assert 389 <= result.consensus_sample <= 392
    assert len(result.supporting_leads) >= 3


def test_plausible_neurokit_boundary_passes():
    x = load_fixture()
    result = validate_qrs_onset(x, 100, 393, 390, LEADS)
    assert result.accepted
    assert result.onset_sample == 390  # retain raw NeuroKit onset, no silent correction


def test_p_wave_overlap_is_rejected():
    x = load_fixture()
    result = validate_qrs_onset(x, 100, 393, 382, LEADS, p_offset=384)
    assert result.reason == "qrs_overlaps_p_wave"


def test_unreliable_onset_nullifies_dependent_intervals():
    x = load_fixture()
    waves = {
        "ECG_P_Onsets": [375],
        "ECG_P_Offsets": [384],
        "ECG_R_Onsets": [382],
        "ECG_R_Offsets": [399],
        "ECG_T_Offsets": [430],
    }
    result = validate_neurokit_intervals(x, 100, [393], waves, LEADS)[0]
    assert result["pq_ms"] is None
    assert result["qrs_ms"] is None
    assert result["qt_ms"] is None
    assert not result["intervals_reliable"]


def test_good_onset_only_yields_independently_supported_intervals():
    x = load_fixture()
    waves = {
        "ECG_P_Onsets": [375],
        "ECG_P_Offsets": [384],
        "ECG_R_Onsets": [390],
        "ECG_R_Offsets": [399],
        "ECG_T_Offsets": [430],
    }
    result = validate_neurokit_intervals(x, 100, [393], waves, LEADS)[0]
    assert result["pq_ms"] is None
    assert result["qrs_ms"] == 90
    assert result["qt_ms"] == 400
    assert not result["boundary_validation"]["p_onset"]["accepted"]
    assert result["boundary_validation"]["qrs_offset"]["accepted"]
    assert result["boundary_validation"]["t_offset"]["accepted"]
    assert result["intervals_reliable"]


def test_shifted_endpoints_are_rejected_even_when_onset_is_accepted():
    waves = {
        "ECG_P_Onsets": [375],
        "ECG_R_Onsets": [390],
        "ECG_R_Offsets": [405],
        "ECG_T_Offsets": [444],
    }
    result = validate_neurokit_intervals(load_fixture(), 100, [393], waves, LEADS)[0]
    assert result["onset_validation"]["accepted"]
    assert all(result[key] is None for key in ("pq_ms", "qrs_ms", "qt_ms"))
    assert result["boundary_validation"]["qrs_offset"]["reason"] == "neurokit_multilead_disagreement"
    assert result["boundary_validation"]["t_offset"]["reason"] == "neurokit_multilead_disagreement"


def test_missing_or_unusable_data_fails_closed():
    x = load_fixture()
    a = validate_qrs_onset(x, 100, 393, np.nan, LEADS)
    b = validate_qrs_onset(np.zeros_like(x), 100, 393, 390, LEADS)
    assert not a.accepted and a.reason == "missing_neurokit_onset"
    assert not b.accepted and b.reason == "insufficient_clean_leads"


def test_non_hz_sampling_rate_rejected():
    x = load_fixture()
    with pytest.raises(ValueError):
        validate_qrs_onset(x, 0, 393, 390, LEADS)


@pytest.mark.parametrize(("onset", "candidate"), [(True, 14), (False, 26)])
def test_slow_wave_boundary_requires_multilead_signal_support(onset, candidate):
    wave = np.zeros(40)
    wave[14:27] = np.sin(np.linspace(0, np.pi, 13))
    channels = {"II": wave, "V2": -wave, "V5": 0.5 * wave}
    confirmed = _slow_wave_check(channels, 100, candidate, 0, 40, onset=onset)
    displaced = _slow_wave_check(channels, 100, candidate + 7, 0, 40, onset=onset)
    unsupported = _slow_wave_check({"II": wave}, 100, candidate, 0, 40, onset=onset)
    assert confirmed.accepted
    assert confirmed.onset_sample == candidate
    assert displaced.reason == "neurokit_multilead_disagreement"
    assert unsupported.reason == "insufficient_clean_leads"
