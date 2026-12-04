"""Authenticated, short-request interface for the hosted frontend."""

import asyncio
from base64 import b64decode, b64encode
from hmac import compare_digest
from io import BytesIO
import os
from uuid import uuid4

from fastapi import FastAPI, HTTPException, Request
from PIL import Image
from starlette.concurrency import run_in_threadpool
from starlette.responses import JSONResponse

from app.api.routes.digitize import reconstruct
from app.services.raw_ecg import RAW_ECG_TYPE, analyze_raw

app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
jobs: dict[str, dict] = {}
workers: set[asyncio.Task] = set()
max_upload = 4_000_000
max_jobs = 5


def reserve_job_slot() -> None:
    if workers:
        raise HTTPException(429, "Der Pi verarbeitet bereits ein EKG. Bitte später erneut versuchen.")
    if len(jobs) < max_jobs:
        return
    for job_id, job in jobs.items():
        if job["state"] in {"complete", "failed"}:
            del jobs[job_id]
            return
    raise HTTPException(429, "Der Pi verarbeitet bereits ein EKG. Bitte später erneut versuchen.")


@app.middleware("http")
async def authenticate(request: Request, call_next):
    token = os.getenv("EKG_RELAY_TOKEN", "")
    received = request.headers.get("x-ekg-relay-token", "").encode()
    if not token or not compare_digest(received, token.encode()):
        return JSONResponse({"detail": "Zugriff verweigert."}, status_code=401,
                            headers={"Cache-Control": "no-store"})
    response = await call_next(request)
    response.headers["Cache-Control"] = "no-store"
    return response


def remote_result(payload: bytes, raw: bool) -> dict:
    result = analyze_raw(payload) if raw else reconstruct(payload)
    with Image.open(BytesIO(b64decode(result["plot"]))) as image:
        image.thumbnail((1800, 3600))
        output = BytesIO()
        image.convert("RGB").save(output, format="JPEG", quality=82)
    result["plot"] = b64encode(output.getvalue()).decode("ascii")
    result["plotType"] = "image/jpeg"
    return result


async def process(job_id: str, payload: bytes, raw: bool) -> None:
    try:
        result = await run_in_threadpool(remote_result, payload, raw)
        jobs[job_id] = {"state": "complete", "result": result}
    except HTTPException as exc:
        jobs[job_id] = {"state": "failed", "detail": exc.detail}
    except Exception:
        jobs[job_id] = {"state": "failed", "detail": "Verarbeitung auf dem Pi fehlgeschlagen."}
    asyncio.get_running_loop().call_later(900, jobs.pop, job_id, None)


@app.post("/jobs", status_code=202)
async def submit(request: Request) -> dict:
    content_type = request.headers.get("content-type")
    if content_type not in {"image/png", "image/jpeg", RAW_ECG_TYPE}:
        raise HTTPException(415, "Bitte ein Bild oder ein WFDB-Dateipaar wählen.")
    if workers:
        raise HTTPException(429, "Der Pi verarbeitet bereits ein EKG. Bitte später erneut versuchen.")
    body = bytearray()
    async for chunk in request.stream():
        if len(body) + len(chunk) > max_upload:
            raise HTTPException(413, "Das Bild darf höchstens 4 MB groß sein.")
        body.extend(chunk)
    reserve_job_slot()
    job_id = uuid4().hex
    jobs[job_id] = {"state": "processing"}
    task = asyncio.create_task(process(job_id, bytes(body), content_type == RAW_ECG_TYPE))
    workers.add(task)
    task.add_done_callback(workers.discard)
    return {"id": job_id}


@app.get("/jobs/{job_id}")
async def status(job_id: str) -> dict:
    if job_id not in jobs:
        raise HTTPException(404, "Der Auftrag ist abgelaufen oder unbekannt.")
    return jobs[job_id]
