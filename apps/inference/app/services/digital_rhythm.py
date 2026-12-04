"""Conservative rhythm flags downstream of the existing R-peak detector."""

import numpy as np
from scipy.signal import butter, sosfiltfilt

from app.services.qrs_onset_validation import DEFAULT_LEADS, _slow_wave_edges


BEAT_MARKERS = {
    "possible_pvc": "V?",
    "possible_pac": "S?",
    "premature_uncertain": "E?",
    "atypical_qrs": "?",
}


def _shape_score(first: np.ndarray, second: np.ndarray) -> float:
    a = first - first.mean(axis=0)
    b = second - second.mean(axis=0)
    denom = np.linalg.norm(a, axis=0) * np.linalg.norm(b, axis=0)
    usable = denom > 1e-8
    if not usable.any():
        return 0.0
    return float(np.clip(np.median(np.sum(a * b, axis=0)[usable] / denom[usable]), -1, 1))


def _activity_span(window: np.ndarray, rate: int) -> float:
    """Relative QRS shape feature, independent of the reported QRS duration."""
    activity = np.abs(np.diff(window, axis=0))
    totals = activity.sum(axis=0)
    active = totals > 1e-4
    if not active.any():
        return 0.0
    energy = np.median(activity[:, active] / totals[active], axis=1)
    cumulative = np.cumsum(energy)
    first, last = np.searchsorted(cumulative, cumulative[-1] * np.array([0.1, 0.9]))
    return float((last - first) * 1000 / rate)


def _p_evidence(
    signals: np.ndarray, names: list[str], rate: int, peak: int, previous: int | None,
) -> tuple[bool, int | None, bool]:
    left = max(0, peak - round(0.30 * rate))
    right = peak - round(0.08 * rate)
    if previous is not None:
        left = max(left, previous + round(0.32 * rate))
    if right - left < round(0.15 * rate):
        return False, None, False
    estimates = []
    for column, name in enumerate(names):
        signal = signals[left:right, column]
        limits = _slow_wave_edges(signal, rate)
        if limits is None:
            continue
        start, end = limits
        if not 0.035 * rate <= end - start <= 0.13 * rate:
            continue
        baseline = (signal[start] + signal[end]) / 2
        wave = signal[start:end + 1] - baseline
        apex = int(np.argmax(np.abs(wave)))
        if not 0.025 <= abs(wave[apex]) <= 0.35:
            continue
        estimates.append((name, left + start + apex, bool(wave[apex] > 0)))
    tolerance = round(0.035 * rate)
    groups = [
        [item for item in estimates if sample <= item[1] <= sample + tolerance]
        for _, sample, _ in estimates
    ]
    groups = [
        group for group in groups if len(group) >= 2 and (
            len(names) <= 2 or any(name in ("I", "II") for name, _, _ in group)
        )
    ]
    if not groups:
        return True, None, False
    best = max(groups, key=len)
    if any(len(group) == len(best) and {n for n, _, _ in group}.isdisjoint(
        n for n, _, _ in best
    ) for group in groups):
        return True, None, False
    return True, round(float(np.median([sample for _, sample, _ in best]))), any(
        name == "II" and positive for name, _, positive in best
    )


def _patterns(beats: list[dict], compare) -> list[dict]:
    def repeats(start: int, step: int, kind: str) -> bool:
        following = start + step
        if following >= len(beats) or beats[following]["kind"] != kind:
            return False
        # Compare each intervening phase to the corresponding beat in the next cycle.
        # In bigeminy its immediate neighbors are both ectopic, so its label alone
        # cannot establish whether the intervening morphology is stable.
        for offset in range(1, step):
            current, next_phase = start + offset, following + offset
            if beats[current]["kind"] in {"possible_pvc", "possible_pac", "premature_uncertain"}:
                return False
            if next_phase < len(beats):
                agreement = compare(current, next_phase)
                if agreement is None or agreement < 0.85:
                    return False
        return True

    patterns = []
    for step, label in ((2, "bigeminy"), (3, "trigeminy")):
        for i in range(len(beats) - 2 * step):
            kind = beats[i]["kind"]
            if kind not in {"possible_pvc", "possible_pac"}:
                continue
            if i >= step and beats[i - step]["kind"] == kind and repeats(i - step, step, kind):
                continue
            end = i
            while repeats(end, step, kind):
                end += step
            if end - i >= 2 * step:
                patterns.append({
                    "kind": label, "beatKind": kind,
                    "startMs": beats[i]["rMs"], "endMs": beats[end]["rMs"],
                })
    return patterns


def analyze_digital_rhythm(
    signals: np.ndarray, rate: int, peaks: np.ndarray, lead_names: list[str], heart_rate: float,
) -> dict:
    """Analyze the given peaks without adding, removing or re-timing any."""
    indices = [i for i, name in enumerate(lead_names) if name in DEFAULT_LEADS]
    if len(lead_names) <= 2:  # Also support independent two-lead benchmark records.
        indices = list(range(len(lead_names)))
    names = [lead_names[i] for i in indices]
    values = signals[:, indices]
    band = butter(2, (2, min(35, rate * 0.4)), btype="bandpass", fs=rate, output="sos")
    filtered = sosfiltfilt(band, values, axis=0)
    high = butter(2, min(38, rate * 0.43), btype="highpass", fs=rate, output="sos")
    noise = sosfiltfilt(high, values, axis=0)
    rr = np.diff(peaks) * 1000 / rate
    reference = float(np.median(rr))
    # Compare independently measured channels in small, synchronized QRS windows.
    half = round(0.10 * rate)
    windows = []
    quality = []
    for peak in peaks:
        left, right = int(peak) - half, int(peak) + half + 1
        if left < 0 or right > len(values):
            windows.append(None)
            quality.append(np.zeros(len(indices), dtype=bool))
            continue
        segment = filtered[left:right]
        amplitude = np.ptp(segment, axis=0)
        noise_rms = np.sqrt(np.mean(noise[left:right] ** 2, axis=0))
        windows.append(segment)
        quality.append((amplitude >= 0.08) & (noise_rms <= 0.10 * amplitude))

    def compare(i: int, j: int) -> float | None:
        if i < 0 or j < 0 or i >= len(windows) or j >= len(windows):
            return None
        good = quality[i] & quality[j]
        if good.sum() < min(2, len(indices)) or windows[i] is None or windows[j] is None:
            return None
        # A small offset is allowed in the shape comparison only. R times stay fixed.
        lag = max(1, round(0.012 * rate))
        first = windows[i][lag:-lag, good]
        return max(
            _shape_score(first, windows[j][offset:offset + len(first), good])
            for offset in range(2 * lag + 1)
        )

    def lead_correlations(i: int, j: int) -> dict[str, float] | None:
        """Per-lead QRS agreement; do not hide one inverted lead in a median."""
        if i < 0 or j < 0 or i >= len(windows) or j >= len(windows):
            return None
        if windows[i] is None or windows[j] is None:
            return None
        good = quality[i] & quality[j]
        if good.sum() < min(2, len(indices)):
            return None
        lag = max(1, round(0.012 * rate))
        first = windows[i][lag:-lag]
        result = {}
        for column in np.flatnonzero(good):
            a = first[:, column]
            a = a - a.mean()
            anorm = np.linalg.norm(a)
            if anorm <= 1e-8:
                continue
            scores = []
            for offset in range(2 * lag + 1):
                b = windows[j][offset:offset + len(a), column]
                b = b - b.mean()
                bnorm = np.linalg.norm(b)
                if bnorm > 1e-8:
                    scores.append(float(np.dot(a, b) / (anorm * bnorm)))
            if scores:
                result[names[column]] = float(max(scores))
        return result or None

    similarities = [compare(i - 1, i) for i in range(len(peaks))]
    p_waves = [
        _p_evidence(values[:, quality[i]], [name for name, good in zip(names, quality[i]) if good],
                    rate, int(peak), int(peaks[i - 1]) if i else None)
        if quality[i].sum() >= 2 else (False, None, False)
        for i, peak in enumerate(peaks)
    ]
    beats = []
    for i, peak in enumerate(peaks):
        incoming = float(rr[i - 1]) if i else None
        following = float(rr[i]) if i < len(rr) else None
        # Exclude the two intervals that touch this beat from its local cadence estimate.
        neighbors_before, neighbors_after = rr[max(0, i - 5):max(0, i - 1)], rr[i + 1:i + 5]
        # Use balanced context when possible, so a repeating short-long sequence
        # cannot dominate just because one side has an extra interval.
        n = min(len(neighbors_before), len(neighbors_after))
        cadence = float(np.median(np.r_[neighbors_before[-n:], neighbors_after[:n]])) if n >= 2 else reference
        early = 100 * (1 - incoming / cadence) if incoming is not None and cadence > 0 else None
        previous_score = similarities[i]
        next_score = similarities[i + 1] if i + 1 < len(peaks) else None
        neighbors = compare(i - 1, i + 1)
        # Only flag an isolated channel change if the surrounding beats agree.
        # This is a morphology warning, not a PVC diagnosis.
        discordant_leads = []
        if neighbors is not None and neighbors >= 0.85:
            prior_channels = lead_correlations(i - 1, i)
            next_channels = lead_correlations(i, i + 1)
            if prior_channels and next_channels:
                discordant_leads = sorted(
                    name for name in prior_channels.keys() & next_channels.keys()
                    if prior_channels[name] < 0.40 and next_channels[name] < 0.40
                )
        common = quality[i - 1] & quality[i] & quality[i + 1] if 0 < i < len(peaks) - 1 else None
        context = (
            common is not None and common.sum() >= 2 and neighbors is not None and neighbors >= 0.85
            and previous_score is not None and next_score is not None
            and windows[i] is not None
        )
        shape = "uncertain"
        broad = False
        if context:
            if min(previous_score, next_score) >= 0.85:
                shape = "similar"
            elif max(previous_score, next_score) < 0.75:
                shape = "different"
            if shape == "different":
                span = _activity_span(windows[i][:, common], rate)
                usual_span = np.mean([_activity_span(windows[j][:, common], rate) for j in (i - 1, i + 1)])
                broad = span >= 1.25 * usual_span and span - usual_span >= 15
        usable_p, p_peak, _ = p_waves[i]
        premature = early is not None and early >= 18
        kind = "unremarkable" if shape == "similar" else "uncertain"
        if premature:
            kind = "premature_uncertain"
            if context and following is not None:
                if shape == "different" and broad and following >= 1.10 * cadence:
                    kind = "possible_pvc"
                elif shape == "similar" and p_peak is not None and incoming + following < 1.90 * cadence:
                    neighbor_delays = [
                        int(peaks[j]) - p_waves[j][1] for j in (i - 1, i + 1)
                        if p_waves[j][1] is not None
                    ]
                    if neighbor_delays and abs(int(peak) - p_peak - np.median(neighbor_delays)) >= 0.02 * rate:
                        kind = "possible_pac"
        elif shape == "different":
            kind = "atypical_qrs"
        beats.append({
            "rMs": round(float(peak) * 1000 / rate),
            "rrBeforeMs": round(incoming) if incoming is not None else None,
            "rrAfterMs": round(following) if following is not None else None,
            "prematurityPct": round(early, 1) if early is not None else None,
            "shape": shape,
            "discordantLeads": discordant_leads,
            "previousSimilarity": round(previous_score, 2) if previous_score is not None else None,
            "nextSimilarity": round(next_score, 2) if next_score is not None else None,
            "pEvidence": "present" if p_peak is not None else "unconfirmed" if usable_p else "unassessable",
            "kind": kind,
        })

    rr_change = float(np.median(np.abs(np.diff(rr))) / reference)
    variable = float(np.mean(np.abs(rr - reference) > 0.12 * reference))
    regularity = "undetermined"
    if len(rr) >= 5 and sum(mask.sum() >= 2 for mask in quality) >= 0.75 * len(peaks):
        if rr_change <= 0.06 and variable <= 0.20:
            regularity = "regular"
        elif rr_change >= 0.10 or variable >= 0.35:
            regularity = "irregular"
    p_delays = [int(peak) - p for peak, (_, p, _) in zip(peaks, p_waves) if p is not None]
    coherent_p = (
        len(p_delays) >= 0.7 * len(peaks)
        and np.percentile(p_delays, 90) - np.percentile(p_delays, 10) <= 0.04 * rate
        and sum(positive for _, _, positive in p_waves) >= 0.7 * len(peaks)
    )
    patterns = _patterns(beats, compare)
    sinus = regularity == "regular" and coherent_p and not any(
        beat["kind"] in BEAT_MARKERS for beat in beats
    )
    interpretable_p = sum(usable for usable, _, _ in p_waves)
    similar_transitions = sum(score is not None and score >= 0.85 for score in similarities)
    periodic_rr = len(rr) >= 6 and any(
        np.median(np.abs(rr[period:] - rr[:-period])) <= 0.06 * reference
        for period in (2, 3)
    )
    possible_af = (
        regularity == "irregular" and peaks[-1] - peaks[0] >= 20 * rate and len(rr) >= 15
        and rr_change >= 0.12 and variable >= 0.40 and not periodic_rr and not patterns
        and interpretable_p >= 0.7 * len(peaks) and len(p_delays) <= 0.2 * len(peaks)
        and similar_transitions >= 0.8 * len(rr)
        and sum(beat["kind"] in ("possible_pvc", "possible_pac", "atypical_qrs") for beat in beats) <= 0.1 * len(peaks)
    )
    return {
        "regularity": regularity,
        "rateFlag": "slow" if heart_rate < 60 else "fast" if heart_rate > 100 else "neither",
        "atrialPattern": "sinus_compatible" if sinus else "possible_af" if possible_af else "undetermined",
        "pSupportedBeats": len(p_delays),
        "pAssessableBeats": interpretable_p,
        "patterns": patterns,
        "beats": beats,
    }
