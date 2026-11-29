"use client";

import { useEffect, useState } from "react";

type DigitizationResult = {
  plot: string;
  assessment: {
    status: "complete" | "missing_lead" | "model_unavailable" | "failed";
    scores: { label: string; score: number }[];
  };
};

const assessmentStatus = {
  complete: "Kurven rekonstruiert und Modellbewertung abgeschlossen.",
  missing_lead: "Kurven rekonstruiert. Für die Bewertung fehlen zehn vollständige Sekunden Ableitung I.",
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
  const originalUrl = useImageUrl(file);

  if (process.env.NEXT_PUBLIC_EKG_UPLOAD_ENABLED === "false") {
    return <p role="status">Diese Webversion hat noch keine Verbindung zur Modell-API. Der EKG-Upload ist derzeit deaktiviert.</p>;
  }

  async function digitize() {
    if (!file) return;
    setResult(undefined);
    setBusy(true);
    setStatus("EKG-Bild wird digitalisiert und, wenn möglich, bewertet …");
    try {
      const response = await fetch("/api/digitize", {
        method: "POST",
        headers: { "Content-Type": file.type },
        body: file,
      });
      if (!response.ok) {
        const error = await response.json().catch(() => null);
        setStatus(error?.detail ?? "Die Modell-API ist nicht erreichbar.");
        return;
      }
      const data: DigitizationResult = await response.json();
      setResult(data);
      setStatus(assessmentStatus[data.assessment.status]);
    } catch {
      setStatus("Die Modell-API ist nicht erreichbar.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="prototype">
      <p>Für ECG-Digitiser eignet sich ein vollständiger, gerader Scan im 3×4-Layout mit Rhythmusstreifen.</p>
      <label>
        EKG-Bild (PNG oder JPEG)
        <input type="file" accept="image/png,image/jpeg" disabled={busy}
          onChange={(event) => {
            const selected = event.target.files?.[0];
            const valid = selected && ["image/png", "image/jpeg"].includes(selected.type)
              && selected.size <= 10 * 1024 * 1024;
            setFile(valid ? selected : undefined);
            setResult(undefined);
            setStatus(valid ? "Bild ausgewählt. Bereit zur Digitalisierung."
              : "Bitte eine PNG- oder JPEG-Datei bis 10 MB auswählen.");
          }}
        />
      </label>
      <button type="button" onClick={digitize} disabled={!file || busy}>Digitalisieren und bewerten</button>
      <p role="status">{status}</p>
      {originalUrl && <div><h2>Original</h2><img src={originalUrl} alt="Hochgeladenes EKG-Bild" /></div>}
      {result?.assessment.status === "complete" && (
        <div>
          <h2>ECGFounder · Ableitung I</h2>
          <p>Die fünf höchsten Modellwerte. Forschungsprototyp ohne diagnostische Schwellenwerte.</p>
          <ul>
            {result.assessment.scores.map(({ label, score }) => (
              <li key={label}>{label} · {score.toFixed(3)}</li>
            ))}
          </ul>
        </div>
      )}
      {result && <div><h2>Rekonstruktion</h2><img src={`data:image/png;base64,${result.plot}`} alt="Vom Modell rekonstruierte EKG-Kurven" /></div>}
    </div>
  );
}
