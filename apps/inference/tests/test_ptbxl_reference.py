from pathlib import Path

from app.services.ptbxl_reference import reference_for_pair


def test_reference_requires_both_original_files():
    fixture = Path(__file__).parent / "fixtures" / "00001_lr"
    header = fixture.with_suffix(".hea").read_bytes()
    data = fixture.with_suffix(".dat").read_bytes()
    prefix = len(header).to_bytes(4, "big")
    reference = reference_for_pair(prefix + header + data)
    assert reference["record"] == "00001_lr"
    assert reference["labels"]
    assert reference_for_pair(prefix + header + data[:-1] + bytes([data[-1] ^ 1])) is None
    modified_header = header.replace(b"00001_lr", b"10001_lr")
    assert modified_header != header
    assert reference_for_pair(prefix + modified_header + data) is None
