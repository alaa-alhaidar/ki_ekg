"""Research-only delineation of R-aligned, morphology-matched median beats."""

import numpy as np

from app.services.interval_estimates import INTERVALS, estimate_intervals, interval_spans, wave_markers
from app.services.qrs_onset_validation import (
    DEFAULT_LEADS,
    _per_lead_onset,
    _slow_wave_edges,
)

BOUNDARIES = ("p_onset", "p_offset", "qrs_onset", "qrs_offset", "t_onset", "t_offset")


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
    estimates: dict[str, dict[str, int]] = {name: {} for name in (*BOUNDARIES, "p_peak", "t_peak")}

    def apex(signal: np.ndarray, left: int, right: int) -> int:
        window = signal[left:right + 1]
        baseline = np.linspace(window[0], window[-1], len(window))
        return left + int(np.argmax(np.abs(window - baseline)))

    for name, signal in channels.items():
        onset = _per_lead_onset(signal, rate, r)
        reverse = _per_lead_onset(signal[::-1], rate, len(signal) - 1 - r)
        offset = len(signal) - 1 - reverse if reverse is not None else None
        onset = onset if onset is not None and onset < r else None
        offset = offset if offset is not None and offset > r else None
        if onset is not None:
            estimates["qrs_onset"][name] = onset
        if offset is not None:
            estimates["qrs_offset"][name] = offset
        # If a QRS edge is missing, search for P/T relative to R on that lead.
        # These search limits are never reported as estimated wave boundaries.
        right = onset - round(0.03 * rate) if onset is not None else r - round(0.08 * rate)
        edges = _slow_wave_edges(signal[:max(0, right)], rate)
        if edges is not None:
            estimates["p_onset"][name] = edges[0]
            estimates["p_offset"][name] = edges[1]
            estimates["p_peak"][name] = apex(signal, *edges)
        left = offset + round(0.06 * rate) if offset is not None else r + round(0.10 * rate)
        edges = _slow_wave_edges(signal[left:], rate)
        if edges is not None:
            estimates["t_onset"][name] = left + edges[0]
            estimates["t_offset"][name] = left + edges[1]
            estimates["t_peak"][name] = apex(signal, left + edges[0], left + edges[1])
    return estimates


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
    points = {name: round(float(np.median(list(estimates.values())))) if estimates else None
              for name, estimates in full.items()}
    result.update({
        "status": "missing_interval_points",
        "selectedRPeaksMs": [ms(eligible[i]) for i in selected],
        "differentMorphologyRPeaksMs": [ms(r) for i, r in enumerate(eligible) if i not in group],
        "originalRPeakMs": ms(eligible[original]),
        "startMs": ms(-before),
        "markers": wave_markers(points, before, before, rate),
        "leads": {
            name: {
                "originalMv": windows[original, :, j].round(5).tolist(),
                "medianMv": median[:, j].round(5).tolist(),
            }
            for j, name in enumerate(lead_names)
        },
    })
    for name in BOUNDARIES:
        point = points.get(name)
        votes = full.get(name, {})
        result["boundaries"][name] = {
            "positionMs": ms(point - before) if point is not None else None,
            "supportingLeads": list(votes),
            "leadSpreadMs": ms(max(votes.values()) - min(votes.values())) if len(votes) > 1 else None,
        }
    result["intervals"] = estimate_intervals(points, rate)
    result["intervalSpans"] = interval_spans(points, result["intervals"], before, rate)
    if any(value is not None for value in result["intervals"].values()):
        result["status"] = "research_estimate"
    return result
