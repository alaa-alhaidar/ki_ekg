from typing import Any

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from starlette.concurrency import run_in_threadpool

from app.services.ecg_chat import MODEL, ask_ecg_model

router = APIRouter()


class ChatRequest(BaseModel):
    question: str = Field(min_length=1, max_length=500)
    assessment: dict[str, Any]


@router.post("/chat")
async def chat(request: ChatRequest) -> dict[str, str]:
    try:
        answer = await run_in_threadpool(ask_ecg_model, request.assessment, request.question)
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    except Exception as exc:
        raise HTTPException(503, "Das lokale Sprachmodell ist gerade nicht verfügbar.") from exc
    return {"answer": answer, "model": MODEL}
