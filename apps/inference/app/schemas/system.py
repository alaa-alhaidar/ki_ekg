from typing import Literal

from pydantic import BaseModel


class SystemStatus(BaseModel):
    status: Literal["ready", "degraded"]
    device: str
    model_id: str
    model_loaded: bool
