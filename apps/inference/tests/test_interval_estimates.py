from app.services.interval_estimates import estimate_intervals, interval_spans


def test_five_durations_at_500_hz():
    points = {"p_onset": 410, "p_offset": 465, "qrs_onset": 495, "qrs_offset": 541,
              "t_onset": 600, "t_offset": 685}
    result = estimate_intervals(points, 500)
    assert result == {"p_duration_ms": 110, "pq_ms": 170, "qrs_ms": 92,
                      "t_duration_ms": 170, "qt_ms": 380}
    spans = interval_spans(points, result, 500, 500)
    assert spans[0] == {
        "key": "p_duration_ms", "label": "P-Dauer", "startMs": -180, "endMs": -70, "ms": 110,
    }
    assert all(span["endMs"] - span["startMs"] == span["ms"] for span in spans)


def test_missing_or_reversed_points_omit_only_the_affected_span():
    points = {"p_onset": 70, "qrs_onset": 90, "qrs_offset": 100, "t_onset": 140, "t_offset": 135}
    result = estimate_intervals(points, 100)
    assert result["p_duration_ms"] is None and result["t_duration_ms"] is None
    assert {span["label"] for span in interval_spans(points, result, 0, 100)} == {"PQ", "QRS", "QT"}
