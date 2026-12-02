"""ECGFounder feature fusion for the twelve short strips of a printout."""

import argparse
import json
from pathlib import Path

import numpy as np
import torch
from torch import nn

from benchmark_ecgfounder import load_model, normalize_signal

LEADS = ("I", "II", "III", "aVR", "aVL", "aVF", "V1", "V2", "V3", "V4", "V5", "V6")


class ShortLeadECGFounder(nn.Module):
    """Encode available strips and fuse features in lead-specific slots."""

    def __init__(self, repository: Path):
        super().__init__()
        self.encoder = load_model(repository).requires_grad_(False)
        self.encoder.return_features = True
        self.fusion = nn.Sequential(
            nn.Linear(len(LEADS) * (self.encoder.dense.in_features + 1), 256),
            nn.ReLU(),
            nn.Linear(256, self.encoder.dense.out_features),
        )

    def forward(self, signals: torch.Tensor, present: torch.Tensor) -> torch.Tensor:
        # signals: [batch, lead, sample], present: [batch, lead].
        features = signals.new_zeros((*present.shape, self.encoder.dense.in_features))
        with torch.no_grad():
            _, encoded = self.encoder(signals[present].unsqueeze(1))
            features[present] = encoded
        return self.fusion(torch.cat((features, present.unsqueeze(-1)), dim=-1).flatten(1))


def read_strips(path: Path) -> tuple[torch.Tensor, torch.Tensor]:
    signals = torch.zeros(1, len(LEADS), 1250)
    present = torch.zeros(1, len(LEADS), dtype=torch.bool)
    with np.load(path, allow_pickle=False) as strips:
        for index, lead in enumerate(LEADS):
            if lead not in strips:
                continue
            samples = strips[lead]
            if samples.shape != (1250,) or not np.isfinite(samples).all():
                continue
            try:
                signals[0, index] = normalize_signal(samples)
            except ValueError:
                continue
            present[0, index] = True
    return signals, present


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("strips", type=Path)
    parser.add_argument("--repo", type=Path, required=True)
    parser.add_argument("--checkpoint", type=Path, required=True)
    args = parser.parse_args()
    torch.set_num_threads(2)
    signals, present = read_strips(args.strips)
    if not present.any():
        print(json.dumps({"status": "missing_lead", "scores": []}))
        return
    model = ShortLeadECGFounder(args.repo).eval()
    model.fusion.load_state_dict(torch.load(args.checkpoint, map_location="cpu", weights_only=True))
    labels = (args.repo / "tasks.txt").read_text().splitlines()
    with torch.inference_mode():
        output = model(signals, present).sigmoid()[0]
    if len(labels) != output.numel() or not torch.isfinite(output).all():
        raise ValueError("Ungültige Ausgaben des Kurzstreifenmodells.")
    scores, indices = output.topk(5)
    print(json.dumps({"status": "complete", "scores": [
        {"label": labels[index], "score": score}
        for index, score in zip(indices.tolist(), scores.tolist())
    ]}))


if __name__ == "__main__":
    main()
