"""Run the pinned PhysioNet 2024 image classifier on one scan."""

import argparse
import json
from pathlib import Path
import sys

import cv2
import torch

LABELS = ("NORM", "Old MI", "STTC", "CD", "HYP", "AFIB/AFL",
          "PVC", "TACHY", "BRADY", "PAC", "Acute MI")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("image", type=Path)
    parser.add_argument("repository", type=Path)
    args = parser.parse_args()
    sys.path.insert(0, str(args.repository))
    from cnn import Ecg12ImageNet

    torch.set_num_threads(2)
    model = Ecg12ImageNet(
        in_channels=3, hidden_channels=[3, 16, 32, 64], kernel_sizes=[3] * 4,
        in_h=512, in_w=512, fc_hidden_dims=[512], stride=2, dilation=1,
        batch_norm=True, num_of_classes=len(LABELS),
    )
    model.load_state_dict(torch.load(args.repository / "model.pt", map_location="cpu", weights_only=True))
    model.eval()
    image = cv2.imread(str(args.image))
    if image is None:
        raise ValueError("Bild konnte nicht geladen werden.")
    image = cv2.resize(cv2.GaussianBlur(image, (3, 3), 100), (512, 512))
    pixels = torch.tensor(image.transpose(2, 0, 1) / 255, dtype=torch.float32)
    with torch.inference_mode():
        scores = model(pixels.unsqueeze(0))[0]
    if scores.shape != (len(LABELS),) or not torch.isfinite(scores).all():
        raise ValueError("Ungültige Bildmodell-Ausgaben.")
    print(json.dumps({
        "status": "complete",
        "model": "physionet-image",
        "scores": [
            {"label": LABELS[index], "score": scores[index].item()}
            for index in scores.argsort(descending=True).tolist()
            if scores[index] >= 0.5
        ],
    }))


if __name__ == "__main__":
    main()
