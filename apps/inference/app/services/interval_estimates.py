"""Compute ECG interval estimates from available, ordered sample indices."""

INTERVALS = {
    "pq_ms": ("p_onset", "qrs_onset"),
    "qrs_ms": ("qrs_onset", "qrs_offset"),
    "qt_ms": ("qrs_onset", "t_offset"),
}


def estimate_intervals(points: dict[str, int | None], rate: int) -> dict[str, float | None]:
    result = {}
    for key, (start, end) in INTERVALS.items():
        left, right = points.get(start), points.get(end)
        result[key] = (
            round((right - left) * 1000 / rate, 3)
            if left is not None and right is not None and left < right else None
        )
    return result


def wave_markers(points: dict[str, int | None], r: int, origin: int, rate: int) -> list[dict]:
    labels = [("QRS", r, "R-Zacke im QRS-Komplex")]
    for key, fallback, letter, alternative, wave in (
        ("p_peak", "p_onset", "P", "Pa", "P-Welle"),
        ("t_peak", "t_offset", "T", "Te", "T-Welle"),
    ):
        point = points.get(key)
        if point is not None:
            labels.append((letter, point, f"Geschätzter Gipfel der {wave}"))
        elif (point := points.get(fallback)) is not None:
            edge = "Beginn" if fallback == "p_onset" else "Ende"
            labels.append((alternative, point, f"Geschätztes {edge}signal der {wave}"))
    return [
        {"letter": label, "timeMs": round((sample - origin) * 1000 / rate, 3), "description": description}
        for label, sample, description in sorted(labels, key=lambda mark: mark[1])
    ]
