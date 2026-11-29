def validate_finite_samples(samples: list[float]) -> None:
    """Reject NaN and infinity before preprocessing or model inference."""
    if not all(sample == sample and abs(sample) != float("inf") for sample in samples):
        raise ValueError("ECG samples must be finite numbers")
