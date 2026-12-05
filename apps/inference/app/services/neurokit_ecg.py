"""Beat timing and per-beat interval estimates from digital ECG."""

import neurokit2 as nk
import numpy as np

from app.services.digital_rhythm import analyze_digital_rhythm
from app.services.interval_estimates import INTERVALS, estimate_intervals, interval_spans, wave_markers
from app.services.median_ecg import measure_median_beat
from app.services.median_refinement import refine_beat_boundaries
from app.services.p_wave import analyze_p_waves


WAVE_KEYS = {
    "p_onset": "ECG_P_Onsets",
    "p_peak": "ECG_P_Peaks",
    "p_offset": "ECG_P_Offsets",
    "qrs_onset": "ECG_R_Onsets",
    "qrs_offset": "ECG_R_Offsets",
    "t_peak": "ECG_T_Peaks",
    "t_onset": "ECG_T_Onsets",
    "t_offset": "ECG_T_Offsets",
}


def _beat_points(waves: dict, peaks: np.ndarray, sample_count: int) -> list[dict]:
    aligned = {
        name: np.asarray(waves[key], dtype=float)
        for name, key in WAVE_KEYS.items() if np.shape(waves.get(key)) == peaks.shape
    }
    points = []
    for i, r in enumerate(peaks):
        left = int(peaks[i - 1]) + 1 if i else 0
        right = int(peaks[i + 1]) if i + 1 < len(peaks) else sample_count
        beat = {}
        for name, values in aligned.items():
            if not np.isfinite(values[i]):
                continue
            sample = round(float(values[i]))
            before_r = name.startswith("p_") or name == "qrs_onset"
            if left <= sample < right and (sample < r if before_r else sample > r):
                beat[name] = sample
        points.append(beat)
    return points


def measure_digital(
    samples: np.ndarray, rate: int, signals: np.ndarray, lead_names: list[str],
) -> dict | None:
    if np.ptp(samples) <= 1e-8:
        return None
    try:
        clean = nk.ecg_clean(samples, sampling_rate=rate)
        _, info = nk.ecg_peaks(clean, sampling_rate=rate)
    except (ValueError, IndexError, ZeroDivisionError):
        return None
    peaks = np.asarray(info["ECG_R_Peaks"])
    if peaks.size < 3:
        return None
    rr = np.diff(peaks) * 1000 / rate
    result = {
        "heartRate": round(60_000 / float(np.median(rr)), 1),
        "rrMs": np.rint(rr).astype(int).tolist(),
        "rPeaksMs": np.rint(peaks * 1000 / rate).astype(int).tolist(),
        "durationMs": round(samples.size * 1000 / rate),
        "trace": clean[::max(1, rate // 100)].round(5).tolist(),
    }
    result["rhythmAnalysis"] = analyze_digital_rhythm(signals, rate, peaks, lead_names, result["heartRate"])
    result["medianBeat"] = measure_median_beat(signals, rate, peaks, lead_names)
    result["pWaveAnalysis"] = analyze_p_waves(signals, rate, peaks, lead_names, result["medianBeat"])
    try:
        _, waves = nk.ecg_delineate(clean, peaks, sampling_rate=rate, method="dwt")
    except (ValueError, IndexError, ZeroDivisionError):
        waves = {}
    points = _beat_points(waves, peaks, samples.size)
    points, comparison = refine_beat_boundaries(
        signals, rate, peaks, lead_names, result["medianBeat"], result["rhythmAnalysis"], points,
    )
    result["delineationComparison"] = comparison
    estimates = [estimate_intervals(beat, rate) for beat in points]
    counts = {}
    for key in INTERVALS:
        available = [beat[key] for beat in estimates if beat[key] is not None]
        result[key] = round(float(np.median(available))) if available else None
        counts[key] = len(available)
    result["intervalEstimateCounts"] = counts
    for wave, beat in zip(result["pWaveAnalysis"]["beats"], estimates):
        wave["pqMs"] = beat["pq_ms"]
    center = len(peaks) // 2
    index = min(range(len(peaks)), key=lambda i: (
        -sum(value is not None for value in estimates[i].values()),
        sum(abs(value - result[key]) for key, value in estimates[i].items() if value is not None),
        abs(i - center),
    ))
    r = int(peaks[index])
    beat = points[index]
    left = max(0, min(r - round(0.30 * rate), min(beat.values(), default=r) - rate // 16))
    right = min(samples.size, max(r + round(0.45 * rate), max(beat.values(), default=r) + rate // 16) + 1)
    automatic_points = {"r_peak": r, **beat}
    result["measuredBeat"] = {
        "startMs": round(left * 1000 / rate),
        "stepMs": 1000 / rate,
        "rPeakMs": round((r - left) * 1000 / rate, 3),
        "samplesMv": samples[left:right].round(5).tolist(),
        "originalLeadsMv": {
            name: signals[left:right, column].tolist() for column, name in enumerate(lead_names)
        },
        "automaticPoints": [
            {"kind": name, "sampleIndex": position - left}
            for name, position in sorted(automatic_points.items(), key=lambda item: item[1])
        ],
        "markers": wave_markers(beat, r, left, rate),
        "intervals": interval_spans(beat, estimates[index], left, rate),
    }
    return result
