"use client";

import { useEffect, useState } from "react";

type DigitizationResult = {
  plot: string;
  plotType?: "image/jpeg";
  assessment: {
    model?: "physionet-image";
    status: "complete" | "missing_lead" | "model_unavailable" | "short_model_unavailable" | "failed";
    scores: { label: string; score: number }[];
  };
};

const remote = process.env.NEXT_PUBLIC_EKG_REMOTE === "true";
const fileLimit = remote ? 4_000_000 : 10 * 1024 * 1024;

async function readResponse(response: Response) {
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) {
    throw new Error(data?.detail ?? "Die Modell-API ist nicht erreichbar.");
  }
  return data;
}

async function pollJob(id: string): Promise<DigitizationResult> {
  const deadline = Date.now() + 11 * 60_000;
  while (Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 4000));
    const response = await fetch(`/api/ekg/${id}`, {
      cache: "no-store",
    }).catch(() => undefined);
    if (!response || response.status === 502 || response.status === 504) continue;
    const job = await readResponse(response);
    if (job.state === "complete") return job.result;
    if (job.state === "failed") throw new Error(job.detail);
  }
  throw new Error("Der Pi hat innerhalb des Zeitlimits kein Ergebnis geliefert.");
}

const assessmentStatus = {
  complete: "Kurven rekonstruiert und Modellbewertung abgeschlossen.",
  missing_lead: "Kurven rekonstruiert. Es wurden keine auswertbaren Ableitungsstreifen erkannt.",
  short_model_unavailable: "Kurze Ableitungen erkannt. Für die Bewertung fehlt ein trainiertes Kurzstreifenmodell.",
  model_unavailable: "Kurven rekonstruiert. ECGFounder ist auf dem Server nicht verfügbar.",
  failed: "Kurven rekonstruiert. Die Modellbewertung ist fehlgeschlagen.",
};

function useImageUrl(image?: Blob) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!image) {
      setUrl(undefined);
      return;
    }
    const objectUrl = URL.createObjectURL(image);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [image]);
  return url;
}

export function ImagePrototype() {
  const [file, setFile] = useState<File>();
  const [result, setResult] = useState<DigitizationResult>();
  const [status, setStatus] = useState("Warte auf ein EKG-Bild.");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const originalUrl = useImageUrl(file);

  if (process.env.NEXT_PUBLIC_EKG_UPLOAD_ENABLED === "false") {
    return <p className="notice" role="status">Die Modell-API ist für diese Webversion noch nicht eingerichtet.</p>;
  }

  function selectFile(selected?: File) {
    if (!selected || busy) return;
    const valid = ["image/png", "image/jpeg"].includes(selected.type) && selected.size <= fileLimit;
    setFile(valid ? selected : undefined);
    setResult(undefined);
    setFailed(!valid);
    setStatus(valid ? "Bereit zur Digitalisierung."
      : `Bitte eine PNG- oder JPEG-Datei bis ${remote ? 4 : 10} MB auswählen.`);
  }

  async function digitize() {
    if (!file) return;
    setResult(undefined);
    setFailed(false);
    setBusy(true);
    setStatus("EKG-Bild wird digitalisiert und, wenn möglich, bewertet …");
    try {
      const response = await fetch(remote ? "/api/ekg" : "/api/digitize", {
        method: "POST",
        headers: { "Content-Type": file.type },
        body: file,
      });
      const submitted = await readResponse(response);
      const data: DigitizationResult = remote ? await pollJob(submitted.id) : submitted;
      setResult(data);
      setStatus(assessmentStatus[data.assessment.status]);
    } catch (error) {
      setFailed(true);
      setStatus(error instanceof Error ? error.message : "Die Modell-API ist nicht erreichbar.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="workspace">
      <div className="input-grid">
        <section className="panel upload-panel" aria-labelledby="upload-heading">
          <h2 id="upload-heading">EKG-Scan auswählen</h2>
          <p className="muted">Am besten ein gerader, vollständiger Scan im 3×4-Layout mit Rhythmusstreifen.</p>
          <p className="muted"><strong>Für die Modellbewertung:</strong> Der lange Streifen muss mit „I“ beschriftet sein und 10 Sekunden zeigen. Ein Streifen mit „II“ lässt sich digitalisieren und anzeigen.</p>
          <label className="dropzone" aria-disabled={busy}
            onDragOver={(event) => { event.preventDefault(); event.dataTransfer.dropEffect = busy ? "none" : "copy"; }}
            onDrop={(event) => { event.preventDefault(); selectFile(event.dataTransfer.files[0]); }}>
            <input className="file-input" type="file" accept="image/png,image/jpeg" disabled={busy}
              onChange={(event) => {
                selectFile(event.target.files?.[0]);
                event.target.value = "";
              }} />
            <span className="upload-symbol" aria-hidden="true">↑</span>
            <span className="file-action">{file ? "Anderes Bild auswählen" : "Datei auswählen"}</span>
            <span className="muted">oder hierher ziehen · JPG oder PNG · bis {remote ? 4 : 10} MB</span>
          </label>
          {file && <p className="filename" title={file.name}>{file.name}</p>}
          <button className="primary-action" type="button" onClick={digitize} disabled={!file || busy}>
            {busy && <span className="spinner" aria-hidden="true" />}
            {busy ? "Verarbeitung läuft" : "Digitalisieren und bewerten"}
          </button>
          <p className={`notice ${failed ? "notice-error" : ""}`} role="status">
            {status}
            {busy && <span className="status-help">Das kann mehrere Minuten dauern.</span>}
          </p>
        </section>
        <section className="panel preview-panel" aria-labelledby="preview-heading">
          <h2 id="preview-heading">Bildvorschau</h2>
          <div className="preview-stage" data-empty={!originalUrl}>
            {originalUrl ? <img src={originalUrl} alt="Ausgewähltes EKG-Bild" />
              : <p>Hier erscheint dein ausgewähltes Bild.</p>}
          </div>
        </section>
      </div>
      {result && (
        <section className="panel result-panel" aria-labelledby="result-heading">
          <h2 id="result-heading">Rekonstruierte Kurven</h2>
          <img className="result-image" src={`data:${result.plotType ?? "image/png"};base64,${result.plot}`} alt="Vom Modell rekonstruierte EKG-Kurven" />
        </section>
      )}
      {result?.assessment.status === "complete" && (
        <section className="panel result-panel" aria-labelledby="scores-heading">
          <h2 id="scores-heading">EKG-Modellwerte</h2>
          <p className="muted">
            {result.assessment.model === "physionet-image"
              ? "PhysioNet-Bildmodell · Ausgaben ab 0,5 · Für Forschungszwecke."
              : "Die fünf höchsten Ausgaben von ECGFounder. Für Forschungszwecke."}
          </p>
          {result.assessment.scores.length === 0 && <p>Keine Modellklasse erreicht die Ausgabeschwelle.</p>}
          <ul className="scores">
            {result.assessment.scores.map(({ label, score }) => (
              <li key={label}><span>{label}</span><strong>{score.toFixed(3)}</strong></li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
