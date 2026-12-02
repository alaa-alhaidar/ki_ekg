"""Benchmark the pretrained ECGFounder Lead-I classifier on a WFDB record."""

import argparse
import json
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
    return prepare_input(signal[:, 0])


def prepare_input(samples: np.ndarray) -> torch.Tensor:
    if samples.shape != (5000,) or not np.isfinite(samples).all():
        raise ValueError("Erwartet werden 5000 gültige Messwerte.")
    return normalize_signal(samples).reshape(1, 1, 5000)


def normalize_signal(samples: np.ndarray) -> torch.Tensor:
    b, a = iirnotch(50, 30, fs=500)
    samples = filtfilt(b, a, samples)
    b, a = butter(4, [0.67, 40], btype="bandpass", fs=500)
    samples = filtfilt(b, a, samples)
    samples -= medfilt(samples, kernel_size=201)
    deviation = samples.std()
    if deviation <= 1e-8:
        raise ValueError("Die Referenzableitung enthält kein auswertbares Signal.")
    samples = (samples - samples.mean()) / (deviation + 1e-8)
    return torch.from_numpy(samples.astype(np.float32))


def load_model(repository: Path) -> torch.nn.Module:
    weight_path = repository / "1_lead_ECGFounder.pth"
    sys.path.insert(0, str(repository.resolve()))
    from net1d import Net1D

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
    return model.eval()


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("record", type=Path, help="WFDB-Record oder NPY mit Lead I")
    parser.add_argument("--repo", type=Path, default=Path("models/ECGFounder"))
    parser.add_argument("--threads", type=int, choices=range(1, 5), default=2)
    parser.add_argument("--scores", action="store_true")
    args = parser.parse_args()
    torch.set_num_threads(args.threads)
    sample = (prepare_input(np.load(args.record, allow_pickle=False))
              if args.record.suffix == ".npy" else reference_input(args.record))
    started = perf_counter()
    model = load_model(args.repo)
    loaded = perf_counter()
    with torch.inference_mode():
        first = model(sample).sigmoid()
        if first.shape != (1, 150) or not torch.isfinite(first).all():
            raise RuntimeError("ECGFounder lieferte keine gültigen Klassifikationswerte.")
        if args.scores:
            labels = (args.repo / "tasks.txt").read_text().splitlines()
            if len(labels) != 150:
                raise ValueError("Erwartet werden 150 ECGFounder-Klassen.")
            scores, indices = first[0].topk(5)
            print(json.dumps([
                {"label": labels[index], "score": score}
                for score, index in zip(scores.tolist(), indices.tolist())
            ]))
            return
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
