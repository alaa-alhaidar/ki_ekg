"""Beat timing and per-beat interval estimates from digital ECG."""

import neurokit2 as nk
import numpy as np

from app.services.digital_rhythm import analyze_digital_rhythm
from app.services.median_ecg import measure_median_beat
from app.services.p_wave import analyze_p_waves, apply_pq_quality
from app.services.qrs_onset_validation import validate_neurokit_intervals
from app.services.validated_output import summarize_validated_intervals
from app.services.validation_diagnostics import summarize_beats

INTERVALS = (
    ("PQ", "pq_ms", "p_onset", "qrs_onset"),
    ("QRS", "qrs_ms", "qrs_onset", "qrs_offset"),
    ("QT", "qt_ms", "qrs_onset", "t_offset"),
)


def measure_digital(
    samples: np.ndarray, rate: int, signals: np.ndarray, lead_names: list[str],
    *, include_diagnostics: bool = False,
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
    center = int(peaks[len(peaks) // 2])
    left = max(0, center - round(0.30 * rate))
    right = min(samples.size, center + round(0.45 * rate) + 1)
    result = {
        "heartRate": round(60_000 / float(np.median(rr)), 1),
        "rrMs": np.rint(rr).astype(int).tolist(),
        "rPeaksMs": np.rint(peaks * 1000 / rate).astype(int).tolist(),
        "durationMs": round(samples.size * 1000 / rate),
        "trace": clean[::max(1, rate // 100)].round(5).tolist(),
        "measuredBeat": {
            "startMs": round(left * 1000 / rate),
            "stepMs": 1000 / rate,
            "rPeakMs": round((center - left) * 1000 / rate),
            "samplesMv": samples[left:right].round(5).tolist(),
            "intervals": [],
        },
        **summarize_validated_intervals([]),
    }
    result["quality"]["total_beats"] = int(peaks.size)
    result["rhythmAnalysis"] = analyze_digital_rhythm(signals, rate, peaks, lead_names, result["heartRate"])
    result["medianBeat"] = measure_median_beat(signals, rate, peaks, lead_names)
    result["pWaveAnalysis"] = analyze_p_waves(signals, rate, peaks, lead_names, result["medianBeat"])
    try:
        _, waves = nk.ecg_delineate(clean, peaks, sampling_rate=rate, method="dwt")
    except (ValueError, IndexError, ZeroDivisionError):
        return result
    keys = ("ECG_P_Onsets", "ECG_R_Onsets", "ECG_R_Offsets", "ECG_T_Offsets")
    if any(np.shape(waves.get(key)) != peaks.shape for key in keys):
        return result
    p_offsets = waves.get("ECG_P_Offsets")
    if p_offsets is not None and np.shape(p_offsets) != peaks.shape:
        return result
    checks = validate_neurokit_intervals(signals, rate, peaks, waves, lead_names)
    for p_wave, beat in zip(result["pWaveAnalysis"]["beats"], checks):
        apply_pq_quality(p_wave, beat, rate)
    result["onsetValidation"] = checks
    if include_diagnostics:
        result["validationDiagnostics"] = summarize_beats(checks, rate)
    report = summarize_validated_intervals(checks)
    result.update(report)
    measurable = [
        beat for beat in checks
        if beat["onset_validation"]["accepted"]
        and any(beat[key] is not None for _, key, _, _ in INTERVALS)
    ]
    if measurable:
        beat = min(measurable, key=lambda beat: (
            -sum(beat[key] is not None for _, key, _, _ in INTERVALS),
            sum(abs(beat[key] - report[key])
                for _, key, _, _ in INTERVALS
                if beat[key] is not None and report[key] is not None),
            abs(beat["rpeak_sample"] - center),
        ))
        points = dict(beat["original_neurokit"])
        if beat["pq_ms"] is not None:
            points["p_onset"] = beat["pq_p_onset_sample"]
        valid = [item for item in INTERVALS if beat[item[1]] is not None]
        left = max(0, min(points[start] for _, _, start, _ in valid) - rate // 8)
        right = min(samples.size, max(points[end] for _, _, _, end in valid) + rate // 8 + 1)
        result["measuredBeat"] = {
            "startMs": round(left * 1000 / rate),
            "stepMs": 1000 / rate,
            "rPeakMs": round((beat["rpeak_sample"] - left) * 1000 / rate),
            "samplesMv": samples[left:right].round(5).tolist(),
            "intervals": [
                {
                    "label": label,
                    "startMs": round((points[start] - left) * 1000 / rate),
                    "endMs": round((points[end] - left) * 1000 / rate),
                    "ms": beat[key],
                }
                for label, key, start, end in valid
            ],
        }
    return result
