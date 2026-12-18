"""Local language-model explanations for structured ECG measurements."""

import json
import os
from typing import Any, Mapping
from urllib.request import Request, urlopen


MODEL = os.getenv("EKG_CHAT_MODEL", "qwen3.5:4b")
OLLAMA_URL = os.getenv("OLLAMA_URL", "http://127.0.0.1:11434").rstrip("/")
MEASUREMENT_FIELDS = (
    "status", "lead", "heartRate", "rrMs", "p_duration_ms", "pq_ms",
    "qrs_ms", "t_duration_ms", "qt_ms", "intervalEstimateCounts",
)


def measurement_context(assessment: Mapping[str, Any]) -> dict[str, Any]:
    """Keep only bounded, JSON-safe measurements; never send plots or traces."""
    context: dict[str, Any] = {}
    for field in MEASUREMENT_FIELDS:
        value = assessment.get(field)
        if isinstance(value, (str, int, float)) or value is None:
            context[field] = value
        elif field == "rrMs" and isinstance(value, list):
            context[field] = [item for item in value[:100] if isinstance(item, (int, float))]
        elif field == "intervalEstimateCounts" and isinstance(value, dict):
            context[field] = {
                str(key): item for key, item in list(value.items())[:10]
                if isinstance(item, (int, float))
            }
    return context


def ask_ecg_model(assessment: Mapping[str, Any], question: str) -> str:
    question = question.strip()
    if not question or len(question) > 500:
        raise ValueError("Die Frage muss zwischen 1 und 500 Zeichen lang sein.")
    context = measurement_context(assessment)
    if context.get("status") != "complete":
        raise ValueError("Für diese Frage liegt keine vollständige Messung vor.")
    payload = {
        "model": MODEL,
        "stream": False,
        "think": False,
        "messages": [
            {
                "role": "system",
                "content": (
                    "Du erklärst die strukturierten Messwerte eines EKG-Forschungsprototyps auf Deutsch. "
                    "Nutze ausschließlich die bereitgestellten Daten. Erfinde keine Messwerte oder Diagnose. "
                    "Trenne Beobachtung und mögliche Bedeutung, nenne fehlende Informationen und antworte "
                    "in höchstens fünf kurzen Sätzen. Das Ergebnis ist keine medizinische Diagnose."
                ),
            },
            {
                "role": "user",
                "content": f"Messdaten: {json.dumps(context, ensure_ascii=False)}\nFrage: {question}",
            },
        ],
        "options": {"temperature": 0.1, "num_predict": 180},
    }
    request = Request(
        f"{OLLAMA_URL}/api/chat",
        data=json.dumps(payload).encode(),
        headers={"Content-Type": "application/json"},
    )
    with urlopen(request, timeout=240) as response:
        result = json.load(response)
    answer = str((result.get("message") or {}).get("content") or "").strip()
    if not answer:
        raise RuntimeError("Das Sprachmodell hat keine Antwort geliefert.")
    return answer
