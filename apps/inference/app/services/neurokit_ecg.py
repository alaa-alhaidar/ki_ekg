"""Beat timing and per-beat interval estimates from digital ECG."""

import neurokit2 as nk
import numpy as np


def measure_digital(samples: np.ndarray, rate: int) -> dict | None:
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
        "intervals": {},
    }
    try:
        _, waves = nk.ecg_delineate(clean, peaks, sampling_rate=rate, method="dwt")
    except (ValueError, IndexError, ZeroDivisionError):
        return result
    keys = ("ECG_P_Onsets", "ECG_R_Onsets", "ECG_R_Offsets", "ECG_T_Offsets")
    p, onset, offset, t = (np.asarray(waves[key], dtype=float) for key in keys)
    if any(wave.shape != peaks.shape for wave in (p, onset, offset, t)):
        return result
    qrs = (onset >= 0) & (onset < peaks) & (peaks < offset) & (offset < samples.size)
    previous = np.r_[0, peaks[:-1]]
    following = np.r_[peaks[1:], samples.size]
    intervals = (
        ("PQ", p, onset, qrs & (previous < p) & (p < onset)),
        ("QRS", onset, offset, qrs),
        ("QT", onset, t, qrs & (offset < t) & (t < following)),
    )
    for label, start, end, valid in intervals:
        durations = (end[valid] - start[valid]) * 1000 / rate
        if durations.size >= 2:
            result["intervals"][label] = {
                "ms": round(float(np.median(durations))),
                "beats": int(durations.size),
            }
    complete = np.flatnonzero(intervals[0][3] & intervals[2][3])
    if complete.size and len(result["intervals"]) == len(intervals):
        difference = np.zeros(complete.size)
        for label, start, end, _ in intervals:
            median = result["intervals"][label]["ms"]
            difference += np.abs((end[complete] - start[complete]) * 1000 / rate - median)
        beat = complete[np.argmin(difference)]
        left = max(0, int(p[beat]) - rate // 8)
        right = min(samples.size, int(t[beat]) + rate // 8 + 1)
        result["measuredBeat"] = {
            "startMs": round(left * 1000 / rate),
            "stepMs": 1000 / rate,
            "samplesMv": samples[left:right].round(5).tolist(),
            "intervals": [
                {
                    "label": label,
                    "startMs": round((start[beat] - left) * 1000 / rate),
                    "endMs": round((end[beat] - left) * 1000 / rate),
                    "ms": round((end[beat] - start[beat]) * 1000 / rate),
                }
                for label, start, end, _ in intervals
            ],
        }
    return result
