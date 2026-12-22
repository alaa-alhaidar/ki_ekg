"""Load fixed PTB-XL demonstration records from the Pi without accepting paths."""

import os
from pathlib import Path

from fastapi import HTTPException


DEMO_RECORDS = {1: "00001_hr", 2: "00002_hr"}
DEFAULT_DEMO_DIR = Path(__file__).resolve().parents[4] / "data" / "demo"


def demo_payload(case: int) -> bytes:
    record = DEMO_RECORDS.get(case)
    if not record:
        raise HTTPException(404, "Dieser Demofall ist nicht vorhanden.")
    directory = Path(os.getenv("EKG_DEMO_DIR", str(DEFAULT_DEMO_DIR))).resolve()
    header_path = directory / f"{record}.hea"
    samples_path = directory / f"{record}.dat"
    try:
        header = header_path.read_bytes()
        samples = samples_path.read_bytes()
    except OSError as exc:
        raise HTTPException(503, "Die Demodaten sind auf dem Pi nicht verfügbar.") from exc
    if not header or not samples or len(header) > 8192:
        raise HTTPException(503, "Die Demodaten auf dem Pi sind unvollständig.")
    return len(header).to_bytes(4, "big") + header + samples
