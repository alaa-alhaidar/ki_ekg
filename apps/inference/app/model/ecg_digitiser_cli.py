"""Run the upstream pipeline with a safe default for undetected rotation."""

from math import isfinite
import os
from pathlib import Path
import subprocess

import numpy as np

from src.run import digitize


def repair_short_strip(values: np.ndarray) -> np.ndarray | None:
    """Interpolate brief interior gaps left by empty segmentation columns."""
    valid = np.isfinite(values)
    if valid.all():
        return values
    missing = np.flatnonzero(~valid)
    # At 500 Hz allow at most 40 ms per gap and 5% missing overall.
    if not valid[0] or not valid[-1] or missing.size > values.size * 0.05:
        return None
    gaps = np.split(missing, np.flatnonzero(np.diff(missing) > 1) + 1)
    if max(map(len, gaps)) > 20:
        return None
    repaired = values.copy()
    repaired[missing] = np.interp(missing, np.flatnonzero(valid), values[valid])
    return repaired


def predict_mask_cpu(image, dataset_name, model_folder):
    source = Path("data/nnunet-input")
    output = Path("data/nnunet-output")
    source.mkdir(parents=True)
    digitize.write_png(image, str(source / "ecg_0000.png"))
    subprocess.run(
        ["nnUNetv2_predict", "-d", dataset_name, "-i", str(source),
         "-o", str(output), "-f", "all", "-tr", "nnUNetTrainer",
         "-c", "2d", "-p", "nnUNetPlans", "-device", "cpu",
         "--disable_tta", "-npp", "1", "-nps", "1"],
        env={**os.environ, "nnUNet_results": str(Path(model_folder) / "nnUNet_results")},
        check=True,
    )
    return digitize.read_image(str(output / "ecg.png"))


def main() -> None:
    estimate_angle = digitize.get_rotation_angle
    vectorise = digitize.vectorise
    args = digitize.get_parser().parse_args()
    if os.getenv("EKG_DIGITISER_FAST_CPU") == "1":
        digitize.predict_mask_nnunet = predict_mask_cpu

    def angle_or_zero(image) -> float:
        angle = float(estimate_angle(image))
        return angle if isfinite(angle) else 0.0

    digitize.get_rotation_angle = angle_or_zero

    short_leads = {}

    def capture_leads(image, mask, y, seconds_per_pixel, mv_per_pixel, scale, lead):
        samples = vectorise(image, mask, y, seconds_per_pixel, mv_per_pixel, scale, lead)
        duration = float(seconds_per_pixel) * mask.shape[2]
        if lead == "I" and 9 <= duration <= 11 and samples.shape == (5000,):
            values = samples.numpy()
            if np.isfinite(values).all():
                np.save(Path(args.output_folder) / "lead_i.npy", values, allow_pickle=False)
        if lead in digitize.LEAD_LABEL_MAPPING and 2 <= duration <= 3 and samples.shape == (1250,):
            values = repair_short_strip(samples.numpy())
            if values is not None:
                short_leads[lead] = values
        return samples

    digitize.vectorise = capture_leads
    digitize.run(args)
    if short_leads:
        np.savez(Path(args.output_folder) / "short_leads.npz", **short_leads)


if __name__ == "__main__":
    main()
