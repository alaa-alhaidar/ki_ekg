"""Conservative multi-lead quality gate for NeuroKit ECG_R_Onsets.

Research prototype only; no clinical diagnostic approval.
Inputs:
  signals: array, (samples, leads), voltages in any consistent units per lead.
  sampling_rate: Hz
  rpeak, neurokit_onset: sample indices (not milliseconds).
  lead_names: names in the same order as columns.

The module DOES NOT automatically replace NeuroKit's onset. An implausible
or disputed boundary is rejected, so derived PR/PQ, QRS and QT become null.
"""

from __future__ import annotations

from dataclasses import dataclass, asdict
import math
from typing import Optional, Mapping, Sequence, Any

import numpy as np
from scipy.signal import butter, sosfiltfilt
from scipy.ndimage import uniform_filter1d

# Prefer measured leads over derived frontal leads to limit redundant votes.
DEFAULT_LEADS = ("I", "II", "V1", "V2", "V3", "V4", "V5", "V6")


def _index(value: Any, n: int) -> Optional[int]:
    """Return a safe integer sample index (NeuroKit may provide NaN)."""
    if value is None:
        return None
    try:
        x = float(value)
    except (ValueError, TypeError):
        return None
    if not math.isfinite(x) or x < 0 or x >= n:
        return None
    return int(round(x))


@dataclass
class QRSOnsetCheck:
    accepted: bool
    nk_onset: Optional[int]
    onset_sample: Optional[int]  # only set when validated
    consensus_sample: Optional[int]  # diagnostic marker, NOT automatically accepted
    supporting_leads: tuple[str, ...]
    all_lead_estimates: dict[str, int]
    reason: str

    def to_dict(self) -> dict:
        return asdict(self)


def _per_lead_onset(x: np.ndarray, fs: float, r: int) -> Optional[int]:
    """Estimate onset of the main QRS slope cluster near an existing R peak.

    This is corroborating evidence, NOT a stand-alone clinical QRS delineator.
    Operates on zero-phase bandpass-filtered signal with locally smoothed slope.
    """
    n = len(x)
    if n < 8 or not np.isfinite(x).all():
        return None
    nyq = fs / 2
    high = min(35.0, nyq * 0.8)
    if high <= 5.0:
        return None
    sos = butter(2, (5.0, high), btype="bandpass", fs=fs, output="sos")
    try:
        filtered = sosfiltfilt(sos, x)
    except ValueError:
        return None
    # Per-sample slope magnitude; smoother over ~20 ms.
    slope = np.abs(np.diff(filtered, prepend=filtered[0]))
    smooth_samples = max(1, int(round(0.02 * fs)))
    energy = uniform_filter1d(slope, size=smooth_samples, mode="nearest")

    # Noise threshold, using median absolute deviation across whole strip.
    med = float(np.median(energy))
    mad = float(np.median(np.abs(energy - med)))
    noise = med + 3.0 * 1.4826 * mad

    # Anchor to known R peak; allows inverted QRS in other leads.
    center_lo = max(0, r - round(0.05 * fs))
    center_hi = min(n, r + round(0.06 * fs) + 1)
    if center_hi <= center_lo:
        return None
    anchor = center_lo + int(np.argmax(energy[center_lo:center_hi]))
    peak = float(energy[anchor])
    if not np.isfinite(peak) or peak <= max(noise, 1e-10):
        return None

    threshold = max(0.20 * peak, noise)
    lower_limit = max(0, r - round(0.16 * fs))
    # Climb left through contiguous significant slope; one small gap tolerated.
    left = anchor
    gap = 0
    max_gap = max(1, round(0.01 * fs))
    for i in range(anchor - 1, lower_limit - 1, -1):
        if energy[i] >= threshold:
            left = i
            gap = 0
        else:
            gap += 1
            if gap > max_gap:
                break
    return max(0, left - 1)


def _compare_boundary(
    candidate: Optional[int], estimates: dict[str, int], fs: float,
    *, tolerance_ms: float = 30, spread_ms: float = 30, min_support: int = 3,
) -> QRSOnsetCheck:
    if len(estimates) < min_support:
        return QRSOnsetCheck(False, candidate, None, None, (), estimates, "insufficient_clean_leads")
    spread = max(1, round(spread_ms * fs / 1000))
    ordered = sorted(estimates.items(), key=lambda item: item[1])
    groups = [
        [v for v in ordered[i:] if v[1] - start <= spread]
        for i, (_, start) in enumerate(ordered)
    ]
    if max(map(len, groups)) < min_support:
        return QRSOnsetCheck(False, candidate, None, None, (), estimates, "no_multilead_consensus")
    diverse = [
        group for group in groups if len(group) >= min_support
        and any(name in ("I", "II") for name, _ in group)
        and sum(name.startswith("V") for name, _ in group) >= 2
    ]
    if not diverse:
        return QRSOnsetCheck(False, candidate, None, None, (), estimates, "insufficient_lead_diversity")
    best = max(diverse, key=len)
    if any(len(group) == len(best) and group[0][1] > best[-1][1] for group in diverse):
        return QRSOnsetCheck(False, candidate, None, None, (), estimates, "ambiguous_multilead_consensus")
    consensus = int(round(np.median([value for _, value in best])))
    leads = tuple(name for name, _ in best)
    if candidate is None:
        return QRSOnsetCheck(False, None, None, consensus, leads, estimates, "missing_neurokit_boundary")
    tolerance = max(1, round(tolerance_ms * fs / 1000))
    if abs(candidate - consensus) > tolerance:
        return QRSOnsetCheck(False, candidate, None, consensus, leads, estimates, "neurokit_multilead_disagreement")
    return QRSOnsetCheck(True, candidate, candidate, consensus, leads, estimates, "validated")


def _slow_wave_edges(x: np.ndarray, fs: float) -> Optional[tuple[int, int]]:
    """Find a full deflection between quiet window edges, independent of NeuroKit."""
    edge = max(2, round(0.03 * fs))
    if len(x) < 4 * edge or not np.isfinite(x).all():
        return None
    smooth = uniform_filter1d(x, size=max(1, round(0.02 * fs)), mode="nearest")
    left = float(np.median(smooth[:edge]))
    right = float(np.median(smooth[-edge:]))
    residual = smooth - np.linspace(left, right, smooth.size)
    peak = edge + int(np.argmax(np.abs(residual[edge:-edge])))
    height = abs(float(residual[peak]))
    noise = float(np.max(np.abs(np.r_[smooth[:edge] - left, smooth[-edge:] - right])))
    if height <= max(5 * noise, 2 * abs(right - left), 1e-10):
        return None
    quiet = np.abs(residual) <= max(0.15 * height, 2 * noise)
    before = np.flatnonzero(quiet[:peak])
    after = np.flatnonzero(quiet[peak + 1:])
    if not before.size or not after.size:
        return None
    onset, offset = int(before[-1]), int(peak + 1 + after[0])
    # A second deflection or a boundary that hits the search edge is ambiguous.
    if onset < edge or offset >= len(x) - edge:
        return None
    if np.any(np.abs(residual[:onset]) > 0.30 * height) or np.any(
        np.abs(residual[offset + 1:]) > 0.30 * height
    ):
        return None
    return onset, offset


def _slow_wave_check(
    channels: dict[str, np.ndarray], fs: float, candidate: Optional[int],
    left: int, right: int, *, onset: bool,
) -> QRSOnsetCheck:
    estimates = {}
    if left >= 0 and right > left:
        for name, signal in channels.items():
            if right > len(signal):
                continue
            limits = _slow_wave_edges(signal[left:right], fs)
            if limits is not None:
                estimates[name] = left + limits[0 if onset else 1]
    return _compare_boundary(candidate, estimates, fs)


def validate_qrs_onset(
    signals: np.ndarray,
    sampling_rate: float,
    rpeak: int,
    neurokit_onset: Any,
    lead_names: Sequence[str],
    *,
    p_offset: Any = None,
    tolerance_ms: float = 30.0,
    spread_ms: float = 30.0,
    min_support: int = 3,
) -> QRSOnsetCheck:
    """Validate one NeuroKit onset against synchronized, non-derived leads.

    Conservative behavior: disagreement -> reject; do not silently 'correct'.
    The lead votes are heuristic and may also be wrong (esp. low SNR, pacing).
    """
    x = np.asarray(signals, dtype=float)
    if x.ndim != 2 or x.shape[1] != len(lead_names):
        raise ValueError("signals must have shape (n_samples, len(lead_names))")
    fs = float(sampling_rate)
    if not math.isfinite(fs) or fs < 80:
        raise ValueError("Expected sampling rate >=80 Hz")
    n = x.shape[0]
    r = _index(rpeak, n)
    nk = _index(neurokit_onset, n)
    if r is None:
        return QRSOnsetCheck(False, nk, None, None, (), {}, "invalid_rpeak")
    if nk is None:
        return QRSOnsetCheck(False, None, None, None, (), {}, "missing_neurokit_onset")
    if nk >= r or (r - nk) / fs > 0.22:
        return QRSOnsetCheck(False, nk, None, None, (), {}, "onset_outside_pre_r_window")

    estimates: dict[str, int] = {}
    for j, name in enumerate(lead_names):
        if name.upper() not in DEFAULT_LEADS:
            continue
        estimate = _per_lead_onset(x[:, j], fs, r)
        if estimate is not None and estimate < r:
            estimates[name.upper()] = estimate
    check = _compare_boundary(
        nk, estimates, fs, tolerance_ms=tolerance_ms, spread_ms=spread_ms, min_support=min_support,
    )
    # Retain signal evidence even if NeuroKit's own P offset conflicts.
    po = _index(p_offset, n)
    if po is not None and nk < po:
        return QRSOnsetCheck(
            False, nk, None, check.consensus_sample, check.supporting_leads, estimates, "qrs_overlaps_p_wave",
        )
    return check


def _wave(waves: Mapping[str, Sequence], key: str, i: int, n: int) -> Optional[int]:
    values = waves.get(key, [])
    if values is None or i >= len(values):
        return None
    return _index(values[i], n)


def validate_neurokit_intervals(
    signals: np.ndarray,
    sampling_rate: float,
    rpeaks: Sequence[int],
    waves: Mapping[str, Sequence],
    lead_names: Sequence[str],
) -> list[dict]:
    """Return one report per beat; invalid onset -> PQ/QRS/QT all null.

    Assumes NeuroKit wave arrays align by beat index with rpeaks.
    Check alignment in the calling app; no inference when data are missing.
    """
    n = len(signals)
    fs = float(sampling_rate)
    channels = {
        name.upper(): signals[:, j] for j, name in enumerate(lead_names)
        if name.upper() in DEFAULT_LEADS
    }
    out: list[dict] = []
    for i, raw_r in enumerate(rpeaks):
        r = _index(raw_r, n)
        previous = _index(rpeaks[i - 1], n) if i else None
        following = _index(rpeaks[i + 1], n) if i + 1 < len(rpeaks) else None
        pon = _wave(waves, "ECG_P_Onsets", i, n)
        poff = _wave(waves, "ECG_P_Offsets", i, n)
        qon = _wave(waves, "ECG_R_Onsets", i, n)
        qoff = _wave(waves, "ECG_R_Offsets", i, n)
        tend = _wave(waves, "ECG_T_Offsets", i, n)
        validation = validate_qrs_onset(
            signals, fs, raw_r, qon, lead_names, p_offset=poff
        )
        end_estimates = {}
        if r is not None:
            for name, signal in channels.items():
                estimate = _per_lead_onset(signal[::-1], fs, n - 1 - r)
                if estimate is not None and n - 1 - estimate > r:
                    end_estimates[name] = n - 1 - estimate
        end_check = _compare_boundary(qoff, end_estimates, fs)
        start_ref = validation.consensus_sample
        end_ref = end_check.consensus_sample
        p_check = _slow_wave_check(
            channels, fs, pon,
            max(previous + 1 if previous is not None else 0, r - round(0.35 * fs))
            if r is not None else 0,
            start_ref - round(0.03 * fs) if start_ref is not None else 0,
            onset=True,
        )
        t_check = _slow_wave_check(
            channels, fs, tend,
            end_ref + round(0.06 * fs) if end_ref is not None else 0,
            min(n, r + round(0.65 * fs),
                following - round(0.25 * fs) if following is not None else n)
            if r is not None and end_ref is not None else 0,
            onset=False,
        )
        pq = qrs = qt = None
        if validation.accepted and r is not None and qon is not None:
            if (end_check.accepted and qoff is not None and r < qoff
                    and (following is None or qoff < following) and (qoff - qon) / fs <= 0.26):
                qrs = round((qoff - qon) * 1000 / fs)
            if (p_check.accepted and pon is not None and (previous is None or previous < pon)
                    and pon < qon and (qon - pon) / fs <= 0.40):
                pq = round((qon - pon) * 1000 / fs)
            if (t_check.accepted and tend is not None and (following is None or tend < following)
                    and end_ref is not None and end_ref < tend and (tend - qon) / fs <= 0.75):
                qt = round((tend - qon) * 1000 / fs)
        out.append({
            "beat_index": i,
            "rpeak_sample": r,
            "original_neurokit": {
                "p_onset": pon, "p_offset": poff, "qrs_onset": qon, "qrs_offset": qoff,
                "t_offset": tend,
            },
            "onset_validation": validation.to_dict(),
            "onset_delta_ms": round((qon - start_ref) * 1000 / fs, 3)
            if qon is not None and start_ref is not None else None,
            "boundary_validation": {
                "p_onset": p_check.to_dict(),
                "qrs_offset": end_check.to_dict(),
                "t_offset": t_check.to_dict(),
            },
            "pq_ms": pq,
            "qrs_ms": qrs,
            "qt_ms": qt,
            "intervals_reliable": qrs is not None,
            "sample_resolution_ms": round(1000.0 / fs, 3),
        })
    return out
