from pydantic import BaseModel, Field


class InferenceRequest(BaseModel):
    samples: list[float] = Field(min_length=1)
    sampling_rate_hz: int = Field(gt=0, le=10_000)
    lead: str = Field(default="I", min_length=1, max_length=16)


class Prediction(BaseModel):
    label: str
    probability: float = Field(ge=0, le=1)


class InferenceResponse(BaseModel):
    predictions: list[Prediction]
    model_id: str
