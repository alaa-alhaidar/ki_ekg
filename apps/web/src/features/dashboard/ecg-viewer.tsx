"use client";

import { useMemo, useRef, useState } from "react";
import { HeartLeadMap } from "./heart-lead-map";

export type LeadDisplay = {
  sampleRate: number;
  signals: Record<string, number[]>;
};

type EcgViewerProps = {
  src: string;
  alt: string;
  leadDisplay?: LeadDisplay;
  record?: string;
  dataset?: string;
};

const leads = ["I", "II", "III", "AVR", "AVL", "AVF", "V1", "V2", "V3", "V4", "V5", "V6"];
const leadLabel = (lead: string) => lead.startsWith("AV") ? `aV${lead[2]}` : lead;
const leadFormulas: Record<string, string> = {
  I: "I = LA − RA",
  II: "II = LL − RA",
  III: "III = LL − LA",
  AVR: "aVR = RA − (LA + LL) / 2",
  AVL: "aVL = LA − (RA + LL) / 2",
  AVF: "aVF = LL − (RA + LA) / 2",
  V1: "V1 = V1-Elektrode − WCT",
  V2: "V2 = V2-Elektrode − WCT",
  V3: "V3 = V3-Elektrode − WCT",
  V4: "V4 = V4-Elektrode − WCT",
  V5: "V5 = V5-Elektrode − WCT",
  V6: "V6 = V6-Elektrode − WCT",
};

function LeadPlot({ lead, samples, sampleRate, record, dataset }: {
  lead: string; samples: number[]; sampleRate: number; record?: string; dataset?: string;
}) {
  const plotWidth = 1000;
  const plotLeft = 58;
  const plotTop = 18;
  const plotBottom = 38;
  const pxPerMv = 40;
  const signalHeight = Math.max(240, Math.ceil((Math.max(...samples.map(Math.abs), 1.2) * pxPerMv + 24) * 2 / 40) * 40);
  const width = plotLeft + plotWidth + 12;
  const height = plotTop + signalHeight + plotBottom;
  const middle = plotTop + signalHeight / 2;
  const maxWholeMv = Math.floor(signalHeight / (2 * pxPerMv));
  const mvTicks = Array.from({ length: maxWholeMv * 2 + 1 }, (_, index) => index - maxWholeMv);
  const points = useMemo(() => samples.map((value, index) =>
    `${plotLeft + index * plotWidth / Math.max(1, sampleRate * 10 - 1)},${middle - value * pxPerMv}`).join(" "),
    [middle, plotWidth, sampleRate, samples]);

  return (
    <figure className="single-lead-plot">
      <figcaption className="single-lead-identity">
        <span><strong>Datensatz:</strong> {dataset ?? "WFDB"}</span>
        <span><strong>Patient:</strong> anonymisiert</span>
        <span><strong>Aufnahme:</strong> <code>{record ?? "nicht angegeben"}</code></span>
        <span><strong>Ableitung:</strong> {leadLabel(lead)}</span>
      </figcaption>
      <p className="single-lead-duration">Vollständige 10 Sekunden</p>
      <p className="lead-formula"><strong>{leadFormulas[lead]}</strong>
        {lead.startsWith("V") && " · WCT = (RA + LA + LL) / 3"}
      </p>
      <svg viewBox={`0 0 ${width} ${height}`} role="img"
        aria-label={`EKG-Ableitung ${leadLabel(lead)} bei 25 Millimeter pro Sekunde und 10 Millimeter pro Millivolt`}>
        <defs>
          <pattern id={`small-grid-${lead}`} width="4" height="4" patternUnits="userSpaceOnUse">
            <path d="M 4 0 L 0 0 0 4" fill="none" stroke="#efb4b8" strokeWidth="0.5" />
          </pattern>
          <pattern id={`grid-${lead}`} width="20" height="20" patternUnits="userSpaceOnUse">
            <rect width="20" height="20" fill={`url(#small-grid-${lead})`} />
            <path d="M 20 0 L 0 0 0 20" fill="none" stroke="#c44c56" strokeWidth="0.8" />
          </pattern>
        </defs>
        <rect x={plotLeft} y={plotTop} width={plotWidth} height={signalHeight}
          fill={`url(#grid-${lead})`} />
        <polyline points={points} fill="none" stroke="#191919" strokeWidth="1.2" vectorEffect="non-scaling-stroke" />
        {Array.from({ length: 11 }, (_, second) => (
          <text className="ecg-axis-label" key={`s-${second}`}
            x={plotLeft + second * plotWidth / 10} y={height - 10}>{second}</text>
        ))}
        <text className="ecg-axis-title" x={plotLeft + plotWidth / 2} y={height - 2}>Sekunden</text>
        {mvTicks.map((mv) => (
          <text className="ecg-axis-label ecg-axis-y" key={`mv-${mv}`}
            x={plotLeft - 10} y={middle - mv * pxPerMv + 5}>{mv}</text>
        ))}
        <text className="ecg-axis-title" x="8" y="14">mV</text>
      </svg>
    </figure>
  );
}

export function EcgViewer({ src, alt, leadDisplay, record, dataset }: EcgViewerProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [selected, setSelected] = useState("ALL");
  const availableLeads = leads.filter((lead) => leadDisplay?.signals[lead]?.length);

  return (
    <div className="ecg-viewer">
      <div className="ecg-viewer-toolbar" aria-label="Darstellung des 12-Kanal-EKGs">
        <div className="ecg-viewer-actions">
          <button type="button" onClick={() => window.print()}>Drucken</button>
          <button type="button" onClick={() => dialog.current?.showModal()}>Vollbild</button>
        </div>
      </div>
      {availableLeads.length > 0 && (
        <div className="lead-tabs" role="tablist" aria-label="EKG-Ableitung auswählen">
          {["ALL", "HEART", ...availableLeads].map((lead) => (
            <button type="button" role="tab" key={lead} aria-selected={selected === lead}
              onClick={() => setSelected(lead)}>{lead === "ALL" ? "Alle" : lead === "HEART" ? "Herzregionen" : leadLabel(lead)}</button>
          ))}
        </div>
      )}
      <div role="tabpanel">
        {selected === "HEART" ? (
          <HeartLeadMap />
        ) : selected === "ALL" || !leadDisplay?.signals[selected] ? (
          <div className="ecg-paper-view">
            <div className="ecg-paper-identity">
              <span><strong>Datensatz:</strong> {dataset ?? "WFDB"}</span>
              <span><strong>Patient:</strong> anonymisiert</span>
              <span><strong>Aufnahme:</strong> <code>{record ?? "nicht angegeben"}</code></span>
            </div>
            <img className="result-image" src={src} alt={alt} />
          </div>
        ) : (
          <LeadPlot lead={selected} samples={leadDisplay.signals[selected]}
            sampleRate={leadDisplay.sampleRate} record={record} dataset={dataset} />
        )}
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
      <div className="ecg-print-sheet" aria-hidden="true">
        <div className="ecg-print-identity">
          <span><strong>Datensatz:</strong> {dataset ?? "WFDB"}</span>
          <span><strong>Patient:</strong> anonymisiert</span>
          <span><strong>Aufnahme:</strong> {record ?? "nicht angegeben"}</span>
        </div>
        <img src={src} alt="" />
      </div>
    </div>
  );
}
