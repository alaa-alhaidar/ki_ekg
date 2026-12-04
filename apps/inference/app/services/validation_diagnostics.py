"""Debugging only: inspect existing validate_neurokit_intervals() results.

Does not modify the waveform, NeuroKit points, accepted boundaries or intervals.
No clinical validation; don't send identifiable patient recordings to logs.
"""

from __future__ import annotations

from collections import Counter
from typing import Any, Mapping, Sequence
import json
import math


def _index(value: Any) -> int | None:
    if value is None:
        return None
    try:
        val = float(value)
    except (TypeError, ValueError):
        return None
    return round(val) if math.isfinite(val) else None


def _diff_ms(left: Any, right: Any, fs: float) -> float | None:
    a, b = _index(left), _index(right)
    if a is None or b is None:
        return None
    return round((a - b) * 1000 / fs, 1)


def summarize_beats(validated_beats: Sequence[Mapping[str, Any]], fs: float) -> dict:
    """Produce explicit *per-stage* counts and a per-beat rejection report.

    Call this *before* aggregate-level gating and compare with API/UI counts.
    `valid_interval_counts` are separate for PQ, QRS and QT; onset count
    is NOT the same thing as interval count.
    """
    if not (isinstance(fs, (int, float)) and math.isfinite(fs) and fs > 0):
        raise ValueError("sampling rate must be a positive finite number")
    report = []
    rejection_reasons = Counter()
    accepted_onsets = 0
    interval_counts = {"pq_ms": 0, "qrs_ms": 0, "qt_ms": 0}

    for pos, beat in enumerate(validated_beats):
        chk = beat.get("onset_validation") or {}
        nk = beat.get("original_neurokit") or {}
        accepted = bool(chk.get("accepted", False))
        reason = chk.get("reason") or "missing_reason"
        accepted_onsets += int(accepted)
        if not accepted:
            rejection_reasons[str(reason)] += 1
        for key in interval_counts:
            if beat.get(key) is not None:
                interval_counts[key] += 1
        lead_estimates = chk.get("all_lead_estimates") or {}
        candidates = [v for v in (_index(v) for v in lead_estimates.values()) if v is not None]
        spread = ((max(candidates) - min(candidates)) * 1000 / fs) if len(candidates) > 1 else None
        row = {
            "beat_index": beat.get("beat_index", pos),
            "rpeak_sample": beat.get("rpeak_sample"),
            "nk_qrs_onset_sample": _index(chk.get("nk_onset", nk.get("qrs_onset"))),
            "consensus_sample": chk.get("consensus_sample"),
            "onset_disagreement_ms": _diff_ms(chk.get("nk_onset", nk.get("qrs_onset")), chk.get("consensus_sample"), fs),
            "onset_accepted": accepted,
            "onset_reason": reason,
            "supporting_leads": chk.get("supporting_leads") or (),
            "lead_estimate_spread_ms": round(spread, 1) if spread is not None else None,
            "p_onset_sample": nk.get("p_onset"),
            "qrs_offset_sample": nk.get("qrs_offset"),
            "t_offset_sample": nk.get("t_offset"),
            "boundary_reasons": {
                name: check.get("reason")
                for name, check in (beat.get("boundary_validation") or {}).items()
            },
            "pq_ms": beat.get("pq_ms"),
            "qrs_ms": beat.get("qrs_ms"),
            "qt_ms": beat.get("qt_ms"),
        }
        report.append(row)

    return {
        "sampling_rate_hz": fs,
        "sample_resolution_ms": round(1000 / fs, 2),
        "total_beats": len(validated_beats),
        "accepted_qrs_onsets": accepted_onsets,
        "valid_interval_counts_before_aggregate_gate": interval_counts,
        "rejection_reasons": dict(rejection_reasons),
        "beats": report,
    }


def print_report(validated_beats: Sequence[Mapping[str, Any]], fs: float) -> dict:
    """Print developer diagnostics; also return dict for API comparison."""
    report = summarize_beats(validated_beats, fs)
    print(json.dumps(report, ensure_ascii=False, indent=2, allow_nan=False, default=str))
    return report
