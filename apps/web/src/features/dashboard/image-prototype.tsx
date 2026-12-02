"use client";

import { useEffect, useRef, useState } from "react";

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
const modelClasses: Record<string, string> = {
  NORM: "Normales EKG",
  "Acute MI": "Akuter Herzinfarkt",
  "Old MI": "Früherer Herzinfarkt",
  STTC: "ST- oder T-Wellen-Veränderungen",
  CD: "Elektrische Leitungsstörungen",
  HYP: "Hypertrophie",
  PAC: "Vorzeitige Vorhofschläge",
  PVC: "Vorzeitige Kammerschläge",
  "AFIB/AFL": "Vorhofflimmern oder Vorhofflattern",
  TACHY: "Tachykardie",
  BRADY: "Bradykardie",
};
const classExplanations: Record<string, string> = {
  NORM: "Das Modell erkennt ein Muster, das zur Klasse „normales EKG“ passt. Ein solcher Score schließt Erkrankungen nicht aus.",
  "Acute MI": "Die Klasse steht für EKG-Muster, die bei einem akuten Herzinfarkt auftreten können. Der Score allein erlaubt keine klinische Beurteilung.",
  "Old MI": "Die Klasse steht für EKG-Muster, die zu einem früheren Herzinfarkt passen können. Der Zeitpunkt lässt sich aus dem Modellwert nicht ableiten.",
  STTC: "Das Modell markiert Veränderungen der ST-Strecke oder der T-Welle. Die Klasse umfasst verschiedene Ursachen.",
  CD: "Die Klasse fasst Auffälligkeiten der elektrischen Erregungsleitung zusammen. Der Score unterscheidet keine einzelnen Leitungsstörungen.",
  HYP: "Die Klasse steht für EKG-Muster, die auf eine Verdickung des Herzmuskels hinweisen können.",
  PAC: "Ein Extraschlag beginnt im Vorhof und tritt früher auf als der nächste erwartete Herzschlag.",
  PVC: "Ein Extraschlag beginnt in einer Herzkammer und tritt früher auf als der nächste erwartete Herzschlag.",
  "AFIB/AFL": "Die Klasse umfasst Vorhofflimmern und Vorhofflattern. Das Modell gibt für beide zusammen einen Score aus.",
  TACHY: "Die Klasse steht für einen schnellen Herzrhythmus. Der Score gibt keine Herzfrequenz in Schlägen pro Minute an.",
  BRADY: "Die Klasse steht für einen langsamen Herzrhythmus. Der Score gibt keine Herzfrequenz in Schlägen pro Minute an.",
};

function classId(label: string) {
  return `klasse-${label.toLowerCase().replace(/[^a-z]+/g, "-")}`;
}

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
  model_unavailable: "Kurven rekonstruiert. Das PhysioNet-Bildmodell ist auf dem Server nicht verfügbar.",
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
  const fileInput = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File>();
  const [result, setResult] = useState<DigitizationResult>();
  const [status, setStatus] = useState("Warte auf ein EKG-Bild.");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [showInfo, setShowInfo] = useState(false);
  const [classTarget, setClassTarget] = useState<string>();
  useEffect(() => {
    if (!showInfo || !classTarget) return;
    document.getElementById(classTarget)?.focus();
    setClassTarget(undefined);
  }, [showInfo, classTarget]);
  const originalUrl = useImageUrl(file);
  const hasResult = result?.assessment.status === "complete";
  const activeStep = hasResult ? 2 : busy || (failed && file) || result ? 1 : 0;
  const stepFailed = failed || (result !== undefined && !hasResult);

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
    if (busy) return;
    if (!file) {
      fileInput.current?.click();
      return;
    }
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
      {result?.assessment.status === "complete" && (
        <header className="panel assessment-header" aria-labelledby="scores-heading">
          <h2 id="scores-heading">Ergebnis</h2>
          <p className="muted">PhysioNet-Bildmodell · Ausgaben ab 0,5 · Für Forschungszwecke.</p>
          {result.assessment.scores.length === 0 && <p>Keine Modellklasse erreicht die Ausgabeschwelle.</p>}
          <ul className="scores">
            {result.assessment.scores.map(({ label, score }) => (
              <li key={label}>
                {modelClasses[label] ? (
                  <a href={`#${classId(label)}`} onClick={(event) => {
                    event.preventDefault();
                    setShowInfo(true);
                    setClassTarget(classId(label));
                  }}>{modelClasses[label]} ({label})</a>
                ) : <span>{label}</span>}
                <strong>{score.toLocaleString("de-DE", { minimumFractionDigits: 3, maximumFractionDigits: 3 })}</strong>
              </li>
            ))}
          </ul>
        </header>
      )}
      <nav className="view-tabs" aria-label="Ansicht">
        <button type="button" aria-pressed={!showInfo} aria-controls="scan-view" onClick={() => setShowInfo(false)}>EKG-Scan</button>
        <button type="button" aria-pressed={showInfo} aria-controls="model-info" onClick={() => setShowInfo(true)}>Modellinfo</button>
      </nav>
      <section id="model-info" className="panel model-info" hidden={!showInfo} aria-labelledby="info-heading">
        <h2 id="info-heading">PhysioNet-Bildmodell</h2>
        <p>Die App nutzt einen trainierten Beitrag zur PhysioNet Challenge 2024. Das Modell bewertet den EKG-Scan als Bild und gibt für jede der elf Klassen einen eigenen Score aus.</p>
        <p>Die App zeigt Klassen ab 0,5 an. Mehrere Klassen können gleichzeitig über der Schwelle liegen. Ein Score von 0,764 entspricht keiner nachgewiesenen individuellen Wahrscheinlichkeit von 76,4 %. Ergebnisse dienen Forschungszwecken und bestätigen oder widerlegen keine Diagnose.</p>
        <dl className="model-classes">
          {Object.entries(modelClasses).map(([label, meaning]) => (
            <div key={label} id={classId(label)} tabIndex={-1}>
              <dt>{label}</dt>
              <dd><strong>{meaning}</strong><p>{classExplanations[label]}</p></dd>
            </div>
          ))}
        </dl>
        <p><a href="https://moody-challenge.physionet.org/2024/#data-labels">Offizielle PhysioNet-Dokumentation zu den Klassen</a></p>
        <p><a href="https://github.com/TixXx1337/PhysioNet2024/blob/44d85cce7d991a67625e7cd3a9c786245b23c9b8/team_code.py">Quellcode des eingesetzten Modells und Ausgabeschwelle</a></p>
      </section>
      <div id="scan-view" hidden={showInfo}>
      <ol className="process-line" aria-label="Auswertungsfortschritt">
        {["Bild auswählen", "Verarbeitung", "Ergebnis"].map((label, index) => {
          const current = index === activeStep;
          const done = index < activeStep || (index === 0 && !!file) || (index === 2 && hasResult);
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
          <h2 id="upload-heading">EKG-Scan auswählen</h2>
          <p className="muted">Am besten ein gerader, vollständiger Scan im 3×4-Layout mit Rhythmusstreifen.</p>
          <label className="dropzone" aria-disabled={busy}
            onDragOver={(event) => { event.preventDefault(); event.dataTransfer.dropEffect = busy ? "none" : "copy"; }}
            onDrop={(event) => { event.preventDefault(); selectFile(event.dataTransfer.files[0]); }}>
            <input ref={fileInput} className="file-input" type="file" accept="image/png,image/jpeg" disabled={busy}
              onChange={(event) => {
                selectFile(event.target.files?.[0]);
                event.target.value = "";
              }} />
            <span className="upload-symbol" aria-hidden="true">↑</span>
            <span className="file-action">{file ? "Anderes Bild auswählen" : "Datei auswählen"}</span>
            <span className="muted">oder hierher ziehen · JPG oder PNG · bis {remote ? 4 : 10} MB</span>
          </label>
          {file && <p className="filename" title={file.name}>{file.name}</p>}
          <button className="primary-action" type="button" onClick={digitize} disabled={busy}>
            {busy && (
              <svg className="processing-ecg" viewBox="0 0 64 24" aria-hidden="true">
                <path pathLength="1" d="M1 14h10l4-4 4 4h6l6-11 5 18 5-7h9l5-4 4 4h4" />
              </svg>
            )}
            {busy ? "Verarbeitung läuft" : "Digitalisieren und bewerten"}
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
      {result && (
        <section className="panel result-panel" aria-labelledby="result-heading">
          <h2 id="result-heading">Rekonstruierte Kurven</h2>
          <img className="result-image" src={`data:${result.plotType ?? "image/png"};base64,${result.plot}`} alt="Vom Modell rekonstruierte EKG-Kurven" />
        </section>
      )}
      </div>
    </div>
  );
}
