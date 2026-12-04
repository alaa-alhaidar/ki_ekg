from pathlib import Path
import numpy as np
import pytest
from app.services import neurokit_ecg
from app.services.validated_output import summarize_validated_intervals, format_interval
from app.services.qrs_onset_validation import validate_qrs_onset, validate_neurokit_intervals

LEADS = ["I", "II", "III", "AVR", "AVL", "AVF", "V1", "V2", "V3", "V4", "V5", "V6"]


def fixture():
    p = Path(__file__).parent / "fixtures" / "00001_lr.dat"
    raw = np.fromfile(p, dtype="<i2")
    return raw.reshape(-1, 12).astype(float) / 1000


def b(accepted, pq, qrs, qt, reason):
    return {"onset_validation": {"accepted": accepted, "reason": reason},
            "pq_ms": pq, "qrs_ms": qrs, "qt_ms": qt}


def test_original_ecg_bad_onset_is_rejected():
    result = validate_qrs_onset(fixture(), 100, 393, 382, LEADS)
    assert result.accepted is False
    assert result.onset_sample is None


def test_good_neurokit_boundary_retained():
    result = validate_qrs_onset(fixture(), 100, 393, 390, LEADS)
    assert result.accepted is True
    assert result.onset_sample == 390


def test_rejected_intervals_cannot_reappear_through_aggregation():
    x = fixture()
    w = {"ECG_P_Onsets": [375], "ECG_P_Offsets": [384],
         "ECG_R_Onsets": [382], "ECG_R_Offsets": [399],
         "ECG_T_Offsets": [430]}
    beat = validate_neurokit_intervals(x, 100, [393], w, LEADS)
    out = summarize_validated_intervals(beat, min_valid_beats=1)
    assert out["pq_ms"] is None
    assert out["qrs_ms"] is None
    assert out["qt_ms"] is None
    assert out["quality"]["accepted_qrs_onset"] == 0


def test_rejected_old_values_never_used_as_fallback():
    beats = [b(True, 140, 90, 390, "validated"),
             b(True, 160, 100, 400, "validated"),
             b(True, 150, 90, 410, "validated"),
             b(False, 65, 150, 420, "neurokit_multilead_disagreement")]
    out = summarize_validated_intervals(beats)
    assert out["pq_ms"] == 150
    assert out["qrs_ms"] == 90
    assert out["qt_ms"] == 400
    assert out["quality"]["accepted_qrs_onset"] == 3


def test_not_enough_reliable_beats_means_null():
    beats = [b(True, 140, 90, 390, "validated")]
    beats.extend(b(False, 65, 150, 420, "disagreement") for _ in range(7))
    out = summarize_validated_intervals(beats)
    assert all(out[k] is None for k in ("pq_ms", "qrs_ms", "qt_ms"))
    assert out["quality"]["valid_interval_counts"]["qrs_ms"] == 1


def test_null_display_message():
    assert format_interval(None) == "Nicht zuverlässig messbar"


def test_empty_input_is_safe():
    out = summarize_validated_intervals([])
    assert out["quality"]["total_beats"] == 0
    assert out["pq_ms"] is None


def test_measurement_uses_one_available_estimate_without_validation_gate(monkeypatch):
    signals = fixture()
    lead_ii = signals[:, 1]
    original = neurokit_ecg.measure_digital(lead_ii, 100, signals, LEADS)
    assert original["heartRate"] == 63.8
    assert original["rrMs"] == [930, 920, 930, 940, 960, 960, 940, 910, 970]

    def partial_delineation(_samples, peaks, **_kwargs):
        begin = np.full(len(peaks), np.nan)
        end = begin.copy()
        begin[3], end[3] = 382, 427
        return None, {"ECG_R_Onsets": begin, "ECG_T_Offsets": end, "ECG_P_Onsets": [1]}

    monkeypatch.setattr(neurokit_ecg.nk, "ecg_delineate", partial_delineation)
    monkeypatch.setattr(neurokit_ecg, "measure_median_beat", lambda *_: {"selectedRPeaksMs": []})
    partial = neurokit_ecg.measure_digital(lead_ii, 100, signals, LEADS)
    assert partial["pq_ms"] is None and partial["qrs_ms"] is None
    assert partial["qt_ms"] == 450
    assert partial["intervalEstimateCounts"] == {
        "p_duration_ms": 0, "pq_ms": 0, "qrs_ms": 0, "t_duration_ms": 0, "qt_ms": 1,
    }
    for key in ("heartRate", "rrMs", "rPeaksMs", "rhythmAnalysis"):
        assert partial[key] == original[key]
    assert {marker["letter"] for marker in partial["measuredBeat"]["markers"]} == {"QRS", "Te"}
