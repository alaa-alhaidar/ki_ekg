"""Build a label-only lookup from the PTB-XL 1.0.3 manifest and CSV files."""

import argparse
import ast
import csv
import gzip
from hashlib import sha256
import json
from pathlib import Path

from app.services.ptbxl_reference import INDEX


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("dataset", type=Path)
    args = parser.parse_args()
    folder = args.dataset
    manifest = {}
    with (folder / "SHA256SUMS.txt").open() as file:
        for line in file:
            digest, name = line.split(maxsplit=1)
            manifest[name.strip()] = digest
    with (folder / "scp_statements.csv").open(newline="") as file:
        labels = {row[""]: row["description"] for row in csv.DictReader(file)}
    labels.update(NORM="Normales EKG", SR="Sinusrhythmus")
    records = {}
    with (folder / "ptbxl_database.csv").open(newline="") as file:
        for row in csv.DictReader(file):
            codes = sorted(ast.literal_eval(row["scp_codes"]))
            for column in ("filename_hr", "filename_lr"):
                name = row[column]
                header, data = (manifest[name + ext] for ext in (".hea", ".dat"))
                key = sha256(bytes.fromhex(header) + bytes.fromhex(data)).hexdigest()
                records[key] = [Path(name).name, codes]
    packed = json.dumps({"labels": labels, "records": records}, separators=(",", ":"), ensure_ascii=False)
    INDEX.write_bytes(gzip.compress(packed.encode("utf-8"), mtime=0))
    print(f"{len(records)} verified file pairs")


if __name__ == "__main__":
    main()
