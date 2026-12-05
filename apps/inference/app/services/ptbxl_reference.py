"""Look up a PTB-XL label only for a byte-matching WFDB file pair."""

from functools import lru_cache
import gzip
from hashlib import sha256
import json
from pathlib import Path

INDEX = Path(__file__).with_name("ptbxl_reference.json.gz")


@lru_cache(maxsize=1)
def _index() -> dict:
    with gzip.open(INDEX, "rt", encoding="utf-8") as file:
        return json.load(file)


def reference_for_pair(payload: bytes) -> dict | None:
    size = int.from_bytes(payload[:4], "big")
    key = sha256(sha256(payload[4:4 + size]).digest() + sha256(payload[4 + size:]).digest()).hexdigest()
    try:
        index = _index()
    except FileNotFoundError:
        return None
    entry = index["records"].get(key)
    if entry is None:
        return None
    record, codes = entry
    return {
        "dataset": "PTB-XL", "version": "1.0.3", "record": record,
        "labels": [{"code": code, "label": index["labels"].get(code, code)} for code in codes],
    }
