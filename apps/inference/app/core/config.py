from dataclasses import dataclass
from os import getenv


@dataclass(frozen=True)
class Settings:
    app_name: str = getenv("EKG_APP_NAME", "EKG Inference API")
    api_prefix: str = "/api/v1"
    device: str = getenv("EKG_DEVICE", "cpu")
    model_id: str = getenv("EKG_MODEL_ID", "not-configured")


settings = Settings()
