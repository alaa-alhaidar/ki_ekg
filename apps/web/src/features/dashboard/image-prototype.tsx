"use client";

import { useEffect, useRef, useState } from "react";
import { EcgChat } from "./ecg-chat";
import { EcgViewer, type LeadDisplay } from "./ecg-viewer";
import { MeasuredBeat, type MeasuredBeatData } from "./measured-beat";
import { MedianBeat, type MedianBeatData } from "./median-beat";
import type { DelineationBeat } from "./delineation-comparison";
import { intervalLabels, type IntervalValues } from "./interval-spans";

type DigitizationResult = {
  plot: string;
  plotType?: "image/jpeg";
  leadDisplay?: LeadDisplay;
  assessment: IntervalValues & {
    status: "complete" | "missing_lead" | "model_unavailable" | "short_model_unavailable" | "failed";
    lead?: string;
    heartRate?: number;
    rrMs?: number[];
    rPeaksMs?: number[];
    durationMs?: number;
    trace?: number[];
    intervalEstimateCounts?: IntervalValues;
    measuredBeat?: MeasuredBeatData;
    medianBeat?: MedianBeatData;
    delineationComparison?: DelineationBeat[];
    sourceFormat?: "PTB-XL" | "MIT-BIH";
    record?: string;
    recordDurationMs?: number;
    mitBihReference?: {
      available: boolean;
      totalBeats?: number;
      beatCounts?: { label: string; description: string; count: number }[];
      visibleBeats?: { ms: number; label: string; description: string }[];
    };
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
  const [pair, setPair] = useState<{ header: File; samples: File; annotations?: File }>();
  const [result, setResult] = useState<DigitizationResult>();
  const [resultJobId, setResultJobId] = useState<string>();
  const [demoCase, setDemoCase] = useState<1 | 2>();
  const [status, setStatus] = useState("Warte auf ein EKG-Bild.");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const originalUrl = useImageUrl(file);
  const hasInput = Boolean(file || pair || demoCase);
  const isTwelveLead = Boolean(pair || demoCase);
  const measurement = result?.assessment;
  const rrSorted = [...(measurement?.rrMs ?? [])].sort((a, b) => a - b);
  const rrMiddle = Math.floor(rrSorted.length / 2);
  const rrMedian = rrSorted.length % 2
    ? rrSorted[rrMiddle]
    : (rrSorted[rrMiddle - 1] + rrSorted[rrMiddle]) / 2;
  const measuredBeat = measurement?.measuredBeat;
  const hasResult = measurement?.status === "complete" && measurement.heartRate !== undefined;
  const trace = measurement?.trace ?? [];
  const amplitude = Math.max(0.00001, ...trace.map(Math.abs));
  const activeStep = hasResult ? 2 : busy || (failed && hasInput) || result ? 1 : 0;
  const stepFailed = failed || (result !== undefined && !hasResult);
  const isMitBih = measurement?.sourceFormat === "MIT-BIH";
  const chatMeasurement: Record<string, unknown> | undefined = measurement ? {
    status: measurement.status,
    lead: measurement.lead,
    heartRate: measurement.heartRate,
    rrMs: measurement.rrMs,
    p_duration_ms: measurement.p_duration_ms,
    pq_ms: measurement.pq_ms,
    qrs_ms: measurement.qrs_ms,
    t_duration_ms: measurement.t_duration_ms,
    qt_ms: measurement.qt_ms,
    intervalEstimateCounts: measurement.intervalEstimateCounts,
  } : undefined;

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
    const annotations = selected.find((item) => item.name.toLowerCase().endsWith(".atr"));
    const raw = (selected.length === 2 || selected.length === 3) && header && samples
      && header.name.slice(0, -4) === samples.name.slice(0, -4)
      && (!annotations || annotations.name.slice(0, -4) === header.name.slice(0, -4))
      && header.size <= 8192 && header.size + samples.size + (annotations?.size ?? 0) + 12 <= fileLimit
      ? { header, samples, annotations } : undefined;
    const valid = Boolean(image || raw);
    setFile(image);
    setPair(raw);
    setDemoCase(undefined);
    setResult(undefined);
    setResultJobId(undefined);
    setFailed(!valid);
    setStatus(valid ? "Bereit zur Digitalisierung."
      : `Bitte gleichnamige .hea/.dat-Dateien, optional mit .atr, oder ein JPG/PNG bis ${remote ? 4 : 10} MB auswählen.`);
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
        if (pair.annotations) {
          const prefix = new ArrayBuffer(12);
          const view = new DataView(prefix);
          new Uint8Array(prefix).set(new TextEncoder().encode("EKG2"));
          view.setUint32(4, pair.header.size);
          view.setUint32(8, pair.annotations.size);
          body = new Blob([prefix, pair.header, pair.annotations, pair.samples], { type: "application/octet-stream" });
        } else {
          const prefix = new ArrayBuffer(4);
          new DataView(prefix).setUint32(0, pair.header.size);
          body = new Blob([prefix, pair.header, pair.samples], { type: "application/octet-stream" });
        }
      }
      const response = await fetch(remote ? "/api/ekg" : "/api/digitize", {
        method: "POST",
        headers: { "Content-Type": body?.type ?? "" },
        body,
      });
      const submitted = await readResponse(response);
      const data: DigitizationResult = remote ? await pollJob(submitted.id) : submitted;
      setResult(data);
      setResultJobId(remote ? submitted.id : undefined);
      setStatus(assessmentStatus[data.assessment.status]);
    } catch (error) {
      setFailed(true);
      setStatus(error instanceof Error ? error.message : "Die Modell-API ist nicht erreichbar.");
    } finally {
      setBusy(false);
    }
  }

  async function runDemo(caseNumber: 1 | 2) {
    if (busy) return;
    setFile(undefined);
    setPair(undefined);
    setDemoCase(caseNumber);
    setResult(undefined);
    setResultJobId(undefined);
    setFailed(false);
    setBusy(true);
    setStatus(`Demo Fall ${caseNumber} wird vom Pi geladen …`);
    try {
      const response = await fetch(remote ? `/api/ekg/demo/${caseNumber}` : `/api/digitize/demo/${caseNumber}`, {
        method: "POST",
      });
      const submitted = await readResponse(response);
      const data: DigitizationResult = remote ? await pollJob(submitted.id) : submitted;
      setResult(data);
      setResultJobId(remote ? submitted.id : undefined);
      setStatus(assessmentStatus[data.assessment.status]);
    } catch (error) {
      setFailed(true);
      setStatus(error instanceof Error ? error.message : "Der Demofall konnte nicht geladen werden.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={isTwelveLead && result && !isMitBih ? "workspace fit-ecg-result" : "workspace"}>
      {measurement?.sourceFormat && (
        <p className="record-identity record-identity-top">
          <span><strong>Datensatz:</strong> {measurement.sourceFormat}</span>
          {measurement.record && <span><strong>Aufnahme:</strong> <code>{measurement.record}</code></span>}
        </p>
      )}
      {hasResult && measurement && (
        <header className="panel assessment-header" aria-labelledby="scores-heading">
          <div className="measurement-summary">
          <h2 id="scores-heading">Messwerte</h2>
          <p className="muted">Aus diesen Messwerten allein lässt sich kein sicherer medizinischer Befund ableiten. Die Beurteilung erfolgt ärztlich.</p>
          <p><strong>{measurement.heartRate?.toLocaleString("de-DE")} /min</strong> · Ableitung {measurement.lead}</p>
          {rrSorted.length > 0 && (
            <dl className="model-classes" aria-label="Rhythmusstatistik">
              <div><dt>Erkannte Schläge</dt><dd>{measurement.rPeaksMs?.length ?? rrSorted.length + 1}</dd></div>
              <div><dt>RR-Median</dt><dd>{rrMedian.toLocaleString("de-DE")} ms</dd></div>
              <div><dt>RR-Spanne</dt><dd>{rrSorted[0]}–{rrSorted[rrSorted.length - 1]} ms</dd></div>
            </dl>
          )}
          <p>RR-Abstände: {measurement.rrMs?.join(", ")} ms</p>
          {isTwelveLead && !isMitBih && (
            <dl className="model-classes" aria-label="Algorithmische Intervallschätzungen aus Einzelschlägen">
              {intervalLabels.map(([label, key]) => {
                const ms = measurement[key];
                const beats = measurement.intervalEstimateCounts?.[key];
                const estimated = typeof ms === "number" && Number.isFinite(ms);
                return <div key={label}><dt>{label}</dt><dd>
                  {estimated ? `${ms.toLocaleString("de-DE")} ms (geschätzt${beats ? `, ${beats} Schläge` : ""})` : "Nicht bestimmbar"}
                </dd></div>;
              })}
            </dl>
          )}
          {!measuredBeat && measurement.durationMs && trace.length > 0 && (
            <svg className="result-image" width="640" viewBox="0 0 640 100" role="img" aria-label="Gefilterte Kurve mit markierten Schlagpositionen">
              <polyline fill="none" stroke="currentColor" points={trace.map((sample, index) =>
                `${index * 640 / trace.length},${50 - sample / amplitude * 45}`).join(" ")} />
              {measurement.rPeaksMs?.map((ms) => {
                const x = ms * 640 / measurement.durationMs!;
                return <line key={ms} x1={x} x2={x} y1="0" y2="100" stroke="#a43a2c" strokeDasharray="4 3" />;
              })}
            </svg>
          )}
          <p className="muted">{isTwelveLead
            ? isMitBih
              ? `MIT-BIH-Aufnahme ${measurement.record} · ausgewertet werden die ersten 10 Sekunden`
              : measurement.delineationComparison
              ? "Mit NeuroKit2 und lokaler Flankenprüfung geschätzt · QT ohne Frequenzkorrektur"
              : "Mit NeuroKit2 geschätzt · QT ohne Frequenzkorrektur · Forschungsprototyp"
            : "Automatisch geschätzte Werte · Forschungsprototyp"}</p>
          </div>
          {measuredBeat && (
            <MeasuredBeat beat={measuredBeat} lead={measurement.lead} />
          )}
          {measurement.medianBeat && (
            <MedianBeat beat={measurement.medianBeat} originalLead={measurement.lead} single={measurement} />
          )}
          {isMitBih && measurement.mitBihReference && (
            <section className="mit-bih-reference" aria-labelledby="mit-bih-reference-heading">
              <h3 id="mit-bih-reference-heading">MIT-BIH-Referenzannotation</h3>
              {measurement.mitBihReference.available ? <>
                <p>{measurement.mitBihReference.totalBeats?.toLocaleString("de-DE")} gelabelte Schläge in der vollständigen Aufnahme.</p>
                <dl className="model-classes">
                  {measurement.mitBihReference.beatCounts?.map((item) => (
                    <div key={item.label}><dt>{item.label}</dt><dd>{item.count.toLocaleString("de-DE")} · {item.description}</dd></div>
                  ))}
                </dl>
                <p className="muted">Blaue Zeichen in der Kurve stammen aus der .atr-Datei und sind keine automatische Vorhersage.</p>
              </> : <p className="muted">Keine .atr-Datei hochgeladen. Die Signalanalyse funktioniert ohne Referenzlabels.</p>}
            </section>
          )}
        </header>
      )}
      <div id="scan-view">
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
          <p className="muted">Für PTB‑XL .hea und .dat auswählen; bei MIT‑BIH optional zusätzlich die gleichnamige .atr-Datei.</p>
          <label className="dropzone" aria-disabled={busy}
            onDragOver={(event) => { event.preventDefault(); event.dataTransfer.dropEffect = busy ? "none" : "copy"; }}
            onDrop={(event) => { event.preventDefault(); selectFiles(event.dataTransfer.files); }}>
            <input ref={fileInput} className="file-input" type="file" accept="image/png,image/jpeg,.hea,.dat,.atr" multiple disabled={busy}
              onChange={(event) => {
                selectFiles(event.target.files);
                event.target.value = "";
              }} />
            <span className="upload-symbol" aria-hidden="true">↑</span>
            <span className="file-action">{hasInput ? "Andere Dateien auswählen" : "Dateien auswählen"}</span>
            <span className="muted">oder hierher ziehen · PTB‑XL, MIT‑BIH, JPG oder PNG · bis {remote ? 4 : 10} MB</span>
          </label>
          {file && <p className="filename" title={file.name}>{file.name}</p>}
          {pair && <p className="filename">{pair.header.name} + {pair.samples.name}{pair.annotations ? ` + ${pair.annotations.name}` : ""}</p>}
          <button className="primary-action" type="button" onClick={digitize} disabled={busy}>
            {busy && (
              <svg className="processing-ecg" viewBox="0 0 64 24" aria-hidden="true">
                <path pathLength="1" d="M1 14h10l4-4 4 4h6l6-11 5 18 5-7h9l5-4 4 4h4" />
              </svg>
            )}
            {busy ? "Verarbeitung läuft" : pair ? "Kurven zeichnen und messen" : "Digitalisieren und messen"}
          </button>
          <div className="demo-actions" aria-label="Beispieldaten vom Raspberry Pi">
            <span>Ohne Upload testen:</span>
            <button type="button" onClick={() => runDemo(1)} disabled={busy}>Demo Fall 1</button>
            <button type="button" onClick={() => runDemo(2)} disabled={busy}>Demo Fall 2</button>
          </div>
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
          <h2 id="result-heading">{isMitBih ? "MIT-BIH-Rhythmusstreifen" : isTwelveLead ? `${demoCase ? `Demo Fall ${demoCase} · ` : ""}12-Kanal-EKG aus Rohdaten` : "Rekonstruierte Kurven"}</h2>
          {!hasResult && <p className="notice" role="status">{status}</p>}
          {isTwelveLead && !isMitBih ? (
            <EcgViewer src={`data:${result.plotType ?? "image/png"};base64,${result.plot}`}
              alt="12-Kanal-EKG in klinischer Anordnung auf rotem Millimeterraster"
              leadDisplay={result.leadDisplay} record={measurement?.record} />
          ) : (
            <img className="result-image" src={`data:${result.plotType ?? "image/png"};base64,${result.plot}`}
              alt={isMitBih ? "Zwei MIT-BIH-Ableitungen mit Referenzmarkierungen" : "Rekonstruierte EKG-Kurven"} />
          )}
        </section>
      )}
      </div>
      {hasResult && chatMeasurement && (
        <EcgChat assessment={chatMeasurement} jobId={resultJobId} remote={remote} />
      )}
    </div>
  );
}
