from pathlib import Path

import numpy as np
import pytest

from app.services.median_ecg import measure_median_beat
from app.services.neurokit_ecg import measure_digital

LEADS = "I II III AVR AVL AVF V1 V2 V3 V4 V5 V6".split()


@pytest.mark.parametrize("rate", [100, 500])
def test_morphology_exclusion_does_not_change_input_peaks(rate):
    peaks = np.arange(1, 8) * rate
    samples = np.zeros((8 * rate, len(LEADS)))
    width = round(0.06 * rate)
    pulse = np.hanning(2 * width + 1)[:, None] * np.linspace(0.5, 1.5, len(LEADS))
    for i, peak in enumerate(peaks):
        samples[peak - width:peak + width + 1] = pulse * (-1 if i == 3 else 1)
    original = peaks.copy()
    result = measure_median_beat(samples, rate, peaks, LEADS)
    assert np.array_equal(peaks, original)
    assert result["totalBeats"] == 7
    assert result["differentMorphologyRPeaksMs"] == [4000]
    assert len(result["selectedRPeaksMs"]) == 6
    assert not result["incompleteWindowRPeaksMs"]
    assert set(result["leads"]) == set(LEADS)
    for lead in result["leads"].values():
        assert lead["medianMv"] == lead["originalMv"]
        r_index = round(-result["startMs"] / result["sampleResolutionMs"])
        assert np.argmax(lead["medianMv"]) == r_index


def test_no_stable_morphology_produces_no_measurements():
    peaks = np.arange(1, 6) * 100
    result = measure_median_beat(np.zeros((600, 12)), 100, peaks, LEADS)
    assert result["status"] == "insufficient_morphology_support"
    assert all(value is None for value in result["intervals"].values())
    assert "leads" not in result


def test_00001_lr_runs_both_methods_using_the_same_rhythm():
    path = Path(__file__).parent / "fixtures" / "00001_lr.dat"
    samples = np.fromfile(path, dtype="<i2").reshape(-1, 12) / 1000
    result = measure_digital(samples[:, 1], 100, samples, LEADS)
    comparison = result["medianBeat"]
    assert result["heartRate"] == 63.8
    assert result["rrMs"] == [930, 920, 930, 940, 960, 960, 940, 910, 970]
    assert len(result["onsetValidation"]) == comparison["totalBeats"] == 10
    assert all(result[key] is None for key in comparison["intervals"])
    assert comparison["intervals"]["pq_ms"] is None
    assert comparison["boundaries"]["p_onset"]["positionMs"] is None
    groups = ("selectedRPeaksMs", "differentMorphologyRPeaksMs", "incompleteWindowRPeaksMs")
    assert sorted(peak for name in groups for peak in comparison[name]) == result["rPeaksMs"]
