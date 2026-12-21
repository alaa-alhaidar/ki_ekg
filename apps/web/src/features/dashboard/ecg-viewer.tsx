"use client";

import { useRef } from "react";

type EcgViewerProps = {
  src: string;
  alt: string;
};

export function EcgViewer({ src, alt }: EcgViewerProps) {
  const dialog = useRef<HTMLDialogElement>(null);

  return (
    <div className="ecg-viewer">
      <div className="ecg-viewer-toolbar" aria-label="Darstellung des 12-Kanal-EKGs">
        <span><strong>25 mm/s</strong> · <strong>10 mm/mV</strong></span>
        <div className="ecg-viewer-actions">
          <button type="button" onClick={() => dialog.current?.showModal()}>Vollbild</button>
        </div>
      </div>
      <p className="ecg-lead-order">I · aVR · V1 · V4 / II · aVL · V2 · V5 / III · aVF · V3 · V6 · Rhythmus II</p>
      <div className="ecg-paper-view">
        <img className="result-image" src={src} alt={alt} />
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
