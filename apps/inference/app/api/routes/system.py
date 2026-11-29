from fastapi import APIRouter

from app.core.config import settings
from app.schemas.system import SystemStatus

router = APIRouter()


@router.get("/status", response_model=SystemStatus)
def status() -> SystemStatus:
    return SystemStatus(
        status="ready",
        device=settings.device,
        model_id=settings.model_id,
        model_loaded=False,
    )
