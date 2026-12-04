"""Signal-based P-wave evidence, independent of the QRS onset verdict."""

import numpy as np
from scipy.ndimage import gaussian_filter1d
from scipy.signal import find_peaks, peak_widths


P_LEADS = ("II", "I", "V1", "V2", "V3", "V4", "V5", "V6")


def _lead_waves(raw: np.ndarray, rate: int) -> list[tuple[int | None, int, int | None, float]]:
    smooth = gaussian_filter1d(raw, max(0.6, 0.008 * rate), mode="nearest")
    edge = max(2, round(0.025 * rate))
    guard = max(2, round(0.015 * rate))
    baseline = np.linspace(np.median(smooth[:edge]), np.median(smooth[-edge:]), len(raw))
    residual = smooth - baseline
    noise = 1.4826 * np.median(np.abs(raw - smooth))
    candidates = []
    for polarity in (1, -1):
        wave = polarity * residual
        peaks, data = find_peaks(wave, prominence=max(0.018, 5 * noise))
        if not len(peaks):
            continue
        _, _, starts, ends = peak_widths(wave, peaks, rel_height=0.85)
        for peak, start, end, prominence, low_left, low_right in zip(
            peaks, starts, ends, data["prominences"], data["left_bases"], data["right_bases"],
        ):
            onset, offset = round(float(start)), round(float(end))
            if (
                0.035 * rate <= end - start <= 0.145 * rate and prominence <= 0.45
                and edge <= peak < len(raw) - edge
                and onset < peak < offset
                and abs(wave[low_left] - wave[low_right]) <= 0.35 * prominence
            ):
                candidates.append((
                    onset if onset >= guard else None, int(peak),
                    offset if offset < len(raw) - guard else None, float(prominence),
                ))
    return candidates


def _find_wave(window: np.ndarray, rate: int, names: list[str]) -> dict:
    candidates = []
    if len(window) >= round(0.13 * rate):
        for column, name in enumerate(names):
            candidates.extend((name, *wave) for wave in _lead_waves(window[:, column], rate))
    groups = []
    for _, _, peak, _, _ in candidates:
        votes = {}
        for candidate in candidates:
            name, _, other, _, prominence = candidate
            if peak <= other <= peak + round(0.045 * rate):
                if name not in votes or prominence > votes[name][-1]:
                    votes[name] = candidate
        chest = sum(name.startswith("V") for name in votes)
        if ("II" in votes and chest >= 1) or chest >= 3:
            groups.append(tuple(votes.values()))
    if not groups:
        return {
            "presence": "uncertain" if candidates else "unconfirmed",
            "onset": None, "peak": None, "offset": None, "support": [],
            "onset_spread": None, "reason": "insufficient_lead_support",
        }
    best = max(groups, key=lambda group: (len(group), any(item[0] == "II" for item in group)))
    if any(len(group) == len(best) and set(group).isdisjoint(best) for group in groups):
        return {
            "presence": "uncertain", "onset": None, "peak": None, "offset": None,
            "support": [], "onset_spread": None, "reason": "competing_p_waves",
        }
    _, onsets, peaks, offsets, _ = zip(*best)
    if max(peaks) - min(peaks) > round(0.025 * rate):
        return {
            "presence": "present", "onset": None, "peak": None, "offset": None,
            "support": sorted(wave[0] for wave in best), "onset_spread": None,
            "reason": "p_peak_disagreement",
        }
    positions = {}
    for name, points in (("onset", onsets), ("peak", peaks), ("offset", offsets)):
        visible = [point for point in points if point is not None]
        positions[name] = (
            round(float(np.median(visible)))
            if len(visible) >= 2 and max(visible) - min(visible) <= round(0.040 * rate) else None
        )
    if positions["onset"] is not None and positions["onset"] >= positions["peak"]:
        positions["onset"] = None
    if positions["offset"] is not None and positions["offset"] <= positions["peak"]:
        positions["offset"] = None
    beginning = [wave for wave in best if wave[1] is not None]
    onset_points = [wave[1] for wave in beginning]
    return {
        "presence": "present", **positions, "support": sorted(wave[0] for wave in best),
        "onset_spread": max(onset_points) - min(onset_points) if onset_points else None,
        "onset_support": [wave[0] for wave in beginning],
        "reason": "onset_disagreement" if positions["onset"] is None else "onset_detected",
    }


def analyze_p_waves(
    signals: np.ndarray, rate: int, peaks: np.ndarray, lead_names: list[str], median: dict,
) -> dict:
    columns = [lead_names.index(name) for name in P_LEADS if name in lead_names]
    names = [lead_names[column] for column in columns]
    signals = signals[:, columns]
    selected = {round(ms * rate / 1000) for ms in median.get("selectedRPeaksMs", [])}
    lookback = round(0.34 * rate)
    guard = round(0.07 * rate)
    starts = {
        int(r): max(0, int(r) - lookback,
                    int(peaks[i - 1]) + round(0.32 * rate) if i else 0)
        for i, r in enumerate(peaks)
    }
    # Reuse the existing median morphology group, but omit the beat being checked.
    # All reference strips share the same R-relative coordinates.
    reference = {
        r: signals[r - lookback:r - guard] for r in sorted(selected)
        if r in starts and starts[r] == r - lookback
    }
    beats = []

    def time_ms(sample: int | None) -> float | None:
        return round(sample * 1000 / rate, 3) if sample is not None else None

    for peak in peaks:
        r = int(peak)
        left, right = starts[r], r - guard
        found = _find_wave(signals[left:right], rate, names) if right > left else _find_wave(signals[:0], rate, names)
        independent = [window for k, window in reference.items() if k != r]
        template = _find_wave(np.median(independent, axis=0), rate, names) if r in selected and len(independent) >= 3 else None
        onset, apex, offset = (left + found[key] if found[key] is not None else None for key in ("onset", "peak", "offset"))
        median_onset = template["onset"] - lookback if template and template["onset"] is not None else None
        median_peak = template["peak"] - lookback if template and template["peak"] is not None else None
        validated = False
        reason = "window_unassessable" if right - left < round(0.13 * rate) else found["reason"]
        if onset is not None:
            support = found["onset_support"]
            if ("II" not in support or sum(name.startswith("V") for name in support) < 2
                    or found["onset_spread"] > round(0.020 * rate)):
                reason = "insufficient_onset_agreement"
            elif median_onset is None or median_peak is None:
                reason = "independent_median_unavailable"
            elif (abs(onset - r - median_onset) > round(0.020 * rate)
                  or abs(apex - r - median_peak) > round(0.025 * rate)):
                reason = "median_disagreement"
            else:
                reason = "supported_by_leads_and_median"
                validated = True
        beats.append({
            "rMs": time_ms(r),
            "presence": found["presence"],
            "onsetMs": time_ms(onset),
            "peakMs": time_ms(apex),
            "offsetMs": time_ms(offset),
            "onsetValidated": validated,
            "supportingLeads": found["support"],
            "medianOnsetRelativeMs": time_ms(median_onset),
            "reason": reason,
            "pqMs": None,
            "pqReason": "qrs_onset_not_assessed",
        })
    return {"beats": beats}


def apply_pq_quality(p_wave: dict, beat: dict, rate: int) -> None:
    """Release PQ only when independent P evidence and the existing QRS gate agree."""
    beat["pq_ms"] = None
    qrs = beat["onset_validation"]
    if not qrs["accepted"]:
        p_wave["pqReason"] = qrs.get("reason", "qrs_onset_not_assessed")
        return
    if not p_wave["onsetValidated"]:
        p_wave["pqReason"] = p_wave["reason"]
        return
    point = round(p_wave["onsetMs"] * rate / 1000)
    original = beat["original_neurokit"]["p_onset"]
    if original is not None and abs(original - point) > round(0.030 * rate):
        p_wave["pqReason"] = "neurokit_p_onset_disagreement"
        return
    qrs_onset = qrs["onset_sample"]
    if not point < qrs_onset or any(
        p_wave[key] is not None and p_wave[key] >= qrs_onset * 1000 / rate
        for key in ("peakMs", "offsetMs")
    ):
        p_wave["pqReason"] = "p_wave_overlaps_qrs"
        return
    duration = (qrs_onset - point) * 1000 / rate
    if not 0 < duration <= 400:
        p_wave["pqReason"] = "pq_outside_measurement_window"
        return
    p_wave["pqMs"] = beat["pq_ms"] = round(duration)
    beat["pq_p_onset_sample"] = point
    p_wave["pqReason"] = "supported"
