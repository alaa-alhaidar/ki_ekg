"use client";

import { useEffect, useRef, useState } from "react";
import { MeasuredBeat, type MeasuredBeatData } from "./measured-beat";

type DigitizationResult = {
  plot: string;
  plotType?: "image/jpeg";
  assessment: {
    status: "complete" | "missing_lead" | "model_unavailable" | "short_model_unavailable" | "failed";
    lead?: string;
    heartRate?: number;
    rrMs?: number[];
    rPeaksMs?: number[];
    durationMs?: number;
    trace?: number[];
    intervals?: Record<string, { ms: number; beats: number }>;
    measuredBeat?: MeasuredBeatData;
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
  complete: "Kurven rekonstruiert und Herzfrequenz gemessen.",
  missing_lead: "Für eine Messung wurden zu wenige erkennbare Schläge in einer Ableitung gefunden.",
  short_model_unavailable: "Kurze Ableitungen erkannt. Für die Bewertung fehlt ein trainiertes Kurzstreifenmodell.",
  model_unavailable: "Kurven rekonstruiert. Die Auswertung ist auf dem Server nicht verfügbar.",
  failed: "Kurven rekonstruiert. Die Auswertung ist fehlgeschlagen.",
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
  const fileInput = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File>();
  const [pair, setPair] = useState<{ header: File; samples: File }>();
  const [result, setResult] = useState<DigitizationResult>();
  const [status, setStatus] = useState("Warte auf ein EKG-Bild.");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [showInfo, setShowInfo] = useState(false);
  const originalUrl = useImageUrl(file);
  const hasInput = Boolean(file || pair);
  const measurement = result?.assessment;
  const hasResult = measurement?.status === "complete" && measurement.heartRate !== undefined;
  const trace = measurement?.trace ?? [];
  const amplitude = Math.max(0.00001, ...trace.map(Math.abs));
  const activeStep = hasResult ? 2 : busy || (failed && hasInput) || result ? 1 : 0;
  const stepFailed = failed || (result !== undefined && !hasResult);

  if (process.env.NEXT_PUBLIC_EKG_UPLOAD_ENABLED === "false") {
    return <p className="notice" role="status">Die Modell-API ist für diese Webversion noch nicht eingerichtet.</p>;
  }

  function selectFiles(files: FileList | null) {
    if (!files?.length || busy) return;
    const selected = Array.from(files);
    const image = selected.length === 1 && ["image/png", "image/jpeg"].includes(selected[0].type)
      && selected[0].size <= fileLimit ? selected[0] : undefined;
    const header = selected.find((item) => item.name.toLowerCase().endsWith(".hea"));
    const samples = selected.find((item) => item.name.toLowerCase().endsWith(".dat"));
    const raw = selected.length === 2 && header && samples
      && header.name.slice(0, -4) === samples.name.slice(0, -4)
      && header.size <= 8192 && header.size + samples.size + 4 <= fileLimit ? { header, samples } : undefined;
    const valid = Boolean(image || raw);
    setFile(image);
    setPair(raw);
    setResult(undefined);
    setFailed(!valid);
    setStatus(valid ? "Bereit zur Digitalisierung."
      : `Bitte ein gleichnamiges .hea/.dat-Paar oder ein JPG/PNG bis ${remote ? 4 : 10} MB auswählen.`);
  }

  async function digitize() {
    if (busy) return;
    if (!file && !pair) {
      fileInput.current?.click();
      return;
    }
    setResult(undefined);
    setFailed(false);
    setBusy(true);
    setStatus("EKG wird verarbeitet …");
    try {
      let body: Blob | undefined = file;
      if (pair) {
        const prefix = new ArrayBuffer(4);
        new DataView(prefix).setUint32(0, pair.header.size);
        body = new Blob([prefix, pair.header, pair.samples], { type: "application/octet-stream" });
      }
      const response = await fetch(remote ? "/api/ekg" : "/api/digitize", {
        method: "POST",
        headers: { "Content-Type": body?.type ?? "" },
        body,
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
    <div className={pair && result && !showInfo ? "workspace fit-ecg-result" : "workspace"}>
      {hasResult && measurement && (
        <header className="panel assessment-header" aria-labelledby="scores-heading">
          <div className="measurement-summary">
          <h2 id="scores-heading">Messwerte</h2>
          <p><strong>{measurement.heartRate?.toLocaleString("de-DE")} /min</strong> · Ableitung {measurement.lead}</p>
          <p>RR-Abstände: {measurement.rrMs?.join(", ")} ms</p>
          {measurement.intervals && (
            <dl className="model-classes">
              {["PQ", "QRS", "QT"].map((label) => {
                const interval = measurement.intervals?.[label];
                return <div key={label}><dt>{label}</dt><dd>{interval
                  ? `${interval.ms} ms (Median aus ${interval.beats} Schlägen)`
                  : "Nicht messbar"}</dd></div>;
              })}
            </dl>
          )}
          {!measurement.measuredBeat && measurement.durationMs && trace.length > 0 && (
            <svg className="result-image" width="640" viewBox="0 0 640 100" role="img" aria-label="Gefilterte Kurve mit markierten Schlagpositionen">
              <polyline fill="none" stroke="currentColor" points={trace.map((sample, index) =>
                `${index * 640 / trace.length},${50 - sample / amplitude * 45}`).join(" ")} />
              {measurement.rPeaksMs?.map((ms) => {
                const x = ms * 640 / measurement.durationMs!;
                return <line key={ms} x1={x} x2={x} y1="0" y2="100" stroke="#a43a2c" strokeDasharray="4 3" />;
              })}
            </svg>
          )}
          <p className="muted">{measurement.intervals
            ? "Mit NeuroKit2 geschätzt · QT ohne Frequenzkorrektur · Forschungsprototyp"
            : "Automatisch geschätzte Werte · Forschungsprototyp"}</p>
          </div>
          {measurement.measuredBeat && (
            <details className="beat-details">
              <summary>Einzelschlag und Messgrenzen</summary>
              <MeasuredBeat beat={measurement.measuredBeat} lead={measurement.lead} />
            </details>
          )}
        </header>
      )}
      <nav className="view-tabs" aria-label="Ansicht">
        <button type="button" aria-pressed={!showInfo} aria-controls="scan-view" onClick={() => setShowInfo(false)}>EKG-Scan</button>
        <button type="button" aria-pressed={showInfo} aria-controls="model-info" onClick={() => setShowInfo(true)}>Messmethode</button>
      </nav>
      <section id="model-info" className="panel model-info" hidden={!showInfo} aria-labelledby="info-heading">
        <h2 id="info-heading">Regelbasierte Messung</h2>
        <p>Bei digitalen Rohdaten markiert NeuroKit2 Wellenanfänge und -enden. PQ reicht vom P-Beginn bis zum QRS-Beginn, QRS vom QRS-Beginn bis zum QRS-Ende und QT vom QRS-Beginn bis zum T-Ende.</p>
        <p><a href="https://neuropsychology.github.io/NeuroKit/functions/ecg.html#ecg-delineate">NeuroKit2-Dokumentation zur Wellenerkennung</a></p>
        <p>Die App sucht in einer digitalisierten und gefilterten Ableitung nach markanten Ausschlägen als Kandidaten für R-Zacken. Die markierten Stellen lassen sich in der Kurve prüfen.</p>
        <p>RR-Abstände sind die Zeiten zwischen aufeinanderfolgenden erkannten Schlägen. Die Herzfrequenz ergibt sich aus dem mittleren Rangwert dieser Abstände (Median). Kurze oder fehlerhaft rekonstruierte Streifen können zu ungenauen Werten führen.</p>
      </section>
      <div id="scan-view" hidden={showInfo}>
      {!result && (
      <>
      <ol className="process-line" aria-label="Auswertungsfortschritt">
        {["Dateien auswählen", "Verarbeitung", "Ergebnis"].map((label, index) => {
          const current = index === activeStep;
          const done = index < activeStep || (index === 0 && hasInput) || (index === 2 && hasResult);
          return (
            <li key={label} aria-current={current ? "step" : undefined}
              data-state={current && stepFailed ? "error" : done ? "done" : current ? "active" : "pending"}>
              <span className="step-marker" aria-hidden="true">
                {current && stepFailed ? "!" : done ? "✓" : index + 1}
              </span>
              <span>{label}</span>
            </li>
          );
        })}
      </ol>
      <div className="input-grid">
        <section className="panel upload-panel" aria-labelledby="upload-heading">
          <h2 id="upload-heading">EKG auswählen</h2>
          <p className="muted">Für PTB‑XL die gleichnamigen .hea- und .dat-Dateien zusammen auswählen.</p>
          <label className="dropzone" aria-disabled={busy}
            onDragOver={(event) => { event.preventDefault(); event.dataTransfer.dropEffect = busy ? "none" : "copy"; }}
            onDrop={(event) => { event.preventDefault(); selectFiles(event.dataTransfer.files); }}>
            <input ref={fileInput} className="file-input" type="file" accept="image/png,image/jpeg,.hea,.dat" multiple disabled={busy}
              onChange={(event) => {
                selectFiles(event.target.files);
                event.target.value = "";
              }} />
            <span className="upload-symbol" aria-hidden="true">↑</span>
            <span className="file-action">{hasInput ? "Andere Dateien auswählen" : "Dateien auswählen"}</span>
            <span className="muted">oder hierher ziehen · WFDB, JPG oder PNG · bis {remote ? 4 : 10} MB</span>
          </label>
          {file && <p className="filename" title={file.name}>{file.name}</p>}
          {pair && <p className="filename">{pair.header.name} + {pair.samples.name}</p>}
          <button className="primary-action" type="button" onClick={digitize} disabled={busy}>
            {busy && (
              <svg className="processing-ecg" viewBox="0 0 64 24" aria-hidden="true">
                <path pathLength="1" d="M1 14h10l4-4 4 4h6l6-11 5 18 5-7h9l5-4 4 4h4" />
              </svg>
            )}
            {busy ? "Verarbeitung läuft" : pair ? "Kurven zeichnen und messen" : "Digitalisieren und messen"}
          </button>
          <p className={stepFailed ? "notice notice-error" : "visually-hidden"} role="status">{status}</p>
        </section>
        {originalUrl && (
          <div className="panel preview-panel" role="region" aria-labelledby="preview-heading">
            <h2 id="preview-heading">Geladenes EKG-Bild</h2>
            <div className="preview-stage">
              <img src={originalUrl} alt="Ausgewähltes EKG-Bild" />
            </div>
          </div>
        )}
      </div>
      </>
      )}
      {result && (
        <section className="panel result-panel" aria-labelledby="result-heading">
          <div className="result-toolbar">
            <h2 id="result-heading">{pair ? "12-Kanal-EKG aus Rohdaten" : "Rekonstruierte Kurven"}</h2>
            <button className="primary-action" type="button" onClick={() => {
              setFile(undefined);
              setPair(undefined);
              setResult(undefined);
              setFailed(false);
              setStatus("Warte auf eine EKG-Aufnahme.");
            }}>Neue Aufnahme</button>
          </div>
          {!hasResult && <p className="notice" role="status">{status}</p>}
          <div className={pair ? "ecg-paper-fit" : undefined}>
            <img className="result-image" src={`data:${result.plotType ?? "image/png"};base64,${result.plot}`}
              alt={pair ? "12-Kanal-EKG auf rotem Raster" : "Rekonstruierte EKG-Kurven"} />
          </div>
        </section>
      )}
      </div>
    </div>
  );
}
