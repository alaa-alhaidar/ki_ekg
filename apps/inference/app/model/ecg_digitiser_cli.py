"""Run the upstream pipeline with a safe default for undetected rotation."""

from math import isfinite

from src.run import digitize


def main() -> None:
    estimate_angle = digitize.get_rotation_angle

    def angle_or_zero(image) -> float:
        angle = float(estimate_angle(image))
        return angle if isfinite(angle) else 0.0

    digitize.get_rotation_angle = angle_or_zero
    digitize.run(digitize.get_parser().parse_args())


if __name__ == "__main__":
    main()
