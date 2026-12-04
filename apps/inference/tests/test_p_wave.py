from pathlib import Path

import numpy as np

from app.services.neurokit_ecg import measure_digital
from app.services.p_wave import analyze_p_waves, apply_pq_quality


RATE = 500
LEADS = ["II", "V1", "V3", "V5"]


def fixture(shift_one=False):
    peaks = np.arange(1, 7) * RATE
    time = np.arange(7 * RATE) / RATE
    signal = np.zeros_like(time)
    for i, peak in enumerate(peaks):
        delay = 0.235 if shift_one and i == 2 else 0.18
        signal += 0.12 * np.exp(-0.5 * ((time - peak / RATE + delay) / 0.022) ** 2)
    values = signal[:, None] * np.array([1.0, -0.5, 0.85, 0.8])
    return values, peaks


def test_p_wave_is_independent_of_qrs_release():
    signals, peaks = fixture()
    report = analyze_p_waves(signals, RATE, peaks, LEADS, {"selectedRPeaksMs": (peaks * 2).tolist()})
    wave = report["beats"][2]
    assert wave["presence"] == "present"
    assert wave["onsetMs"] < wave["peakMs"] < wave["offsetMs"] < wave["rMs"]
    assert wave["onsetValidated"]
    assert "II" in wave["supportingLeads"]
    qrs_rejected = {"onset_validation": {"accepted": False, "reason": "neurokit_multilead_disagreement"}}
    apply_pq_quality(wave, qrs_rejected, RATE)
    assert wave["onsetValidated"] and wave["pqMs"] is None
    assert wave["pqReason"] == "neurokit_multilead_disagreement"
    qrs_accepted = {
        "onset_validation": {"accepted": True, "onset_sample": int(peaks[2] - 15)},
        "original_neurokit": {"p_onset": round(wave["onsetMs"] / 2)},
    }
    apply_pq_quality(wave, qrs_accepted, RATE)
    assert wave["pqMs"] == (peaks[2] - 15) * 2 - wave["onsetMs"]


def test_displaced_p_detection_does_not_validate_against_the_other_beats():
    values, peaks = fixture(shift_one=True)
    report = analyze_p_waves(values, RATE, peaks, LEADS, {"selectedRPeaksMs": (peaks * 2).tolist()})
    wave = report["beats"][2]
    assert wave["presence"] == "present"
    assert wave["onsetMs"] is not None
    assert not wave["onsetValidated"]
    assert wave["reason"] == "median_disagreement"


def test_one_lead_does_not_establish_presence_and_missing_median_stays_uncertain():
    values, peaks = fixture()
    one = analyze_p_waves(values[:, :1], RATE, peaks, LEADS[:1], {})
    assert all(beat["presence"] != "present" for beat in one["beats"])
    no_median = analyze_p_waves(values, RATE, peaks, LEADS, {})
    assert all(beat["presence"] == "present" for beat in no_median["beats"])
    assert not any(beat["onsetValidated"] for beat in no_median["beats"])


def test_real_p_onset_can_be_supported_while_qrs_onset_rejects_pq():
    path = Path(__file__).parent / "fixtures" / "00001_lr.dat"
    x = np.fromfile(path, dtype="<i2").reshape(-1, 12) / 1000
    result = measure_digital(x[:, 1], 100, x, "I II III AVR AVL AVF V1 V2 V3 V4 V5 V6".split())
    wave = next(b for b in result["pWaveAnalysis"]["beats"] if b["rMs"] == 6790)
    assert wave["onsetValidated"] and wave["onsetMs"] < wave["peakMs"]
    assert wave["pqMs"] is None and wave["pqReason"] == "qrs_overlaps_p_wave"
    assert result["heartRate"] == 63.8 and len(result["rrMs"]) == 9
