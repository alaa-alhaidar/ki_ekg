"""Exploratory beat timing measurements from digitized ECG strips."""

from pathlib import Path

import numpy as np
from scipy.signal import butter, find_peaks, sosfiltfilt

FS = 500


def measure_strip(samples: np.ndarray) -> dict | None:
    if samples.ndim != 1 or samples.size < 1250 or not np.isfinite(samples).all():
        return None
    filtered = sosfiltfilt(butter(3, (5, 25), fs=FS, btype="bandpass", output="sos"), samples)
    envelope = np.abs(filtered)
    scale = np.quantile(envelope, 0.98)
    if scale < 1e-8:
        return None
    peaks, _ = find_peaks(envelope, height=scale * 0.55, prominence=scale * 0.35, distance=FS * 0.24)
    peaks = peaks[(peaks >= FS * 0.12) & (peaks < samples.size - FS * 0.12)]
    rr = np.diff(peaks) / FS
    if rr.size < 2:
        return None
    return {
        "heartRate": round(60 / float(np.median(rr)), 1),
        "rrMs": np.rint(rr * 1000).astype(int).tolist(),
        "rPeaksMs": (peaks * 1000 // FS).tolist(),
        "durationMs": samples.size * 1000 // FS,
        "trace": filtered[::5].round(5).tolist(),
    }


def measure_record(directory: Path) -> dict:
    long_strip = directory / "lead_i.npy"
    if long_strip.is_file():
        result = measure_strip(np.load(long_strip, allow_pickle=False))
        if result:
            return {"status": "complete", "lead": "I", **result}
    strips = directory / "short_leads.npz"
    if strips.is_file():
        with np.load(strips, allow_pickle=False) as signals:
            for lead in ("II", "I", "V5", "V6", *signals.files):
                if lead in signals:
                    result = measure_strip(signals[lead])
                    if result:
                        return {"status": "complete", "lead": lead, **result}
    return {"status": "missing_lead"}
