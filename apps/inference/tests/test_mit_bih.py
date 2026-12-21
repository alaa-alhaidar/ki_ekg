import numpy as np

from app.services.mit_bih import (
    UPLOAD_MAGIC,
    annotation_report,
    decode_format_212,
    read_annotations,
    split_upload,
)


def pack_212(values: np.ndarray) -> bytes:
    unsigned = values.astype(np.int16).copy()
    unsigned[unsigned < 0] += 4096
    output = np.empty((len(unsigned), 3), dtype=np.uint8)
    output[:, 0] = unsigned[:, 0] & 0xFF
    output[:, 1] = ((unsigned[:, 0] >> 8) & 0x0F) | ((unsigned[:, 1] >> 4) & 0xF0)
    output[:, 2] = unsigned[:, 1] & 0xFF
    return output.tobytes()


def test_decode_mit_bih_format_212():
    count = 3600
    digital = np.column_stack((
        1024 + np.arange(count) % 40,
        1024 - np.arange(count) % 30,
    )).astype(np.int16)
    header = (
        f"100 2 360 {count}\n"
        "100.dat 212 200 11 1024 995 0 0 MLII\n"
        "100.dat 212 200 11 1024 1011 0 0 V5\n"
    ).encode()
    prefix = len(header).to_bytes(4, "big")
    samples, rate, names, record = decode_format_212(split_upload(prefix + header + pack_212(digital)))

    assert rate == 360
    assert names == ["MLII", "V5"]
    assert record == "100"
    np.testing.assert_allclose(samples, (digital - 1024) / 200)


def test_annotation_reader_and_extended_upload():
    # N at sample 77, A 300 samples later, V another 500 samples later, EOF.
    annotations = bytes((77, 1 << 2, 300 & 0xFF, (8 << 2) | (300 >> 8),
                         500 & 0xFF, (5 << 2) | (500 >> 8), 0, 0))
    parsed = read_annotations(annotations, 360)
    assert [(item["sample"], item["label"]) for item in parsed] == [
        (77, "N"), (377, "A"), (877, "V"),
    ]
    report = annotation_report(annotations, 360)
    assert report["totalBeats"] == 3
    assert {item["label"]: item["count"] for item in report["beatCounts"]} == {
        "A": 1, "N": 1, "V": 1,
    }

    header, samples = b"header", b"samples"
    payload = (UPLOAD_MAGIC + len(header).to_bytes(4, "big")
               + len(annotations).to_bytes(4, "big") + header + annotations + samples)
    parts = split_upload(payload)
    assert parts.header == header
    assert parts.annotations == annotations
    assert parts.samples == samples
