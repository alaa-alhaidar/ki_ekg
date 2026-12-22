"""Read supported WFDB uploads without following header file references."""

from base64 import b64encode
from io import BytesIO
import re

from fastapi import HTTPException
from matplotlib.figure import Figure
from matplotlib.ticker import MultipleLocator
import numpy as np
from app.services.digital_rhythm import BEAT_MARKERS
from app.services.mit_bih import UploadParts, annotation_report, decode_format_212, split_upload
from app.services.neurokit_ecg import measure_digital

RAW_ECG_TYPE = "application/octet-stream"
LEADS = ("I", "II", "III", "AVR", "AVL", "AVF", "V1", "V2", "V3", "V4", "V5", "V6")


def decode_pair(payload: bytes) -> tuple[np.ndarray, int, list[str], str]:
    parts = split_upload(payload)
    lines = parts.header.decode("ascii").splitlines()
    record, channels, rate, count, *_ = lines[0].split()
    if not re.fullmatch(r"[A-Za-z0-9._-]{1,128}", record):
        raise ValueError()
    rate, count = int(rate), int(count)
    if channels != "12" or rate not in {100, 500} or not rate * 2.5 <= count <= rate * 60:
        raise ValueError()
    raw = parts.samples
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
    scaled = (samples - baselines) / gains
    if not np.isfinite(scaled).all() or np.max(np.abs(scaled)) > 20:
        raise ValueError()
    return scaled, rate, names, record


def analyze_mit_bih(parts: UploadParts) -> dict:
    samples, rate, names, record = decode_format_212(parts)
    display = samples[:10 * rate]
    assessment = {"status": "missing_lead", "sourceFormat": "MIT-BIH", "record": record,
                  "recordDurationMs": round(len(samples) * 1000 / rate)}
    for lead in ("MLII", "II", "V5", names[0]):
        if lead not in names:
            continue
        measured = measure_digital(display[:, names.index(lead)], rate, display, names)
        if measured:
            assessment.update({"status": "complete", "lead": lead, **measured})
            break
    reference = annotation_report(parts.annotations, rate)
    assessment["mitBihReference"] = reference

    time = np.arange(len(display)) / rate
    mm_per_second, mm_per_mv = 25, 10
    figure = Figure(figsize=(10.5, 4.8))
    axes = figure.subplots(2, 1, sharex=True)
    visible_reference = reference.get("visibleBeats", [])
    for index, (axis, name) in enumerate(zip(axes, names)):
        signal = display[:, index] * mm_per_mv
        axis.plot(time * mm_per_second, signal, linewidth=0.8, color="#191919")
        axis.text(1, max(1, float(signal.max()) + 1), name, fontsize=9, weight="bold")
        if index == 0:
            for beat in visible_reference:
                seconds = beat["ms"] / 1000
                sample = min(len(signal) - 1, round(seconds * rate))
                axis.annotate(beat["label"], (seconds * mm_per_second, signal[sample]),
                              xytext=(0, 7), textcoords="offset points", ha="center",
                              fontsize=7, weight="bold", color="#174b82")
        axis.set_xlim(0, 10 * mm_per_second)
        axis.xaxis.set_major_locator(MultipleLocator(5))
        axis.xaxis.set_minor_locator(MultipleLocator(1))
        axis.yaxis.set_major_locator(MultipleLocator(5))
        axis.yaxis.set_minor_locator(MultipleLocator(1))
        axis.tick_params(which="both", bottom=False, left=False, labelbottom=False, labelleft=False)
        axis.set_axisbelow(True)
        axis.grid(which="minor", color="#efb4b8", linewidth=0.35)
        axis.grid(which="major", color="#c44c56", linewidth=0.65)
    axes[-1].set_xlabel("Erste 10 s · 25 mm/s · 10 mm/mV · blaue Zeichen = MIT-BIH-Referenz")
    figure.tight_layout()
    output = BytesIO()
    figure.savefig(output, format="png", dpi=175)
    return {"plot": b64encode(output.getvalue()).decode("ascii"), "assessment": assessment}


def analyze_raw(payload: bytes) -> dict:
    try:
        parts = split_upload(payload)
        first = parts.header.decode("ascii").splitlines()[0].split()
        if len(first) >= 3 and first[1] == "2" and int(float(first[2])) == 360:
            return analyze_mit_bih(parts)
        samples, rate, names, record = decode_pair(payload)
    except (ValueError, IndexError, OverflowError):
        raise HTTPException(422, "Bitte passende PTB-XL- oder MIT-BIH-WFDB-Dateien auswählen.")

    assessment = {"status": "missing_lead", "sourceFormat": "PTB-XL", "record": record}
    for lead in ("II", "I", "V5", "V6"):
        signal = samples[:, names.index(lead)]
        measured = measure_digital(signal, rate, samples, names)
        if measured:
            assessment = {"status": "complete", "sourceFormat": "PTB-XL", "record": record,
                          "lead": lead, **measured}
            break

    display = samples[:10 * rate]
    display_rate = min(rate, 250)
    display_step = max(1, rate // display_rate)
    lead_display = {
        "sampleRate": round(rate / display_step),
        "signals": {
            lead: np.round(display[::display_step, names.index(lead)], 4).tolist()
            for lead in LEADS
        },
    }
    time = np.arange(display.shape[0]) / rate
    columns = (("I", "II", "III"), ("AVR", "AVL", "AVF"), ("V1", "V2", "V3"), ("V4", "V5", "V6"))
    mm_per_second, mm_per_mv = 25, 10
    voltage_mm = display * mm_per_mv
    rows = list(zip(*columns))
    extents = []
    for row in rows:
        strips = [
            voltage_mm[i * rate * 5 // 2:(i + 1) * rate * 5 // 2, names.index(lead)]
            for i, lead in enumerate(row)
        ]
        visible = np.concatenate(strips)
        extents.append((min(0, float(visible.min())), max(0, float(visible.max()))))
    rhythm = voltage_mm[:, names.index("II")]
    marked_beats = [
        beat for beat in assessment.get("rhythmAnalysis", {}).get("beats", [])
        if beat["kind"] in BEAT_MARKERS and beat["rMs"] / 1000 <= time[-1]
    ]
    p_marks = [
        (beat[key] / 1000, label + ("?" if key == "onsetMs" and not beat["onsetValidated"] else ""), offset)
        for beat in assessment.get("pWaveAnalysis", {}).get("beats", [])
        for key, label, offset in (("onsetMs", "Pa", 5), ("peakMs", "P", 13), ("offsetMs", "Pe", 5))
        if beat[key] is not None and beat[key] / 1000 <= time[-1]
    ]
    baselines = [0.0]
    top_edge = max(13, float(rhythm.max()) + (8 if p_marks else 7 if marked_beats else 4))
    for low, high in reversed(extents):
        baseline = np.ceil(top_edge - low + 1)
        baselines.append(baseline)
        top_edge = baseline + high + 4
    x_min, x_max = -15, 10 * mm_per_second
    y_min, y_max = min(-2, np.floor(rhythm.min() - 1)), np.ceil(top_edge)
    # Size the canvas from the grid itself so equal aspect does not create side gutters.
    left = right = top = 2
    bottom = 7
    grid_width, grid_height = x_max - x_min, y_max - y_min
    canvas_width, canvas_height = grid_width + left + right, grid_height + top + bottom
    figure = Figure(figsize=(canvas_width / 25.4, canvas_height / 25.4))
    axis = figure.add_axes((left / canvas_width, bottom / canvas_height,
                           grid_width / canvas_width, grid_height / canvas_height))

    def draw_strip(lead: str, start: float, end: float, baseline: float) -> None:
        window = (time >= start) & (time < end)
        signal = voltage_mm[:, names.index(lead)]
        axis.plot(time[window] * mm_per_second, signal[window] + baseline,
                  linewidth=0.8, color="#191919")
        label_window = window & (time < start + 0.32)
        if label_window.any():
            label_y = baseline + max(0, float(signal[label_window].max())) + 2.5
            axis.text(start * mm_per_second + 1, label_y, lead, fontsize=8, weight="bold", va="center")
        if assessment.get("lead") == lead:
            for peak in assessment["rPeaksMs"]:
                seconds = peak / 1000
                if start <= seconds < end and seconds <= time[-1]:
                    axis.vlines(seconds * mm_per_second, baseline - 1.2, baseline + 1.2,
                                color="#982629", linewidth=1)

    for column, leads in enumerate(columns):
        for row, lead in enumerate(leads):
            baseline = baselines[3 - row]
            draw_strip(lead, column * 2.5, (column + 1) * 2.5, baseline)
    draw_strip("II", 0, 10, 0)
    for seconds, label, offset in p_marks:
        sample = min(len(rhythm) - 1, round(seconds * rate))
        axis.annotate(label, (seconds * mm_per_second, rhythm[sample]),
                      xytext=(0, offset), textcoords="offset points", ha="center",
                      va="bottom", fontsize=6, weight="bold", color="#174b82")
    for beat in marked_beats:
        seconds = beat["rMs"] / 1000
        sample = min(len(rhythm) - 1, round(seconds * rate))
        axis.annotate(
            "*", (seconds * mm_per_second, rhythm[sample]),
            xytext=(0, 5), textcoords="offset points", ha="center", va="bottom",
            fontsize=8, weight="bold", color="#982629",
        )
    axis.plot([-13, -10, -10, -5, -5, 0], [0, 0, 10, 10, 0, 0], color="#191919", linewidth=0.9)
    axis.text(-10, 12, "1 mV", fontsize=7)
    axis.text(-7.5, -3, "200 ms", fontsize=6, weight="bold", ha="center")
    axis.text(x_max - 2, y_min + 1.5,
              "25 mm/s  ·  10 mm/mV  ·  1 Kästchen = 40 ms × 0,1 mV",
              fontsize=7, weight="bold", ha="right", va="bottom")
    axis.set(xlim=(x_min, x_max), ylim=(y_min, y_max))
    axis.set_aspect("equal", adjustable="box")
    for scale_axis in (axis.xaxis, axis.yaxis):
        scale_axis.set_major_locator(MultipleLocator(5))
        scale_axis.set_minor_locator(MultipleLocator(1))
    axis.tick_params(which="both", bottom=False, left=False, labelbottom=False, labelleft=False)
    axis.set_axisbelow(True)
    axis.grid(which="minor", color="#efb4b8", linewidth=0.35)
    axis.grid(which="major", color="#c44c56", linewidth=0.65)
    output = BytesIO()
    figure.savefig(output, format="png", dpi=175)
    if "rhythmAnalysis" in assessment:
        rhythm_report = assessment["rhythmAnalysis"]
        assessment["rhythmAnalysis"] = {
            key: rhythm_report[key] for key in ("regularity", "pSupportedBeats", "pAssessableBeats")
        }
        assessment["rhythmAnalysis"]["beats"] = [
            {key: value for key, value in beat.items() if key != "kind"}
            for beat in rhythm_report["beats"]
        ]
    return {"plot": b64encode(output.getvalue()).decode("ascii"),
            "assessment": assessment, "leadDisplay": lead_display}
