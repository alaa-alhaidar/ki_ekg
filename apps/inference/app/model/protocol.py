from typing import Protocol

from app.schemas.inference import Prediction


class ECGModel(Protocol):
    """Boundary for interchangeable open-source model implementations."""

    @property
    def model_id(self) -> str: ...

    def predict(self, samples: list[float], sampling_rate_hz: int) -> list[Prediction]: ...
