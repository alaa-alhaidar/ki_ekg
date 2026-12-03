"""Read a PTB-XL-style WFDB pair without following header file references."""

from base64 import b64encode
from io import BytesIO
import re

from fastapi import HTTPException
from matplotlib.figure import Figure
import numpy as np
from app.services.neurokit_ecg import measure_digital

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
        measured = measure_digital(signal, rate)
        if measured:
            assessment = {"status": "complete", "lead": lead, **measured}
            break

    figure = Figure(figsize=(12, 5), layout="constrained")
    axis = figure.subplots()
    display = samples[:10 * rate]
    time = np.arange(display.shape[0]) / rate
    columns = (("I", "II", "III"), ("AVR", "AVL", "AVF"), ("V1", "V2", "V3"), ("V4", "V5", "V6"))
    row_height = max(2.0, float(np.max(np.ptp(display, axis=0))) + 0.6)

    def draw_strip(lead: str, start: float, end: float, baseline: float) -> None:
        window = (time >= start) & (time < end)
        axis.plot(time[window], display[window, names.index(lead)] + baseline, linewidth=0.8, color="#142420")
        axis.text(start + 0.04, baseline + row_height * 0.36, lead, fontsize=9, weight="bold")
        if assessment.get("lead") == lead:
            for peak in assessment["rPeaksMs"]:
                seconds = peak / 1000
                if start <= seconds < end and seconds <= time[-1]:
                    axis.vlines(seconds, baseline - 0.12, baseline + 0.12, color="#a43a2c", linewidth=1)

    for column, leads in enumerate(columns):
        for row, lead in enumerate(leads):
            draw_strip(lead, column * 2.5, (column + 1) * 2.5, (3 - row) * row_height)
    draw_strip("II", 0, 10, 0)
    axis.set(xlim=(0, 10), ylim=(-row_height / 2, 3.6 * row_height), xlabel="Zeit (s)")
    axis.set_xticks(np.arange(0, 10.1, 0.2), minor=True)
    axis.set_yticks(np.arange(-row_height / 2, 3.6 * row_height, 0.5), minor=True)
    axis.tick_params(axis="y", which="both", left=False, labelleft=False)
    axis.set_axisbelow(True)
    axis.grid(which="both", color="#efd6d6", linewidth=0.45)
    output = BytesIO()
    figure.savefig(output, format="png", dpi=130)
    return {"plot": b64encode(output.getvalue()).decode("ascii"), "assessment": assessment}
