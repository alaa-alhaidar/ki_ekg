"""Compare digital rhythm flags with MIT-BIH annotations on sampled 30-s strips."""

import argparse
from collections import Counter
import json
from pathlib import Path

import neurokit2 as nk
import numpy as np

from app.services.digital_rhythm import analyze_digital_rhythm


BEAT_SYMBOLS = frozenset("NLRBAaJSVFr ejEn/fQ?".replace(" ", ""))
REFERENCE_FLAGS = {"V": "possible_pvc", "A": "possible_pac", "a": "possible_pac", "S": "possible_pac"}
DEFAULT_RECORDS = ("100", "106", "119", "200", "201", "202", "209", "221", "223", "232")


def _update_beat_counts(counts, predicted, reference, tolerance) -> None:
    pairs = sorted(
        (abs(beat["rMs"] - timestamp), i, j)
        for i, beat in enumerate(predicted)
        for j, (timestamp, _) in enumerate(reference)
        if abs(beat["rMs"] - timestamp) <= tolerance
    )
    used_predicted, used_reference = set(), set()
    for _, i, j in pairs:
        if i not in used_predicted and j not in used_reference:
            used_predicted.add(i)
            used_reference.add(j)
            counts[(reference[j][1], predicted[i]["kind"])] += 1
    for j, (_, expected) in enumerate(reference):
        if j not in used_reference:
            counts[(expected, "missed_r_peak")] += 1
    for i, beat in enumerate(predicted):
        if i not in used_predicted:
            counts[("unmatched_r_peak", beat["kind"])] += 1


def evaluate_record(record, annotation) -> tuple[Counter, Counter, Counter, int]:
    fs = int(record.fs)
    window, stride = 30 * fs, 120 * fs
    beat_counts: Counter = Counter()
    rhythm_counts: Counter = Counter()
    pattern_counts: Counter = Counter()
    reference_beats = [
        (int(sample), REFERENCE_FLAGS.get(symbol, "other"))
        for sample, symbol in zip(annotation.sample, annotation.symbol)
        if symbol in BEAT_SYMBOLS
    ]
    rhythms = [
        (int(sample), label.lstrip("("))
        for sample, symbol, note in zip(annotation.sample, annotation.symbol, annotation.aux_note)
        if symbol == "+" and (label := note.strip(" \t\r\n\x00"))
    ]
    strips = 0
    for left in range(0, len(record.p_signal) - window + 1, stride):
        right = left + window
        samples = record.p_signal[left:right]
        clean = nk.ecg_clean(samples[:, 0], sampling_rate=fs)
        _, info = nk.ecg_peaks(clean, sampling_rate=fs)
        peaks = np.asarray(info["ECG_R_Peaks"])
        report = None
        if len(peaks) >= 3:
            heart_rate = round(60 * fs / float(np.median(np.diff(peaks))), 1)
            report = analyze_digital_rhythm(samples, fs, peaks, record.sig_name, heart_rate)
        reference = [
            ((at - left) * 1000 / fs, kind)
            for at, kind in reference_beats if left <= at < right
        ]
        _update_beat_counts(beat_counts, report["beats"] if report else [], reference, 100)
        strips += 1
        previous = next((name for at, name in reversed(rhythms) if at <= left), None)
        states = {previous, *(name for at, name in rhythms if left < at < right)}
        if None not in states and len(states) == 1:
            flag = "possible_af" if report and report["atrialPattern"] == "possible_af" else "no_af_flag"
            rhythm_counts[("af_reference" if previous == "AFIB" else "other_reference", flag)] += 1
        if None not in states:
            for pattern, symbols in (("bigeminy", {"B", "AB"}), ("trigeminy", {"T"})):
                expected = bool(states & symbols)
                detected = bool(report and any(p["kind"] == pattern for p in report["patterns"]))
                pattern_counts[(pattern, expected, detected)] += 1
    return beat_counts, rhythm_counts, pattern_counts, strips


def main() -> None:
    import wfdb

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("data", type=Path, help="Local MIT-BIH directory (.hea, .dat and .atr)")
    parser.add_argument("records", nargs="*", default=DEFAULT_RECORDS)
    args = parser.parse_args()
    totals: Counter = Counter()
    rhythms: Counter = Counter()
    patterns: Counter = Counter()
    strips = 0
    for name in args.records:
        path = str(args.data / name)
        beat_counts, rhythm_counts, pattern_counts, n = evaluate_record(
            wfdb.rdrecord(path), wfdb.rdann(path, "atr"),
        )
        totals.update(beat_counts)
        rhythms.update(rhythm_counts)
        patterns.update(pattern_counts)
        strips += n
    print(json.dumps({
        "records": args.records, "strips": strips,
        "beats": [[*key, count] for key, count in sorted(totals.items())],
        "af": [[*key, count] for key, count in sorted(rhythms.items())],
        "patterns": [[*key, count] for key, count in sorted(patterns.items())],
    }))


if __name__ == "__main__":
    main()
