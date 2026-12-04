from pathlib import Path

import numpy as np

from app.services.digital_rhythm import analyze_digital_rhythm
from app.services.neurokit_ecg import measure_digital

LEADS = "I II III AVR AVL AVF V1 V2 V3 V4 V5 V6".split()


def synthetic_strip(peaks_ms, ventricular=(), with_p=False, shifted_p=()):
    rate = 500
    peaks = np.asarray(peaks_ms) * rate // 1000
    time = np.arange(peaks[-1] + rate) / rate
    signal = np.zeros_like(time)
    for i, peak in enumerate(peaks):
        centered = time - peak / rate
        if i in ventricular:
            signal -= 1.1 * np.exp(-0.5 * (centered / 0.045) ** 2)
        else:
            signal += np.exp(-0.5 * (centered / 0.012) ** 2)
        if with_p:
            delay = 0.22 if i in shifted_p else 0.18
            signal += 0.12 * np.exp(-0.5 * ((centered + delay) / 0.018) ** 2)
    values = signal[:, None] * np.linspace(0.7, 1.2, 12)
    heart_rate = 60 * rate / np.median(np.diff(peaks))
    return analyze_digital_rhythm(values, rate, peaks, LEADS, float(heart_rate))


def test_regular_rr_is_not_enough_to_call_sinus():
    peaks = np.arange(1, 11) * 1000
    without_p = synthetic_strip(peaks)
    with_p = synthetic_strip(peaks, with_p=True)
    assert without_p["regularity"] == "regular"
    assert without_p["atrialPattern"] == "undetermined"
    assert with_p["atrialPattern"] == "sinus_compatible"


def test_premature_wide_beats_keep_their_rr_and_form_a_pattern():
    peaks = [1000, 1600, 3000, 3600, 5000, 5600, 7000, 7600, 9000]
    report = synthetic_strip(peaks, ventricular=(1, 3, 5, 7))
    assert [beat["rMs"] for beat in report["beats"]] == peaks
    assert report["regularity"] == "irregular"
    assert report["atrialPattern"] != "possible_af"
    assert [beat["rMs"] for beat in report["beats"] if beat["kind"] == "possible_pvc"] == peaks[1::2]
    assert report["patterns"][0]["kind"] == "bigeminy"
    assert report["beats"][1]["rrBeforeMs"] == 600
    assert report["beats"][1]["rrAfterMs"] == 1400


def test_trigeminy_uses_repeat_morphology():
    peaks = [1000, 2000, 2600, 4000, 5000, 5600, 7000, 8000, 8600, 10000]
    report = synthetic_strip(peaks, ventricular=(2, 5, 8))
    assert [pattern["kind"] for pattern in report["patterns"]] == ["trigeminy"]


def test_precocious_p_with_similar_qrs_can_flag_pac():
    peaks = [1000, 2000, 3000, 4000, 4650, 5500, 6500, 7500, 8500]
    report = synthetic_strip(peaks, with_p=True, shifted_p=(4,))
    assert report["beats"][4]["kind"] == "possible_pac"


def test_af_screen_abstains_on_short_capture():
    intervals = np.random.default_rng(42).integers(520, 1120, size=34)
    peaks = np.r_[1000, 1000 + np.cumsum(intervals)]
    assert synthetic_strip(peaks[:12])["atrialPattern"] == "undetermined"
    assert synthetic_strip(peaks)["atrialPattern"] == "possible_af"


def test_existing_r_peaks_and_rhythm_are_kept_with_interval_estimates():
    path = Path(__file__).parent / "fixtures" / "00001_lr.dat"
    values = np.fromfile(path, dtype="<i2").reshape(-1, 12) / 1000
    result = measure_digital(values[:, 1], 100, values, LEADS)
    assert result["heartRate"] == 63.8
    assert result["rrMs"] == [930, 920, 930, 940, 960, 960, 940, 910, 970]
    report = result["rhythmAnalysis"]
    assert [beat["rMs"] for beat in report["beats"]] == result["rPeaksMs"]
    assert [beat["rrBeforeMs"] for beat in report["beats"][1:]] == result["rrMs"]
    assert result["rhythmAnalysis"]["regularity"] == "regular"
    assert result["medianBeat"]["intervals"]["qrs_ms"] == 70
