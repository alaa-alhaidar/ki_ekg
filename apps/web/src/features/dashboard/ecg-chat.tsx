"use client";

import { FormEvent, useState } from "react";

async function readJson(response: Response) {
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) throw new Error(data?.detail ?? "Das Sprachmodell ist nicht erreichbar.");
  return data;
}

async function pollAnswer(jobId: string, questionId: string) {
  const deadline = Date.now() + 5 * 60_000;
  while (Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 3000));
    const response = await fetch(`/api/ekg/${jobId}/questions/${questionId}`, { cache: "no-store" });
    const data = await readJson(response);
    if (data.state === "complete") return data.answer as string;
    if (data.state === "failed") throw new Error(data.detail);
  }
  throw new Error("Das Sprachmodell hat nicht rechtzeitig geantwortet.");
}

export function EcgChat({ assessment, jobId, remote }: {
  assessment: Record<string, unknown>;
  jobId?: string;
  remote: boolean;
}) {
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState<string>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const text = question.trim();
    if (!text || busy) return;
    setBusy(true);
    setAnswer(undefined);
    setError(undefined);
    try {
      if (remote) {
        if (!jobId) throw new Error("Die Analyse-ID fehlt.");
        const submitted = await readJson(await fetch(`/api/ekg/${jobId}/questions`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ question: text }),
        }));
        setAnswer(await pollAnswer(jobId, submitted.id));
      } else {
        const data = await readJson(await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ question: text, assessment }),
        }));
        setAnswer(data.answer);
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Das Sprachmodell ist nicht erreichbar.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel ecg-chat" aria-labelledby="ecg-chat-heading">
      <h2 id="ecg-chat-heading">Fragen zu den Messwerten</h2>
      <p className="muted">Das lokale Sprachmodell erklärt ausschließlich die oben berechneten Daten. Es erstellt keine medizinische Diagnose.</p>
      <form onSubmit={submit}>
        <label htmlFor="ecg-question">Frage</label>
        <div className="ecg-chat-input">
          <input id="ecg-question" value={question} maxLength={500} disabled={busy}
            onChange={(event) => setQuestion(event.target.value)}
            placeholder="Zum Beispiel: Ist der Rhythmus regelmäßig?" />
          <button type="submit" disabled={busy || !question.trim()}>{busy ? "Analysiert …" : "Fragen"}</button>
        </div>
      </form>
      {answer && <div className="ecg-chat-answer" role="status"><strong>Antwort</strong><p>{answer}</p></div>}
      {error && <p className="notice notice-error" role="alert">{error}</p>}
    </section>
  );
}
