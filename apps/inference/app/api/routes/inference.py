from fastapi import APIRouter, HTTPException, status

from app.schemas.inference import InferenceRequest, InferenceResponse

router = APIRouter()


@router.post("/predict", response_model=InferenceResponse)
def predict(_: InferenceRequest) -> InferenceResponse:
    raise HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail="No validated ECG model is configured yet.",
    )
