from pathlib import Path

import numpy as np

from app.services.neurokit_ecg import measure_digital


def test_original_window_and_automatic_samples_stay_aligned(monkeypatch):
    p = Path(__file__).parent / "fixtures" / "00001_lr.dat"
    x = np.fromfile(p, dtype="<i2").reshape(-1, 12) / 1000
    names = "I II III AVR AVL AVF V1 V2 V3 V4 V5 V6".split()
    before = measure_digital(x[:, 1], 100, x, names)
    window = before["measuredBeat"]
    start = window["startMs"] // 10
    end = start + len(window["samplesMv"])
    assert window["stepMs"] == 10
    for column, name in enumerate(names):
        assert window["originalLeadsMv"][name] == x[start:end, column].tolist()
    r = next(point for point in window["automaticPoints"] if point["kind"] == "r_peak")
    assert window["startMs"] + r["sampleIndex"] * 10 in before["rPeaksMs"]
    assert all(0 <= point["sampleIndex"] < end - start for point in window["automaticPoints"])

    monkeypatch.setattr("app.services.neurokit_ecg.nk.ecg_delineate", lambda *_args, **_kw: (None, {}))
    after = measure_digital(x[:, 1], 100, x, names)
    # A missing baseline delineation may still yield independently detected
    # boundaries from the existing local refinement. It cannot invent peaks.
    assert {"p_peak", "t_peak"}.isdisjoint(
        point["kind"] for point in after["measuredBeat"]["automaticPoints"]
    )
    assert before["rPeaksMs"] == after["rPeaksMs"]
    assert before["rrMs"] == after["rrMs"]
