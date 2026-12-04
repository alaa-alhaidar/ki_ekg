"""Research-only delineation of R-aligned, morphology-matched median beats."""

import numpy as np

from app.services.qrs_onset_validation import (
    DEFAULT_LEADS,
    _compare_boundary,
    _per_lead_onset,
    _slow_wave_edges,
)

BOUNDARIES = ("p_onset", "qrs_onset", "qrs_offset", "t_offset")
INTERVALS = {
    "pq_ms": ("p_onset", "qrs_onset", 400),
    "qrs_ms": ("qrs_onset", "qrs_offset", 260),
    "qt_ms": ("qrs_onset", "t_offset", 750),
}
AGREEMENT_MS = 30


def _morphology_group(windows: np.ndarray, r: int, rate: int) -> list[int]:
    # Compare a fixed QRS-focused window. Remove each lead's DC level and retain polarity.
    half = round(0.10 * rate)
    shape = windows[:, r - half:r + half + 1]
    vectors = (shape - shape.mean(axis=1, keepdims=True)).reshape(len(windows), -1)
    amplitude = np.linalg.norm(vectors, axis=1)
    denominator = amplitude[:, None] * amplitude[None, :]
    similarity = (vectors @ vectors.T) / np.maximum(denominator, 1e-16)
    minimum = np.minimum(amplitude[:, None], amplitude[None, :])
    maximum = np.maximum(amplitude[:, None], amplitude[None, :])
    similar = (similarity >= 0.90) & (minimum > 1e-8) & (maximum <= 2 * minimum)

    best: list[int] = []
    best_score = -np.inf
    for seed in range(len(windows)):
        if not similar[seed, seed]:
            continue
        group = [seed]
        for candidate in np.argsort(-similarity[seed], kind="stable"):
            if candidate != seed and similar[candidate, group].all():
                group.append(int(candidate))
        score = float(similarity[np.ix_(group, group)].mean())
        if (len(group), score) > (len(best), best_score):
            best, best_score = group, score
    # The first member is the group's representative original waveform.
    return best


def _delineate(template: np.ndarray, r: int, rate: int, lead_names: list[str]) -> dict:
    channels = {
        name: template[:, j] for j, name in enumerate(lead_names) if name in DEFAULT_LEADS
    }
    estimates: dict[str, dict[str, int]] = {name: {} for name in BOUNDARIES}
    for name, signal in channels.items():
        onset = _per_lead_onset(signal, rate, r)
        reverse = _per_lead_onset(signal[::-1], rate, len(signal) - 1 - r)
        offset = len(signal) - 1 - reverse if reverse is not None else None
        if onset is not None and onset < r:
            estimates["qrs_onset"][name] = onset
        if offset is not None and offset > r:
            estimates["qrs_offset"][name] = offset

    def compare(points):
        return _compare_boundary(
            None, points, rate, spread_ms=AGREEMENT_MS, min_support=3,
        )

    onset = compare(estimates["qrs_onset"]).consensus_sample
    offset = compare(estimates["qrs_offset"]).consensus_sample
    for name, signal in channels.items():
        if onset is not None:
            right = max(0, onset - round(0.03 * rate))
            edges = _slow_wave_edges(signal[:right], rate)
            if edges is not None:
                estimates["p_onset"][name] = edges[0]
        if offset is not None:
            left = offset + round(0.06 * rate)
            edges = _slow_wave_edges(signal[left:], rate)
            if edges is not None:
                estimates["t_offset"][name] = left + edges[1]
    return {name: compare(points) for name, points in estimates.items()}


def measure_median_beat(
    signals: np.ndarray, rate: int, peaks: np.ndarray, lead_names: list[str],
) -> dict:
    """Keep rhythm peaks intact and return separate interval and morphology results."""
    def ms(sample: int) -> float:
        return round(float(sample) * 1000 / rate, 3)
    rr = float(np.median(np.diff(peaks))) if len(peaks) > 1 else rate
    before = min(round(0.35 * rate), round(0.70 * rr))
    after = min(round(0.52 * rate), round(0.82 * rr))
    margin = round(0.10 * rate)
    eligible = [
        int(r) for i, r in enumerate(peaks)
        if before > margin and after > margin
        and r >= before and r + after < len(signals)
        and (i == 0 or r - before - peaks[i - 1] >= margin)
        and (i == len(peaks) - 1 or peaks[i + 1] - r - after >= margin)
    ]
    result = {
        "status": "insufficient_morphology_support",
        "sampleResolutionMs": ms(1),
        "totalBeats": len(peaks),
        "selectedRPeaksMs": [],
        "differentMorphologyRPeaksMs": [],
        "incompleteWindowRPeaksMs": [ms(r) for r in peaks if r not in eligible],
        "intervals": dict.fromkeys(INTERVALS),
        "boundaries": {},
    }
    if not eligible:
        return result
    windows = np.stack([signals[r - before:r + after + 1] for r in eligible])
    group = _morphology_group(windows, before, rate)
    if len(group) < 4 or 2 * len(group) <= len(eligible):
        return result
    original = group[0]
    selected = sorted(group)
    median = np.median(windows[selected], axis=0)
    full = _delineate(median, before, rate, lead_names)
    splits = [
        _delineate(np.median(windows[selected[i::2]], axis=0), before, rate, lead_names)
        for i in range(2)
    ]
    result.update({
        "status": "insufficient_boundary_support",
        "selectedRPeaksMs": [ms(eligible[i]) for i in selected],
        "differentMorphologyRPeaksMs": [ms(r) for i, r in enumerate(eligible) if i not in group],
        "originalRPeakMs": ms(eligible[original]),
        "startMs": ms(-before),
        "leads": {
            name: {
                "originalMv": windows[original, :, j].round(5).tolist(),
                "medianMv": median[:, j].round(5).tolist(),
            }
            for j, name in enumerate(lead_names)
        },
    })
    for name, check in full.items():
        consensus = check.consensus_sample
        split_points = [split[name].consensus_sample for split in splits]
        compared = [consensus, *split_points]
        present = [point for point in compared if point is not None]
        split_spread = ms(max(present) - min(present)) if len(present) == len(compared) else None
        stable = split_spread is not None and split_spread <= AGREEMENT_MS
        votes = [check.all_lead_estimates[lead] for lead in check.supporting_leads]
        result["boundaries"][name] = {
            "positionMs": ms(consensus - before) if stable else None,
            "estimateMs": ms(consensus - before) if consensus is not None else None,
            "supportingLeads": check.supporting_leads,
            "leadSpreadMs": ms(max(votes) - min(votes)) if votes else None,
            "splitSpreadMs": split_spread,
            "reason": "supported" if stable else (
                "unstable_between_beat_subsets" if consensus is not None else check.reason
            ),
        }
    for key, (start, end, maximum) in INTERVALS.items():
        first, last = result["boundaries"][start], result["boundaries"][end]
        shared = set(first["supportingLeads"]) & set(last["supportingLeads"])
        if not shared.intersection(("I", "II")) or sum(lead.startswith("V") for lead in shared) < 2:
            continue
        left, right = first["positionMs"], last["positionMs"]
        if left is not None and right is not None and 0 < right - left <= maximum:
            result["intervals"][key] = round(right - left, 3)
    if any(value is not None for value in result["intervals"].values()):
        result["status"] = "research_estimate"
    return result
