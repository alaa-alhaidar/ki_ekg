"""Read a PTB-XL-style WFDB pair without following header file references."""

from base64 import b64encode
from io import BytesIO
import re

from fastapi import HTTPException
from matplotlib.figure import Figure
import numpy as np
from scipy.signal import resample_poly

from app.services.rhythm import FS, measure_strip

RAW_ECG_TYPE = "application/octet-stream"
LEADS = ("I", "II", "III", "AVR", "AVL", "AVF", "V1", "V2", "V3", "V4", "V5", "V6")


def decode_pair(payload: bytes) -> tuple[np.ndarray, int, list[str]]:
    header_size = int.from_bytes(payload[:4], "big")
    if not 0 < header_size <= 8192:
        raise ValueError()
    lines = payload[4:4 + header_size].decode("ascii").splitlines()
    _, channels, rate, count, *_ = lines[0].split()
    rate, count = int(rate), int(count)
    if channels != "12" or rate not in {100, 500} or not rate * 2.5 <= count <= rate * 60:
        raise ValueError()
    raw = payload[4 + header_size:]
    if len(raw) != count * 12 * 2:
        raise ValueError()
    names, gains, baselines = [], [], []
    for line in lines[1:13]:
        fields = line.split()
        gain = re.fullmatch(r"(\d+(?:\.\d+)?)(?:\((-?\d+)\))?/mV", fields[2])
        if fields[1] != "16" or not gain or float(gain[1]) <= 0:
            raise ValueError()
        names.append(fields[8].upper())
        gains.append(float(gain[1]))
        baselines.append(int(gain[2] or fields[4]))
    if set(names) != set(LEADS):
        raise ValueError()
    samples = np.frombuffer(raw, dtype="<i2").reshape(count, 12)
    if (samples == -32768).any():
        raise ValueError()
    return (samples - baselines) / gains, rate, names


def analyze_raw(payload: bytes) -> dict:
    try:
        samples, rate, names = decode_pair(payload)
    except (ValueError, IndexError, OverflowError):
        raise HTTPException(422, "Bitte ein passendes PTB-XL-Dateipaar (.hea und .dat) auswählen.")

    assessment = {"status": "missing_lead"}
    for lead in ("II", "I", "V5", "V6"):
        signal = samples[:, names.index(lead)]
        measured = measure_strip(signal if rate == FS else resample_poly(signal, FS // rate, 1))
        if measured:
            assessment = {"status": "complete", "lead": lead, **measured}
            break

    figure = Figure(figsize=(12, 9), layout="constrained")
    time = np.arange(samples.shape[0]) / rate
    for axis, lead in zip(figure.subplots(6, 2, sharex=True, sharey=True).flat, LEADS):
        axis.plot(time, samples[:, names.index(lead)], linewidth=0.8, color="#126253")
        if assessment.get("lead") == lead:
            for peak in assessment["rPeaksMs"]:
                axis.axvline(peak / 1000, color="#a43a2c", alpha=0.55, linewidth=0.7)
        axis.set_ylabel(lead)
        axis.grid(alpha=0.25)
    figure.supxlabel("Zeit (s)")
    figure.supylabel("Amplitude (mV)")
    output = BytesIO()
    figure.savefig(output, format="png", dpi=130)
    return {"plot": b64encode(output.getvalue()).decode("ascii"), "assessment": assessment}
