"""Run the upstream pipeline with a safe default for undetected rotation."""

from math import isfinite
from pathlib import Path

import numpy as np

from src.run import digitize


def main() -> None:
    estimate_angle = digitize.get_rotation_angle
    vectorise = digitize.vectorise
    args = digitize.get_parser().parse_args()

    def angle_or_zero(image) -> float:
        angle = float(estimate_angle(image))
        return angle if isfinite(angle) else 0.0

    digitize.get_rotation_angle = angle_or_zero

    def capture_lead_i(image, mask, y, seconds_per_pixel, mv_per_pixel, scale, lead):
        samples = vectorise(image, mask, y, seconds_per_pixel, mv_per_pixel, scale, lead)
        duration = float(seconds_per_pixel) * mask.shape[2]
        if lead == "I" and 9 <= duration <= 11 and samples.shape == (5000,):
            values = samples.numpy()
            if np.isfinite(values).all():
                np.save(Path(args.output_folder) / "lead_i.npy", values, allow_pickle=False)
        return samples

    digitize.vectorise = capture_lead_i
    digitize.run(args)


if __name__ == "__main__":
    main()
