"""Use the R-aligned median as a search reference, not as the measured beat."""

import numpy as np
from scipy.ndimage import gaussian_filter1d

from app.services.interval_estimates import estimate_intervals
from app.services.median_ecg import BOUNDARIES, _delineate
from app.services.qrs_onset_validation import DEFAULT_LEADS


ATYPICAL = {"possible_pvc", "possible_pac", "premature_uncertain", "atypical_qrs"}
ORDER = ("p_onset", "p_peak", "p_offset", "qrs_onset", "r",
         "qrs_offset", "t_onset", "t_peak", "t_offset")


def _qrs_edge(slope: np.ndarray, r: int, seed: int, rate: int) -> int | None:
    """Trace the local fast slope backwards through small gaps to its leading edge."""
    first = seed - round(0.045 * rate)
    last = r + round(0.012 * rate)
    if first < 0 or last >= len(slope) or first >= r:
        return None
    floor = slope[first:first + max(2, round(0.016 * rate))]
    noise = np.median(floor) + 4 * np.median(np.abs(floor - np.median(floor)))
    core = max(first, r - round(0.036 * rate))
    anchor = core + int(np.argmax(slope[core:last + 1]))
    height = float(slope[anchor])
    if height <= max(4 * noise, 1e-5):
        return None
    threshold = max(0.06 * height, 2 * noise)
    edge = anchor
    gap = max(1, round(0.010 * rate))
    for i in range(anchor - 1, first - 1, -1):
        if slope[i] >= threshold:
            edge = i
        elif edge - i > gap:
            break
    if edge <= first + 1 or edge >= r or abs(edge - seed) > round(0.045 * rate):
        return None
    return edge


def _local_point(candidates: dict[str, int], seed: int, rate: int) -> int | None:
    radius = round(0.045 * rate)
    spread = round(0.024 * rate)
    points = sorted((point, lead) for lead, point in candidates.items() if abs(point - seed) <= radius)
    groups = [
        [(point, lead) for point, lead in points[i:] if point - start <= spread]
        for i, (start, _) in enumerate(points)
    ]
    groups = [
        group for group in groups if len(group) >= 3
        and any(lead in ("I", "II") for _, lead in group)
        and any(lead.startswith("V") for _, lead in group)
    ]
    if not groups:
        return None
    best = max(groups, key=len)
    if any(len(group) == len(best) and group[0][0] > best[-1][0] for group in groups):
        return None
    return round(float(np.median([point for point, _ in best])))


def _fits_order(points: dict, name: str, candidate: int, r: int) -> bool:
    idx = ORDER.index(name)
    others = {**points, "r": r}
    return (
        all(others[key] < candidate for key in ORDER[:idx] if key in others)
        and all(candidate < others[key] for key in ORDER[idx + 1:] if key in others)
    )


def refine_beat_boundaries(
    signals: np.ndarray, rate: int, peaks: np.ndarray, lead_names: list[str],
    median: dict, rhythm: dict, before: list[dict],
) -> tuple[list[dict], list[dict]]:
    selected = {round(ms * rate / 1000) for ms in median.get("selectedRPeaksMs", [])}
    atypical = {
        round(beat["rMs"] * rate / 1000) for beat in rhythm["beats"]
        if beat["kind"] in ATYPICAL
    }
    ordinary = selected - atypical
    center = round(-median.get("startMs", 0) * rate / 1000)
    width = max((len(lead["medianMv"]) for lead in median.get("leads", {}).values()), default=0)
    template = {
        key: center + round(data["positionMs"] * rate / 1000)
        for key, data in median.get("boundaries", {}).items() if data["positionMs"] is not None
    }
    if len(ordinary) < 4:
        template = {}
    elif ordinary != selected:
        # If the existing template includes a rhythm flag, recreate its reference
        # coordinates from the remaining morphology-matched beats only.
        windows = [signals[r - center:r - center + width] for r in sorted(ordinary)]
        estimates = _delineate(np.median(windows, axis=0), center, rate, lead_names)
        template = {
            key: round(float(np.median(list(estimates[key].values()))))
            for key in BOUNDARIES if estimates[key]
        }

    qrs_leads = [(i, name) for i, name in enumerate(lead_names) if name in DEFAULT_LEADS]
    after, audit = [], []
    for r_sample, original in zip(peaks, before):
        r = int(r_sample)
        # Each local window uses exactly the same R-relative coordinates as the template.
        start = r - center
        points = dict(original)
        reasons = {}
        if r in atypical:
            status = "atypical_rhythm"
        elif r not in selected:
            status = "outside_median_group"
        elif not template or start < 0 or start + width > len(signals):
            status = "no_median_reference"
        else:
            status = "local_search"
            window = signals[start:start + width]
            local = _delineate(window, center, rate, lead_names)
            for boundary, reverse in (("qrs_onset", False), ("qrs_offset", True)):
                seed = template.get(boundary)
                if seed is None:
                    continue
                edges = {}
                for column, lead in qrs_leads:
                    trace = window[:, column]
                    oriented = trace[::-1] if reverse else trace
                    filtered = gaussian_filter1d(oriented, max(0.6, 0.003 * rate), mode="nearest")
                    slope = np.abs(np.gradient(filtered))
                    edge = _qrs_edge(
                        slope, width - 1 - center if reverse else center,
                        width - 1 - seed if reverse else seed, rate,
                    )
                    if edge is not None:
                        edges[lead] = width - 1 - edge if reverse else edge
                local[boundary] = edges
            for name in ("qrs_onset", "qrs_offset", "p_onset", "p_offset", "t_onset", "t_offset"):
                base = template.get(name)
                if base is None:
                    reasons[name] = "no_template_boundary"
                    continue
                estimate = _local_point(local.get(name, {}), base, rate)
                if estimate is None:
                    reasons[name] = "no_local_edge"
                    continue
                proposed = start + estimate
                previous = original.get(name)
                tolerance = round((0.020 if name.startswith("qrs_") else 0.035) * rate)
                if previous is not None and abs(previous - proposed) <= tolerance:
                    reasons[name] = "original_close_to_local_edge"
                elif not _fits_order(points, name, proposed, r):
                    reasons[name] = "would_conflict_with_other_wave_points"
                else:
                    points[name] = proposed
                    reasons[name] = "local_edge"

        def offsets(values: dict) -> dict:
            return {key: round((values[key] - r) * 1000 / rate, 3) if key in values else None
                    for key in BOUNDARIES}

        audit.append({
            "rMs": round(r * 1000 / rate),
            "status": status, "reasons": reasons,
            "before": {"boundariesMs": offsets(original), "intervals": estimate_intervals(original, rate)},
            "after": {"boundariesMs": offsets(points), "intervals": estimate_intervals(points, rate)},
        })
        after.append(points)
    return after, audit
