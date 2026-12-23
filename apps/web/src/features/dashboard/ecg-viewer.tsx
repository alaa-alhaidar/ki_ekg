"use client";

import { useMemo, useRef, useState, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from "react";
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

function LeadComparison({ display }: { display: LeadDisplay }) {
  const [selection, setSelection] = useState<number[]>([]);
  const [zoomRange, setZoomRange] = useState<[number, number] | null>(null);
  const plotWidth = 1000;
  const rowHeight = 96;
  const pxPerMv = 30;
  const available = leads.filter((lead) => display.signals[lead]?.length);
  const visibleLeft = zoomRange?.[0] ?? 0;
  const visibleWidth = zoomRange ? zoomRange[1] - zoomRange[0] : plotWidth;
  const selectedRange = selection.length === 2
    ? [Math.min(...selection), Math.max(...selection)] as [number, number]
    : null;
  const duration = Math.max(...available.map((lead) => display.signals[lead].length / display.sampleRate), 0);

  const selectTime = (event: ReactMouseEvent<SVGSVGElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    const x = visibleLeft + (event.clientX - bounds.left) / bounds.width * visibleWidth;
    setSelection((current) => current.length >= 2 ? [x] : [...current, x]);
  };

  const enlarge = () => {
    if (selectedRange && selectedRange[1] - selectedRange[0] >= 12) {
      const selectedWidth = selectedRange[1] - selectedRange[0];
      const targetWidth = Math.max(selectedWidth, plotWidth / 1.5);
      const center = (selectedRange[0] + selectedRange[1]) / 2;
      const start = Math.max(0, Math.min(plotWidth - targetWidth, center - targetWidth / 2));
      setZoomRange([start, start + targetWidth]);
      setSelection([]);
    }
  };

  const reset = () => {
    setSelection([]);
    setZoomRange(null);
  };

  return (
    <section className="lead-comparison" aria-labelledby="lead-comparison-title">
      <div className="lead-comparison-heading">
        <div>
          <h3 id="lead-comparison-title">Alle Ableitungen untereinander</h3>
          <p>In einer Ableitung zwei Zeitgrenzen setzen. Der Bereich wird in allen Ableitungen gleichzeitig markiert.</p>
        </div>
        <div className="lead-comparison-actions">
          <button type="button" disabled={!selectedRange} onClick={enlarge}>Bereich vergrößern</button>
          {(selection.length > 0 || zoomRange) && <button type="button" onClick={reset}>Zurücksetzen</button>}
        </div>
      </div>
      <div className="lead-comparison-status" aria-live="polite">
        {selection.length < 2 && <span>Zeitgrenze {selection.length + 1} setzen</span>}
        {selectedRange && <strong>Markierter Bereich: {((selectedRange[1] - selectedRange[0]) / plotWidth * duration * 1000).toFixed(0)} ms</strong>}
        {zoomRange && <strong>Gemeinsamer Zeitbereich · maximal 1,5× vergrößert</strong>}
      </div>
      <div className="lead-comparison-list">
        {available.map((lead) => {
          const signal = display.signals[lead];
          const middle = rowHeight / 2;
          const path = signal.map((value, index) =>
            `${index * plotWidth / Math.max(1, signal.length - 1)},${middle - value * pxPerMv}`).join(" ");
          return <div className="lead-comparison-row" key={lead}>
            <strong>{leadLabel(lead)}</strong>
            <svg viewBox={`${visibleLeft} 0 ${visibleWidth} ${rowHeight}`} preserveAspectRatio="none"
              onClick={selectTime} role="img" aria-label={`Ableitung ${leadLabel(lead)} für gemeinsamen Vergleich`}>
              <defs>
                <pattern id={`compare-small-${lead}`} width="4" height="4" patternUnits="userSpaceOnUse">
                  <path d="M4 0H0V4" fill="none" stroke="#efb4b8" strokeWidth="0.5" />
                </pattern>
                <pattern id={`compare-grid-${lead}`} width="20" height="20" patternUnits="userSpaceOnUse">
                  <rect width="20" height="20" fill={`url(#compare-small-${lead})`} />
                  <path d="M20 0H0V20" fill="none" stroke="#c44c56" strokeWidth="0.8" />
                </pattern>
              </defs>
              <rect width={plotWidth} height={rowHeight} fill={`url(#compare-grid-${lead})`} />
              {selectedRange && <rect className="shared-lead-selection" x={selectedRange[0]} y="0"
                width={selectedRange[1] - selectedRange[0]} height={rowHeight} />}
              {selection.map((x, index) => <line className="shared-lead-boundary" key={index}
                x1={x} y1="0" x2={x} y2={rowHeight} />)}
              <polyline points={path} fill="none" stroke="#191919" strokeWidth="1.2" vectorEffect="non-scaling-stroke" />
            </svg>
          </div>;
        })}
      </div>
    </section>
  );
}

function LeadPlot({ lead, samples, sampleRate, record, dataset }: {
  lead: string; samples: number[]; sampleRate: number; record?: string; dataset?: string;
}) {
  const [tool, setTool] = useState<"measure" | "select">("measure");
  const [markers, setMarkers] = useState<{ x: number; y: number }[]>([]);
  const [zoomRange, setZoomRange] = useState<[number, number, number, number] | null>(null);
  const plotWidth = 1000;
  const plotLeft = 55;
  const pxPerMv = 40;
  const signalHeight = Math.max(240, Math.ceil((Math.max(...samples.map(Math.abs), 1.2) * pxPerMv + 24) * 2 / 40) * 40);
  const width = plotLeft + plotWidth;
  const height = signalHeight;
  const middle = signalHeight / 2;
  const points = useMemo(() => samples.map((value, index) =>
    `${plotLeft + index * plotWidth / Math.max(1, sampleRate * 10 - 1)},${middle - value * pxPerMv}`).join(" "),
    [middle, plotWidth, sampleRate, samples]);
  const visibleLeft = zoomRange?.[0] ?? 0;
  const visibleTop = zoomRange?.[2] ?? 0;
  const visibleWidth = zoomRange ? zoomRange[1] - zoomRange[0] : width;
  const visibleHeight = zoomRange ? zoomRange[3] - zoomRange[2] : height;
  const markerScale = Math.max(0.15, Math.min(1, visibleWidth / width, visibleHeight / height));
  const measurement = markers.length === 2 ? {
    milliseconds: Math.abs(markers[1].x - markers[0].x) / plotWidth * 10_000,
    millivolts: Math.abs(markers[1].y - markers[0].y) / pxPerMv,
  } : null;

  const choosePoint = (event: ReactMouseEvent<SVGSVGElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    const x = visibleLeft + (event.clientX - bounds.left) / bounds.width * visibleWidth;
    const y = visibleTop + (event.clientY - bounds.top) / bounds.height * visibleHeight;
    if (x < plotLeft || x > width) return;
    setMarkers((current) => current.length >= 2 ? [{ x, y }] : [...current, { x, y }]);
  };

  const moveMarker = (index: number, event: ReactPointerEvent<SVGGElement>) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const svg = event.currentTarget.ownerSVGElement;
    if (!svg) return;
    const bounds = svg.getBoundingClientRect();
    const x = Math.max(plotLeft, Math.min(width,
      visibleLeft + (event.clientX - bounds.left) / bounds.width * visibleWidth));
    const y = Math.max(0, Math.min(height,
      visibleTop + (event.clientY - bounds.top) / bounds.height * visibleHeight));
    setMarkers((current) => current.map((marker, markerIndex) => markerIndex === index ? { x, y } : marker));
  };

  const changeTool = (next: "measure" | "select") => {
    setTool(next);
    setMarkers([]);
  };

  const enlargeSelection = () => {
    if (markers.length !== 2) return;
    const start = Math.max(plotLeft, Math.min(markers[0].x, markers[1].x));
    const end = Math.min(width, Math.max(markers[0].x, markers[1].x));
    const top = Math.max(0, Math.min(markers[0].y, markers[1].y));
    const bottom = Math.min(height, Math.max(markers[0].y, markers[1].y));
    if (end - start >= 20 && bottom - top >= 20) {
      setZoomRange([start, end, top, bottom]);
      setMarkers([]);
      setTool("measure");
    }
  };

  const resetDetail = () => {
    setZoomRange(null);
    setMarkers([]);
  };

  return (
    <figure className="single-lead-plot">
      <p className="single-lead-duration">Vollständige 10 Sekunden</p>
      <p className="lead-formula"><strong>{leadFormulas[lead]}</strong>
        {lead.startsWith("V") && " · WCT = (RA + LA + LL) / 3"}
      </p>
      <div className="lead-tool-tabs" role="tablist" aria-label="Werkzeug für die EKG-Ableitung">
        <button type="button" role="tab" aria-selected={tool === "measure"} onClick={() => changeTool("measure")}>Messung</button>
        <button type="button" role="tab" aria-selected={tool === "select"} onClick={() => changeTool("select")}>Ausschnitt</button>
        {tool === "select" && <button type="button" disabled={markers.length !== 2} onClick={enlargeSelection}>Ausschnitt vergrößern</button>}
        {zoomRange && <button type="button" onClick={resetDetail}>Zurücksetzen</button>}
      </div>
      <div className="lead-tool-status" aria-live="polite">
        {markers.length < 2 && <span>{tool === "measure" ? `Punkt ${markers.length + 1} in der Kurve setzen` : `Grenze ${markers.length + 1} des Ausschnitts setzen`}</span>}
        {tool === "measure" && measurement && <><strong>Δt: {measurement.milliseconds.toFixed(0)} ms</strong><strong>ΔU: {measurement.millivolts.toFixed(2)} mV</strong><span>P1 und P2 mit Maus oder Finger verschieben</span></>}
        {tool === "select" && measurement && <strong>Gewähltes Rechteck: {measurement.milliseconds.toFixed(0)} ms × {measurement.millivolts.toFixed(2)} mV</strong>}
      </div>
      <div className="single-lead-chart">
        <figcaption className="single-lead-identity">
          <span><strong>Datensatz:</strong> {dataset ?? "WFDB"}</span>
          <span><strong>Patient:</strong> anonymisiert</span>
          <span><strong>Aufnahme:</strong> <code>{record ?? "nicht angegeben"}</code></span>
          <span><strong>Ableitung:</strong> {leadLabel(lead)}</span>
        </figcaption>
        <svg viewBox={`${visibleLeft} ${visibleTop} ${visibleWidth} ${visibleHeight}`} role="img" onClick={choosePoint}
          className={`interactive-lead-svg${zoomRange ? " is-zoomed" : ""}`}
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
        <rect x="0" y="0" width={width} height={signalHeight}
          fill={`url(#grid-${lead})`} />
        <polyline points={points} fill="none" stroke="#191919" strokeWidth="1.2" vectorEffect="non-scaling-stroke" />
        {tool === "select" && markers.length === 2 && <rect className="ecg-selection"
          x={Math.min(markers[0].x, markers[1].x)} y={Math.min(markers[0].y, markers[1].y)}
          width={Math.abs(markers[1].x - markers[0].x)} height={Math.abs(markers[1].y - markers[0].y)} />}
        {markers.map((marker, index) => <g key={index} className="ecg-measure-marker"
          onClick={(event) => event.stopPropagation()}
          onPointerDown={(event) => {
            event.stopPropagation();
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerMove={(event) => moveMarker(index, event)}
          onPointerUp={(event) => event.currentTarget.releasePointerCapture(event.pointerId)}>
          {tool === "measure" && <line x1={marker.x} y1="0" x2={marker.x} y2={height} />}
          <circle cx={marker.x} cy={marker.y} r={4 * markerScale} />
          <text x={marker.x + 6 * markerScale} y={Math.max(14 * markerScale, marker.y - 7 * markerScale)}
            style={{ fontSize: `${12 * markerScale}px`, strokeWidth: 3 * markerScale }}>P{index + 1}</text>
        </g>)}
        <path className="ecg-calibration" d={`M0 ${middle} H20 V${middle - pxPerMv} H40 V${middle} H55`} />
        <text className="ecg-calibration-label" x="30" y={middle - pxPerMv - 8}>1 mV</text>
        <text className="ecg-calibration-time" x="30" y={middle + 17}>200 ms</text>
        <text className="ecg-standard-legend" x={width - 10} y={height - 10}>25 mm/s · 10 mm/mV</text>
        </svg>
      </div>
    </figure>
  );
}

export function EcgViewer({ src, alt, leadDisplay, record, dataset }: EcgViewerProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [selected, setSelected] = useState("ALL");
  const [printTarget, setPrintTarget] = useState(false);
  const availableLeads = leads.filter((lead) => leadDisplay?.signals[lead]?.length);

  const printEcg = () => {
    setPrintTarget(true);
    requestAnimationFrame(() => {
      window.print();
      setPrintTarget(false);
    });
  };

  return (
    <div className="ecg-viewer">
      <div className="ecg-controls-row">
        <div className="ecg-viewer-toolbar" aria-label="Darstellung des 12-Kanal-EKGs">
          <div className="ecg-viewer-actions">
            <button type="button" onClick={printEcg}>Drucken</button>
            <button type="button" onClick={() => dialog.current?.showModal()}>Vollbild</button>
          </div>
        </div>
        {availableLeads.length > 0 && (
          <div className="lead-tabs" role="tablist" aria-label="EKG-Ableitung auswählen">
            {["ALL", "STACK", "HEART", ...availableLeads].map((lead) => (
              <button type="button" role="tab" key={lead} aria-selected={selected === lead}
                onClick={() => setSelected(lead)}>{lead === "ALL" ? "Alle" : lead === "STACK" ? "Lead-Vergleich" : lead === "HEART" ? "Herzregionen" : leadLabel(lead)}</button>
            ))}
          </div>
        )}
      </div>
      <div role="tabpanel">
        {selected === "STACK" && leadDisplay ? (
          <LeadComparison display={leadDisplay} />
        ) : selected === "HEART" ? (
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
          <LeadPlot key={selected} lead={selected} samples={leadDisplay.signals[selected]}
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
      <div className={`ecg-print-sheet${printTarget ? " print-target" : ""}`} aria-hidden="true">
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
