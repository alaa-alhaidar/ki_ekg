"use client";

import { useState, type MouseEvent } from "react";
import { EcgInfo } from "./ecg-info";
import { intervalLabels, IntervalSpans, type IntervalSpan } from "./interval-spans";
import { sampleAtX, sampleDelta, sampleReading, sampleWindow } from "./sample-ruler";

export type WaveMarker = { timeMs: number; letter: string; description: string };

export type MeasuredBeatData = {
  startMs: number;
  stepMs: number;
  rPeakMs?: number;
  samplesMv: number[];
  originalLeadsMv?: Record<string, number[]>;
  automaticPoints?: { kind: string; sampleIndex: number }[];
  markers?: WaveMarker[];
  intervals: IntervalSpan[];
};

const automaticLabels: Record<string, [string, string]> = {
  p_onset: ["Pa", "P-Beginn"], p_peak: ["P", "P-Gipfel"], p_offset: ["Pe", "P-Ende"],
  qrs_onset: ["Qa", "QRS-Beginn"], r_peak: ["R", "R-Zacke"], qrs_offset: ["Qe", "QRS-Ende"],
  t_onset: ["Ta", "T-Beginn"], t_peak: ["T", "T-Gipfel"], t_offset: ["Te", "T-Ende"],
};

const format = (value: number) => value.toLocaleString("de-DE", { maximumFractionDigits: 6 });
const display = (point: ReturnType<typeof sampleReading>) =>
  point ? `${format(point.timeMs)} ms · ${format(point.voltageMv)} mV` : "–";

export function MeasuredBeat({ beat, lead }: { beat: MeasuredBeatData; lead?: string }) {
  const [selectedLead, setLead] = useState(lead ?? "");
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState(0);
  const [automatic, setAutomatic] = useState(true);
  const [ruler, setRuler] = useState(false);
  const [a, setA] = useState<number | null>(null);
  const [b, setB] = useState<number | null>(null);
  const [cursor, setCursor] = useState<number | null>(null);
  const channels = beat.originalLeadsMv;
  const names = Object.keys(channels ?? {});
  const currentLead = names.includes(selectedLead) ? selectedLead : names[0] ?? lead;
  const values = currentLead ? channels?.[currentLead] ?? beat.samplesMv : beat.samplesMv;
  const { first, last, maxOffset } = sampleWindow(values.length, zoom, offset);
  const reading = (index: number | null) => sampleReading(values, index, beat.startMs, beat.stepMs);
  const pointA = reading(a), pointB = reading(b), delta = sampleDelta(pointA, pointB);

  // SVG coordinates are nominal paper millimetres in both directions.
  const span = (values.length - 1) * beat.stepMs * 0.025;
  const width = Math.max(40, Math.ceil((span + 23) / 5) * 5);
  const spacing = beat.stepMs * 0.025 * zoom;
  const firstX = (width - 17 - spacing * (last - first)) / 2;
  const x = (ms: number) => firstX + (ms / beat.stepMs - first) * spacing;
  const top = 10 + Math.max(0, ...values) * 10;
  const y = (mv: number) => top - mv * 10;
  const waveformBottom = y(Math.min(0, ...values));
  const scaleY = 5 * Math.ceil(top / 5);
  const scaleX = width - 15;
  const intervalTop = waveformBottom + 1.8;
  const height = Math.ceil((waveformBottom + (beat.intervals.length ? 11 : 5)) / 5) * 5;
  const points = beat.automaticPoints?.flatMap(({ kind, sampleIndex }) =>
    automaticLabels[kind] ? [{ sampleIndex, label: automaticLabels[kind] }] : []
  ) ?? beat.markers?.map(({ timeMs, letter, description }) => ({
    sampleIndex: Math.round(timeMs / beat.stepMs), label: [letter, description],
  })) ?? [];
  const visible = (index: number) => index >= first && index <= last;
  const visibleIntervals = beat.intervals.filter(({ startMs, endMs }) =>
    startMs >= first * beat.stepMs && endMs <= last * beat.stepMs);

  function pointerSample(event: MouseEvent<SVGSVGElement>) {
    const svg = event.currentTarget;
    const transform = svg.getScreenCTM()?.inverse();
    if (!transform) return null;
    const position = new DOMPoint(event.clientX, event.clientY).matrixTransform(transform);
    if (position.y < 0 || position.y > waveformBottom + 1) return null;
    return sampleAtX(position.x, firstX, spacing, first, last);
  }

  function choose(index: number | null) {
    if (!ruler || !channels || index === null) return;
    if (a === null || b !== null) {
      setA(index);
      setB(null);
    } else {
      setB(index);
    }
  }

  return (
    <figure className="measured-beat">
      <figcaption>
        <span className="ecg-beat-heading"><strong>EKG-Einzelschlag · algorithmische Schätzungen</strong><EcgInfo /></span>
        <span className="muted">Ableitung {currentLead} · {format(1_000 / beat.stepMs)} Hz · {format(beat.stepMs)} ms pro Sample</span>
        <span className="muted">{intervalLabels.map(([label]) => {
          const value = beat.intervals.find((interval) => interval.label === label)?.ms;
          return `${label} ${value == null ? "Nicht bestimmbar" : `${value.toLocaleString("de-DE")} ms`}`;
        }).join(" · ")}</span>
      </figcaption>
      {channels && <div className="ecg-ruler-controls">
        <label>Ableitung <select value={currentLead} onChange={(event) => setLead(event.target.value)}>
          {names.map((name) => <option key={name}>{name}</option>)}
        </select></label>
        <label>Zoom <select value={zoom} onChange={(event) => {
          const next = Number(event.target.value);
          const nextWindow = sampleWindow(values.length, next, 0);
          setOffset(Math.max(0, Math.round((first + last - nextWindow.last) / 2)));
          setZoom(next);
          setCursor(null);
        }}>
          {[1, 2, 4, 8].map((level) => <option key={level} value={level}>{level}×</option>)}
        </select></label>
        <label><input type="checkbox" checked={automatic} onChange={(event) => setAutomatic(event.target.checked)} /> Automatische Punkte</label>
        <label><input type="checkbox" checked={ruler} onChange={(event) => setRuler(event.target.checked)} /> Messlineal</label>
        <button type="button" disabled={a === null} onClick={() => { setA(null); setB(null); }}>Zurücksetzen</button>
        {maxOffset > 0 && <label className="ecg-ruler-navigation">Ausschnitt verschieben
          <input type="range" min={0} max={maxOffset} value={first}
            onChange={(event) => { setOffset(Number(event.target.value)); setCursor(null); }} />
        </label>}
      </div>}
      {channels && lead && lead !== currentLead && automatic && (
        <p className="ecg-ruler-note muted">Automatische Zeitmarken aus Ableitung {lead}. Die Spannung stammt aus {currentLead}.</p>
      )}
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Original-EKG. Pfeiltasten wählen ein Sample. Enter setzt einen Messpunkt."
        tabIndex={channels ? 0 : undefined} className={ruler ? "ecg-ruler-active" : undefined}
        onMouseMove={(event) => setCursor(pointerSample(event))}
        onMouseLeave={() => setCursor(null)}
        onClick={(event) => choose(pointerSample(event))}
        onKeyDown={(event) => {
          if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
            event.preventDefault();
            const step = event.key === "ArrowLeft" ? -1 : 1;
            setCursor(Math.max(first, Math.min(last, (cursor ?? (step > 0 ? first - 1 : last + 1)) + step)));
          }
          if (event.key === "Enter" && ruler) { event.preventDefault(); choose(cursor); }
        }}>
        <defs>
          <pattern id="beat-small-grid" width="1" height="1" patternUnits="userSpaceOnUse">
            <path d="M1 0H0V1" fill="none" stroke="#efb4b8" strokeWidth="0.07" />
          </pattern>
          <pattern id="beat-grid" width="5" height="5" patternUnits="userSpaceOnUse">
            <rect width="5" height="5" fill="url(#beat-small-grid)" />
            <path d="M5 0H0V5" fill="none" stroke="#c44c56" strokeWidth="0.15" />
          </pattern>
        </defs>
        <rect width={width} height={height} fill="url(#beat-grid)" />
        <polyline fill="none" stroke="#191919" strokeWidth="0.2" points={values.slice(first, last + 1).map(
          (sample, i) => `${x((first + i) * beat.stepMs)},${y(sample)}`
        ).join(" ")} />
        {automatic && points.map(({ sampleIndex, label: [letter, description] }, i) => {
          const point = reading(sampleIndex);
          if (!point || !visible(sampleIndex)) return null;
          const position = x(sampleIndex * beat.stepMs);
          return (
            <g key={letter}>
              <title>{`${description} · ${display(point)}`}</title>
              <line x1={position} x2={position} y1={5} y2={waveformBottom + 0.5}
                stroke="#956578" strokeWidth="0.12" strokeDasharray="0.6 0.4" />
              <circle cx={position} cy={y(point.voltageMv)} r="0.46" fill="#956578" />
              <text x={position} y={2.2 + (i % 3) * 1.45} textAnchor="middle"
                fontSize="1.4" fontWeight="bold" fill="#735060" stroke="white" strokeWidth="0.24" paintOrder="stroke">{letter}</text>
            </g>
          );
        })}
        {cursor !== null && visible(cursor) && (
          <circle cx={x(cursor * beat.stepMs)} cy={y(values[cursor])} r="0.38" fill="#543c48" pointerEvents="none" />
        )}
        {ruler && ([["A", a], ["B", b]] as const).map(([label, index]) => {
          if (index === null || !visible(index)) return null;
          const point = reading(index);
          if (!point) return null;
          const position = x(index * beat.stepMs);
          return <g key={label}>
            <title>{`Punkt ${label} · ${display(point)}`}</title>
            <line x1={position} x2={position} y1={6} y2={waveformBottom + 0.7} stroke="#4b3541" strokeWidth="0.23" />
            <circle cx={position} cy={y(point.voltageMv)} r="0.62" fill="white" stroke="#4b3541" strokeWidth="0.23" />
            <text x={position + (label === "A" ? -0.75 : 0.75)} y={8.5} textAnchor="middle"
              fontSize="1.55" fontWeight="bold" fill="#4b3541" stroke="white" strokeWidth="0.3" paintOrder="stroke">{label}</text>
          </g>;
        })}
        <g transform={`translate(${scaleX} ${scaleY})`} fill="#191919" fontSize="1.45">
          <path d="M0 -10V0H5 M-0.65 -10h1.3 M5 -0.65v1.3" fill="none" stroke="#191919" strokeWidth="0.2" />
          <text x="0" y="-11">10 mm / 1 mV</text>
          <text x="0" y="2.2">5 mm / {format(200 / zoom)} ms</text>
        </g>
        <IntervalSpans spans={visibleIntervals} x={x} top={intervalTop} rowHeight={3.2} />
      </svg>
      {channels && <p className="ecg-ruler-note muted">Sample: {display(reading(cursor))}</p>}
      {ruler && <div className="ecg-ruler-readings" aria-live="polite">
        <span> A: {display(pointA)}</span><span>B: {display(pointB)}</span>
        <span>Δt: {delta ? `${format(delta.timeMs)} ms` : "–"}</span>
        <span>ΔU: {delta ? `${format(delta.voltageMv)} mV` : "–"}</span>
        <span className="muted">Differenzen B − A</span>
      </div>}
    </figure>
  );
}
