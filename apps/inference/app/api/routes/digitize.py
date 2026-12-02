from base64 import b64encode
import io
import json
import os
from pathlib import Path
import signal
import subprocess
import sys
from tempfile import TemporaryDirectory
from threading import Lock

from fastapi import APIRouter, HTTPException, Request, Response
from PIL import Image, ImageOps, UnidentifiedImageError
from starlette.concurrency import run_in_threadpool

router = APIRouter()
model_lock = Lock()
max_bytes = 10 * 1024 * 1024
default_repository = Path(__file__).resolve().parents[5] / "models" / "ECG-Digitiser"
model_cli = Path(__file__).resolve().parents[2] / "model" / "ecg_digitiser_cli.py"
classifier_cli = model_cli.with_name("benchmark_ecgfounder.py")
founder_repository = default_repository.with_name("ECGFounder")


def evaluate_signal(samples: Path, image: Path) -> dict:
    result = evaluate_ecgfounder(samples)
    if result["status"] == "complete":
        return result
    directory = default_repository.with_name("PhysioNetImage")
    if not all((directory / name).is_file() for name in ("cnn.py", "model.pt")):
        return result
    return run_classifier([str(model_cli.with_name("physionet_image_cli.py")), str(image), str(directory)])


def evaluate_ecgfounder(samples: Path) -> dict:
    strips = samples.with_name("short_leads.npz")
    if not samples.is_file() and not strips.is_file():
        return {"status": "missing_lead", "scores": []}
    repository = Path(os.getenv("ECG_FOUNDER_DIR", str(founder_repository))).resolve()
    if not (repository / "1_lead_ECGFounder.pth").is_file():
        return {"status": "model_unavailable", "scores": []}
    checkpoint = os.getenv("ECG_FOUNDER_SHORT_CHECKPOINT")
    if strips.is_file() and checkpoint and Path(checkpoint).is_file():
        command = [
            str(model_cli.with_name("short_lead_ecgfounder.py")), str(strips),
            "--repo", str(repository), "--checkpoint", checkpoint,
        ]
    elif samples.is_file():
        command = [str(classifier_cli), str(samples), "--repo", str(repository), "--scores"]
    else:
        return {"status": "short_model_unavailable", "scores": []}
    return run_classifier(command)


def run_classifier(command: list[str]) -> dict:
    try:
        result = subprocess.run(
            [sys.executable, *command],
            check=True, capture_output=True, text=True, timeout=45,
            env={**os.environ, "MPLBACKEND": "Agg"},
        )
        output = json.loads(result.stdout)
        if isinstance(output, dict):
            return output
        return {"status": "complete", "scores": output}
    except (subprocess.SubprocessError, ValueError):
        return {"status": "failed", "scores": []}


def reconstruct(payload: bytes) -> dict:
    repository = Path(os.getenv("ECG_DIGITISER_DIR", str(default_repository))).resolve()
    weights = repository / "models" / "M3"
    checkpoints = list(weights.glob("nnUNet_results/**/checkpoint_final.pth"))
    runner = Path(sys.executable).parent / "nnUNetv2_predict"
    if not runner.is_file() or not checkpoints or any(p.stat().st_size < 1024 for p in checkpoints):
        raise HTTPException(503, "ECG-Digitiser oder Modellgewichte fehlen auf dem Server.")

    if not model_lock.acquire(blocking=False):
        raise HTTPException(429, "Das Modell verarbeitet bereits ein Bild.")
    try:
        with TemporaryDirectory(prefix="ekg-") as folder:
            work = Path(folder)
            (work / "input").mkdir()
            try:
                with Image.open(io.BytesIO(payload)) as image:
                    if image.format not in {"PNG", "JPEG"} or image.width * image.height > 25_000_000:
                        raise ValueError()
                    ImageOps.exif_transpose(image).convert("RGB").save(work / "input" / "ecg.png")
            except (OSError, ValueError, UnidentifiedImageError, Image.DecompressionBombError):
                raise HTTPException(422, "Bitte ein gültiges PNG oder JPEG mit höchstens 25 Megapixeln wählen.")

            env = dict(os.environ)
            env.update(
                PATH=f"{runner.parent}{os.pathsep}{env.get('PATH', '')}",
                PYTHONPATH=str(repository),
                MPLBACKEND="Agg",
                MPLCONFIGDIR=str(work / "matplotlib"),
            )
            with subprocess.Popen(
                [sys.executable, str(model_cli), "-d", "input",
                 "-m", str(weights), "-o", "output", "--show_image"],
                cwd=work, env=env, stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL, start_new_session=True,
            ) as process:
                try:
                    exit_code = process.wait(timeout=540)
                except subprocess.TimeoutExpired:
                    os.killpg(process.pid, signal.SIGKILL)
                    raise HTTPException(504, "Die Modellverarbeitung hat zu lange gedauert.")
            plot = work / "output" / "ecg.png"
            if exit_code or not plot.is_file():
                raise HTTPException(422, "ECG-Digitiser konnte aus diesem Bild keine Kurve rekonstruieren.")
            return {
                "plot": b64encode(plot.read_bytes()).decode("ascii"),
                "assessment": evaluate_signal(work / "output" / "lead_i.npy", work / "input" / "ecg.png"),
            }
    finally:
        model_lock.release()


@router.post("/digitize")
async def digitize(request: Request, response: Response) -> dict:
    if request.headers.get("content-type") not in {"image/png", "image/jpeg"}:
        raise HTTPException(415, "Bitte PNG oder JPEG wählen.")
    body = bytearray()
    async for chunk in request.stream():
        if len(body) + len(chunk) > max_bytes:
            raise HTTPException(413, "Das Bild darf höchstens 10 MB groß sein.")
        body.extend(chunk)
    response.headers["Cache-Control"] = "no-store"
    return await run_in_threadpool(reconstruct, bytes(body))
