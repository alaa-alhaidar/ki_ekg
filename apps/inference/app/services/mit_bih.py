"""Decode MIT-BIH format 212 signals and optional WFDB annotations."""

from collections import Counter
from dataclasses import dataclass
import re

import numpy as np


UPLOAD_MAGIC = b"EKG2"
BEAT_LABELS = {
    1: ("N", "Normaler Schlag"),
    2: ("L", "Linksschenkelblock-Schlag"),
    3: ("R", "Rechtsschenkelblock-Schlag"),
    4: ("a", "Aberrierend geleiteter Vorhofschlag"),
    5: ("V", "Ventrikuläre Extrasystole"),
    6: ("F", "Fusion aus ventrikulärem und normalem Schlag"),
    7: ("J", "Nodaler Extraschlag"),
    8: ("A", "Vorhofextrasystole"),
    9: ("S", "Supraventrikuläre Extrasystole"),
    10: ("E", "Ventrikulärer Ersatzschlag"),
    11: ("j", "Nodaler Ersatzschlag"),
    12: ("/", "Stimuliert ausgelöster Schlag"),
    13: ("Q", "Nicht klassifizierbarer Schlag"),
}
CONTROL_CODES = {59, 60, 61, 62, 63}


@dataclass(frozen=True)
class UploadParts:
    header: bytes
    samples: bytes
    annotations: bytes | None = None


def split_upload(payload: bytes) -> UploadParts:
    if payload.startswith(UPLOAD_MAGIC):
        if len(payload) < 12:
            raise ValueError()
        header_size = int.from_bytes(payload[4:8], "big")
        annotation_size = int.from_bytes(payload[8:12], "big")
        start = 12
        end_header = start + header_size
        end_annotations = end_header + annotation_size
        if not 0 < header_size <= 8192 or end_annotations > len(payload):
            raise ValueError()
        annotations = payload[end_header:end_annotations] or None
        return UploadParts(payload[start:end_header], payload[end_annotations:], annotations)
    if len(payload) < 4:
        raise ValueError()
    header_size = int.from_bytes(payload[:4], "big")
    if not 0 < header_size <= 8192 or 4 + header_size > len(payload):
        raise ValueError()
    return UploadParts(payload[4:4 + header_size], payload[4 + header_size:])


def decode_format_212(parts: UploadParts) -> tuple[np.ndarray, int, list[str], str]:
    lines = parts.header.decode("ascii").splitlines()
    record, channels, rate_text, count_text, *_ = lines[0].split()
    channels, rate, count = int(channels), int(float(rate_text)), int(count_text)
    if channels != 2 or rate != 360 or count < rate * 10 or len(lines) < 3:
        raise ValueError()
    if len(parts.samples) != count * 3:
        raise ValueError()

    names, gains, baselines = [], [], []
    for line in lines[1:3]:
        fields = line.split()
        if len(fields) < 9 or fields[1] != "212":
            raise ValueError()
        gain = re.fullmatch(r"(\d+(?:\.\d+)?)(?:\((-?\d+)\))?(?:/mV)?", fields[2])
        if not gain or float(gain[1]) <= 0:
            raise ValueError()
        names.append(fields[8].upper())
        gains.append(float(gain[1]))
        baselines.append(int(gain[2] or fields[4]))

    packed = np.frombuffer(parts.samples, dtype=np.uint8).reshape(-1, 3)
    digital = np.empty((count, 2), dtype=np.int16)
    digital[:, 0] = packed[:, 0].astype(np.int16) | ((packed[:, 1] & 0x0F).astype(np.int16) << 8)
    digital[:, 1] = packed[:, 2].astype(np.int16) | ((packed[:, 1] & 0xF0).astype(np.int16) << 4)
    digital[digital >= 2048] -= 4096
    scaled = (digital.astype(float) - np.asarray(baselines)) / np.asarray(gains)
    if not np.isfinite(scaled).all() or np.max(np.abs(scaled)) > 20:
        raise ValueError()
    return scaled, rate, names, record


def read_annotations(data: bytes, rate: int) -> list[dict]:
    """Read standard two-byte WFDB annotations, including SKIP and AUX controls."""
    annotations: list[dict] = []
    sample = 0
    offset = 0
    while offset + 2 <= len(data):
        first, second = data[offset], data[offset + 1]
        offset += 2
        code = second >> 2
        interval = first | ((second & 0x03) << 8)
        if code == 0 and interval == 0:
            break
        if code == 59:  # SKIP: signed 32-bit sample interval follows.
            if offset + 4 > len(data):
                raise ValueError()
            interval = int.from_bytes(data[offset:offset + 4], "little", signed=True)
            offset += 4
            sample += interval
            continue
        if code == 63:  # AUX: length in interval, padded to an even byte count.
            offset += interval + interval % 2
            if offset > len(data):
                raise ValueError()
            continue
        if code in CONTROL_CODES:
            continue
        sample += interval
        if code in BEAT_LABELS:
            label, description = BEAT_LABELS[code]
            annotations.append({
                "sample": sample,
                "ms": round(sample * 1000 / rate),
                "label": label,
                "description": description,
            })
    return annotations


def annotation_report(data: bytes | None, rate: int, visible_ms: int = 10_000) -> dict:
    if not data:
        return {"available": False}
    annotations = read_annotations(data, rate)
    counts = Counter(item["label"] for item in annotations)
    descriptions = {label: description for label, description in BEAT_LABELS.values()}
    return {
        "available": True,
        "totalBeats": len(annotations),
        "beatCounts": [
            {"label": label, "description": descriptions[label], "count": count}
            for label, count in sorted(counts.items())
        ],
        "visibleBeats": [
            {key: item[key] for key in ("ms", "label", "description")}
            for item in annotations if item["ms"] <= visible_ms
        ],
    }
