"""Measure beat timing directly from digital ECG samples."""

import argparse
import csv
import json
from pathlib import Path

import numpy as np
from scipy.signal import resample_poly
from fractions import Fraction

from app.services.rhythm import FS, measure_strip


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("record", type=Path, help="WFDB-Header (.hea) oder CSV mit Spaltenüberschrift")
    parser.add_argument("--lead", default="II", help="Ableitung bzw. CSV-Spalte (Standard: II)")
    parser.add_argument("--fs", type=float, help="Abtastrate in Hz für CSV")
    args = parser.parse_args()

    try:
        if args.record.suffix.lower() == ".csv":
            if args.fs is None:
                parser.error("Für CSV ist --fs erforderlich.")
            with args.record.open(encoding="utf-8-sig", newline="") as stream:
                rows = csv.DictReader(stream)
                if args.lead not in (rows.fieldnames or []):
                    parser.error(f"CSV-Spalte {args.lead!r} fehlt.")
                samples = np.asarray([float(row[args.lead]) for row in rows])
            rate = args.fs
        else:
            import wfdb

            path = args.record.with_suffix("") if args.record.suffix == ".hea" else args.record
            signals, metadata = wfdb.rdsamp(str(path), channel_names=[args.lead])
            samples = signals[:, 0]
            rate = metadata["fs"]

        if not np.isfinite(rate) or rate <= 50:
            parser.error("Die Abtastrate muss über 50 Hz liegen.")
        if not np.isfinite(samples).all() or samples.size < rate * 2.5:
            parser.error("Mindestens 2,5 Sekunden endlicher Messwerte sind nötig.")
        if rate != FS:
            ratio = (Fraction(FS) / Fraction(str(rate))).limit_denominator(1000)
            samples = resample_poly(samples, ratio.numerator, ratio.denominator)
        result = measure_strip(samples)
        if result is None:
            parser.error("Zu wenige Schläge für eine RR-Messung erkannt.")
    except (OSError, ValueError, TypeError, IndexError, ImportError) as error:
        parser.error(str(error))

    result.pop("trace")
    print(json.dumps({"lead": args.lead, **result}, indent=2))


if __name__ == "__main__":
    main()
