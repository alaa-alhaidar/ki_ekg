import numpy as np

from app.services.median_refinement import _qrs_edge, refine_beat_boundaries


def test_qrs_search_follows_signal_flank_instead_of_copying_seed():
    slope = np.zeros(400)
    slope[156:184] = np.linspace(0.08, 1, 28)
    assert _qrs_edge(slope, r=180, seed=165, rate=500) == 156
    assert _qrs_edge(np.zeros_like(slope), r=180, seed=165, rate=500) is None


def test_missing_local_evidence_and_rhythm_flags_keep_original_measurements():
    rate = 500
    peaks = np.arange(500, 3001, 500)
    names = ["I", "II", "V1", "V2"]
    signals = np.zeros((3500, len(names)))
    median = {
        "selectedRPeaksMs": (peaks * 2).tolist(), "startMs": -350,
        "leads": {name: {"medianMv": [0] * 401} for name in names},
        "boundaries": {"qrs_onset": {"positionMs": -30}},
    }
    original = [{"p_onset": r - 105, "qrs_onset": r - 75, "qrs_offset": r + 30}
                for r in peaks]
    rhythm = {"beats": [{"rMs": int(peaks[2] * 2), "kind": "possible_pac"}]}
    after, audit = refine_beat_boundaries(signals, rate, peaks, names, median, rhythm, original)
    assert after == original
    assert audit[2]["status"] == "atypical_rhythm"
    assert all(beat["before"] == beat["after"] for beat in audit)
