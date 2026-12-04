"""Regression tests for isolated, lead-specific QRS polarity changes."""

import numpy as np

from app.services.digital_rhythm import analyze_digital_rhythm


LEADS = "I II III AVR AVL AVF V1 V2 V3 V4 V5 V6".split()


def _regular_strip(invert_ii_at: int | None = None):
    rate = 500
    peaks = np.arange(1, 10) * rate
    t = np.arange(11 * rate) / rate
    amplitudes = np.linspace(0.7, 1.2, len(LEADS))
    # Normal V1 polarity differs from II across *all* beats.
    amplitudes[6] *= -1
    signal = np.zeros((len(t), len(LEADS)))
    for i, peak in enumerate(peaks):
        qrs = np.exp(-0.5 * ((t - peak / rate) / 0.012) ** 2)
        signal += qrs[:, None] * amplitudes
        if i == invert_ii_at:
            signal[:, 1] -= 2 * qrs * amplitudes[1]
    return analyze_digital_rhythm(signal, rate, peaks, LEADS, 60.0)


def test_constant_negative_polarity_in_v1_is_normal_across_beats():
    result = _regular_strip()
    assert all(not beat["discordantLeads"] for beat in result["beats"])
    assert result["beats"][4]["kind"] == "unremarkable"


def test_isolated_inverted_qrs_is_reported_without_forcing_a_pvc():
    result = _regular_strip(invert_ii_at=4)
    target = result["beats"][4]
    assert target["discordantLeads"] == ["II"]
    assert target["kind"] == "unremarkable"
    assert result["beats"][3]["discordantLeads"] == []
    assert result["beats"][5]["discordantLeads"] == []
