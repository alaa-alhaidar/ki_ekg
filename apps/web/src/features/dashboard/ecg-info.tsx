"use client";

import Image from "next/image";
import { useId, useRef } from "react";

export function EcgInfo() {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useId();

  return (
    <>
      <button className="ecg-info-button" type="button" aria-label="Erklärung zur EKG-Kurve öffnen"
        aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>
        <span aria-hidden="true">ⓘ</span>
      </button>
      <dialog ref={dialog} className="ecg-info-dialog" aria-labelledby={heading}>
        <header>
          <strong id={heading}>Erregungsleitung im Herzen und EKG</strong>
          <form method="dialog"><button type="submit" className="ecg-info-button" aria-label="Schließen">×</button></form>
        </header>
        <Image src="/ekg-erklaerung.png" width={1672} height={941} unoptimized
          alt="Schematische Erklärung der Erregungsleitung im Herzen und der P-Welle, des PQ-Intervalls, des QRS-Komplexes und der T-Welle." />
        <p className="muted">Die eingezeichneten Pfeile sind schematisch. ECG Analyser misst PQ vom P-Beginn bis zum QRS-Beginn und QT vom QRS-Beginn bis zum T-Ende.</p>
      </dialog>
    </>
  );
}
