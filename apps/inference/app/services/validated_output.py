"""Strict adapter: aggregate only validated ECG interval measurements.

Use after validate_neurokit_intervals(). Does not alter RR / heart-rate logic.
This is a research-prototype quality gate, not a medical diagnostic device.
"""

from collections import Counter
from statistics import median
from typing import Any, Mapping, Sequence
import math

FIELDS = {"pq_ms": "pq_ms", "qrs_ms": "qrs_ms", "qt_ms": "qt_ms"}


def summarize_validated_intervals(
    validated_beats: Sequence[Mapping[str, Any]],
    *,
    min_valid_beats: int = 3,
    min_valid_fraction: float = 0.5,
) -> dict:
    """Returns a JSON-ready result; never falls back to original NeuroKit values.

    If an interval cannot be reliably aggregated, it is returned as None.
    Count per interval is included for frontend QA.
    """
    if min_valid_beats < 1:
        raise ValueError("min_valid_beats must be >= 1")
    if not (0 < min_valid_fraction <= 1):
        raise ValueError("min_valid_fraction must be between 0 and 1")

    total = len(validated_beats)
    reasons = Counter()
    for beat in validated_beats:
        v = beat.get("onset_validation") or {}
        if v.get("accepted") is not True:
            reasons[str(v.get("reason", "missing_validation"))] += 1

    stats = {}
    counts = {}
    for out_field, beat_field in FIELDS.items():
        values = []
        for beat in validated_beats:
            validation = beat.get("onset_validation") or {}
            # Never use an interval when QRS onset was rejected, regardless
            # of whether an old NeuroKit value survived in the dictionary.
            if validation.get("accepted") is not True:
                continue
            value = beat.get(beat_field)
            if value is None or isinstance(value, bool):
                continue
            try:
                numeric = float(value)
            except (TypeError, ValueError):
                continue
            if math.isfinite(numeric) and numeric > 0:
                values.append(numeric)
        n = len(values)
        counts[out_field] = n
        if total and n >= min_valid_beats and n / total >= min_valid_fraction:
            stats[out_field] = float(median(values))
        else:
            stats[out_field] = None

    return {
        **stats,
        "quality": {
            "total_beats": total,
            "accepted_qrs_onset": sum(
                (b.get("onset_validation") or {}).get("accepted") is True
                for b in validated_beats
            ),
            "valid_interval_counts": counts,
            "rejection_reasons": dict(reasons),
            "measurement_source": "validated_multilead",
            "min_valid_beats": min_valid_beats,
            "min_valid_fraction": min_valid_fraction,
        },
    }


def format_interval(ms: Any) -> str:
    """Optional backend display helper; ideally format in the frontend."""
    if ms is None:
        return "Nicht zuverlässig messbar"
    value = float(ms)
    if not math.isfinite(value):
        return "Nicht zuverlässig messbar"
    return f"{value:g} ms"
