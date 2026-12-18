from fastapi import APIRouter

from app.api.routes import chat, digitize, inference, system

api_router = APIRouter()
api_router.include_router(system.router, tags=["system"])
api_router.include_router(inference.router, prefix="/inference", tags=["inference"])
api_router.include_router(digitize.router, tags=["digitization"])
api_router.include_router(chat.router, tags=["chat"])
