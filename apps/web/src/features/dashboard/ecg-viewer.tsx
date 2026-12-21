"use client";

import { useRef, useState } from "react";

type EcgViewerProps = {
  src: string;
  alt: string;
};

const zoomSteps = [50, 75, 100, 125, 150, 200];

export function EcgViewer({ src, alt }: EcgViewerProps) {
  const [zoom, setZoom] = useState(100);
  const dialog = useRef<HTMLDialogElement>(null);

  function changeZoom(direction: -1 | 1) {
    const current = zoomSteps.indexOf(zoom);
    const next = Math.min(zoomSteps.length - 1, Math.max(0, current + direction));
    setZoom(zoomSteps[next]);
  }

  return (
    <div className="ecg-viewer">
      <div className="ecg-viewer-toolbar" aria-label="Darstellung des 12-Kanal-EKGs">
        <span><strong>25 mm/s</strong> · <strong>10 mm/mV</strong></span>
        <div className="ecg-zoom-controls">
          <button type="button" onClick={() => changeZoom(-1)} disabled={zoom === zoomSteps[0]}
            aria-label="EKG verkleinern">−</button>
          <output aria-live="polite">{zoom} %</output>
          <button type="button" onClick={() => changeZoom(1)} disabled={zoom === zoomSteps.at(-1)}
            aria-label="EKG vergrößern">+</button>
          <button type="button" onClick={() => setZoom(100)} disabled={zoom === 100}>Zurücksetzen</button>
          <button type="button" onClick={() => dialog.current?.showModal()}>Vollbild</button>
        </div>
      </div>
      <p className="ecg-lead-order">I · aVR · V1 · V4 / II · aVL · V2 · V5 / III · aVF · V3 · V6 · Rhythmus II</p>
      <div className="ecg-paper-scroll" tabIndex={0} aria-label="Scrollbare EKG-Ansicht">
        <img className="result-image" style={{ width: `${zoom}%`, maxWidth: "none" }} src={src} alt={alt} />
      </div>
      <dialog ref={dialog} className="ecg-fullscreen" onClick={(event) => {
        if (event.target === dialog.current) dialog.current?.close();
      }}>
        <div className="ecg-fullscreen-header">
          <strong>12-Kanal-EKG · 25 mm/s · 10 mm/mV</strong>
          <button type="button" onClick={() => dialog.current?.close()}>Schließen</button>
        </div>
        <img src={src} alt={alt} />
      </dialog>
    </div>
  );
}
