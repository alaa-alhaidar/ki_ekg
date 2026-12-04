"""Compare both ECG methods with lead-II annotations in a local LUDB directory."""

import argparse
import json
from pathlib import Path
from statistics import median

from app.services.interval_estimates import INTERVALS
from app.services.median_ecg import BOUNDARIES
from app.services.neurokit_ecg import measure_digital


def reference_beats(annotation) -> list[dict]:
    samples, symbols = annotation.sample, annotation.symbol
    waves = [
        (symbols[i], int(samples[i - 1]), int(samples[i]), int(samples[i + 1]))
        for i in range(1, len(samples) - 1)
        if symbols[i - 1] == "(" and symbols[i + 1] == ")"
    ]
    return [
        {
            "peak": peak,
            "qrs_onset": onset,
            "qrs_offset": offset,
            "p_onset": waves[i - 1][1] if i and waves[i - 1][0] == "p" else None,
            "p_offset": waves[i - 1][3] if i and waves[i - 1][0] == "p" else None,
            "t_onset": waves[i + 1][1] if i + 1 < len(waves) and waves[i + 1][0] == "t" else None,
            "t_offset": waves[i + 1][3] if i + 1 < len(waves) and waves[i + 1][0] == "t" else None,
        }
        for i, (kind, onset, peak, offset) in enumerate(waves)
        if kind == "N"
    ]


def compare_record(record, annotation) -> dict:
    rate = int(record.fs)
    names = [name.upper() for name in record.sig_name]
    signals = record.p_signal
    result = measure_digital(signals[:, names.index("II")], rate, signals, names)
    if result is None:
        return {"status": "insufficient_rhythm_peaks"}

    template = result["medianBeat"]
    peaks = template["selectedRPeaksMs"] or result["rPeaksMs"]
    reference = reference_beats(annotation)
    matches = [
        (peak_ms, beat)
        for peak_ms in peaks
        if (beat := next((
            beat for beat in reference
            if beat["qrs_onset"] <= round(peak_ms * rate / 1000) <= beat["qrs_offset"]
        ), None)) is not None
    ]
    # Use the same annotated beats as reference for both methods.
    expected = {}
    for key, (start, end) in INTERVALS.items():
        durations = [
            (beat[end] - beat[start]) * 1000 / rate for _, beat in matches
            if beat[start] is not None and beat[end] is not None
        ]
        expected[key] = median(durations) if durations else None
    boundary_errors = {}
    for name in BOUNDARIES:
        offsets = [
            beat[name] * 1000 / rate - peak_ms for peak_ms, beat in matches
            if beat[name] is not None
        ]
        point = template.get("boundaries", {}).get(name, {}).get("positionMs")
        boundary_errors[name] = round(point - median(offsets), 2) if point is not None and offsets else None
    return {
        "annotated_matches": len(matches),
        "selected_beats": len(template["selectedRPeaksMs"]),
        "compared_beats": len(peaks),
        "reference_ms": expected,
        "single_ms": {key: result[key] for key in INTERVALS},
        "median_ms": template["intervals"],
        "median_boundary_error_ms": boundary_errors,
    }


def main() -> None:
    import wfdb

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("data", type=Path, help="LUDB data directory containing .hea, .dat and .ii files")
    parser.add_argument("records", nargs="+", help="LUDB record IDs")
    args = parser.parse_args()
    for name in args.records:
        path = str(args.data / name)
        comparison = compare_record(wfdb.rdrecord(path), wfdb.rdann(path, "ii"))
        print(json.dumps({"record": name, **comparison}, allow_nan=False))


if __name__ == "__main__":
    main()
