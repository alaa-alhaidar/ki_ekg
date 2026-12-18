import json

import pytest

from app.services import ecg_chat


def test_measurement_context_excludes_trace_and_caps_rr():
    context = ecg_chat.measurement_context({
        "status": "complete",
        "lead": "II",
        "heartRate": 72,
        "rrMs": list(range(150)),
        "trace": [0.1, 0.2],
        "plot": "secret",
    })

    assert context["lead"] == "II"
    assert len(context["rrMs"]) == 100
    assert "trace" not in context
    assert "plot" not in context


def test_ask_ecg_model_sends_only_measurements(monkeypatch):
    captured = {}

    class Response:
        def __enter__(self):
            return self

        def __exit__(self, *_):
            return None

        def read(self):
            return json.dumps({"message": {"content": "Regelmäßig, soweit messbar."}}).encode()

    def fake_open(request, timeout):
        captured["payload"] = json.loads(request.data)
        captured["timeout"] = timeout
        return Response()

    monkeypatch.setattr(ecg_chat, "urlopen", fake_open)
    answer = ecg_chat.ask_ecg_model(
        {"status": "complete", "heartRate": 72, "trace": [1, 2, 3]},
        "Ist der Rhythmus regelmäßig?",
    )

    assert answer == "Regelmäßig, soweit messbar."
    prompt = captured["payload"]["messages"][1]["content"]
    assert "heartRate" in prompt
    assert "trace" not in prompt
    assert captured["payload"]["think"] is False


@pytest.mark.parametrize("question", ["", "x" * 501])
def test_ask_ecg_model_rejects_invalid_question(question):
    with pytest.raises(ValueError):
        ecg_chat.ask_ecg_model({"status": "complete"}, question)
