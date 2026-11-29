"""Benchmark the pretrained ECGFounder Lead-I classifier on a WFDB record."""

import argparse
from pathlib import Path
import resource
import sys
from time import perf_counter

import numpy as np
from scipy.signal import butter, filtfilt, iirnotch, medfilt
import torch
import wfdb


def reference_input(record: Path) -> torch.Tensor:
    signal, metadata = wfdb.rdsamp(str(record), channel_names=["I"], sampto=5000)
    if metadata["fs"] != 500 or signal.shape != (5000, 1) or not np.isfinite(signal).all():
        raise ValueError("Erwartet werden 10 vollständige Sekunden Ableitung I bei 500 Hz.")
    samples = signal[:, 0]
    b, a = iirnotch(50, 30, fs=500)
    samples = filtfilt(b, a, samples)
    b, a = butter(4, [0.67, 40], btype="bandpass", fs=500)
    samples = filtfilt(b, a, samples)
    samples -= medfilt(samples, kernel_size=201)
    deviation = samples.std()
    if deviation <= 1e-8:
        raise ValueError("Die Referenzableitung enthält kein auswertbares Signal.")
    samples = (samples - samples.mean()) / (deviation + 1e-8)
    return torch.from_numpy(samples.astype(np.float32)).reshape(1, 1, 5000)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("record", type=Path, help="WFDB-Aufzeichnung ohne Dateiendung")
    parser.add_argument("--repo", type=Path, default=Path("models/ECGFounder"))
    parser.add_argument("--threads", type=int, choices=range(1, 5), default=2)
    args = parser.parse_args()
    weight_path = args.repo / "1_lead_ECGFounder.pth"
    torch.set_num_threads(args.threads)
    sample = reference_input(args.record)

    sys.path.insert(0, str(args.repo.resolve()))
    from net1d import Net1D

    started = perf_counter()
    model = Net1D(
        in_channels=1, base_filters=64, ratio=1,
        filter_list=[64, 160, 160, 400, 400, 1024, 1024],
        m_blocks_list=[2, 2, 2, 3, 3, 4, 4],
        kernel_size=16, stride=2, groups_width=16,
        verbose=False, use_bn=False, use_do=False, n_classes=150,
    )
    # The official checkpoint contains NumPy scalar metadata in addition to tensors.
    scalar = np.core.multiarray.scalar
    if scalar.__module__ != "numpy.core.multiarray":
        scalar = (scalar, "numpy.core.multiarray.scalar")
    with torch.serialization.safe_globals(
        [scalar, np.dtype, type(np.dtype(np.float32)), type(np.dtype(np.float64)),
         type(np.dtype(np.int64))]
    ):
        checkpoint = torch.load(weight_path, map_location="cpu", weights_only=True, mmap=True)
    model.load_state_dict(checkpoint["state_dict"])
    del checkpoint
    model.eval()
    loaded = perf_counter()
    with torch.inference_mode():
        first = model(sample).sigmoid()
        warmed = perf_counter()
        second = model(sample).sigmoid()
        finished = perf_counter()
    if first.shape != (1, 150) or not torch.isfinite(second).all():
        raise RuntimeError("ECGFounder lieferte keine gültigen Klassifikationswerte.")

    rss = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss
    rss_mib = rss / (1024 ** 2 if sys.platform == "darwin" else 1024)
    print(f"Laden: {loaded - started:.2f} s")
    print(f"Erste Inferenz: {warmed - loaded:.2f} s")
    print(f"Zweite Inferenz: {finished - warmed:.2f} s")
    print(f"Maximaler RAM (RSS): {rss_mib:.0f} MiB")
    print("Ausgabe: 150 Klassifikationswerte")


if __name__ == "__main__":
    main()
