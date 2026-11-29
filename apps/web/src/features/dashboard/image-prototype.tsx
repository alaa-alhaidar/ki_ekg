"use client";

import { useEffect, useState } from "react";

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
  const [result, setResult] = useState<Blob>();
  const [status, setStatus] = useState("Warte auf ein EKG-Bild.");
  const [busy, setBusy] = useState(false);
  const originalUrl = useImageUrl(file);
  const resultUrl = useImageUrl(result);

  async function digitize() {
    if (!file) return;
    setResult(undefined);
    setBusy(true);
    setStatus("ECG-Digitiser verarbeitet das Bild …");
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
      setResult(await response.blob());
      setStatus("Kurven rekonstruiert. Klassifikation steht noch aus.");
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
      <button type="button" onClick={digitize} disabled={!file || busy}>Digitalisieren</button>
      <p role="status">{status}</p>
      {originalUrl && <div><h2>Original</h2><img src={originalUrl} alt="Hochgeladenes EKG-Bild" /></div>}
      {resultUrl && <div><h2>Rekonstruktion</h2><img src={resultUrl} alt="Vom Modell rekonstruierte EKG-Kurven" /></div>}
    </div>
  );
}
