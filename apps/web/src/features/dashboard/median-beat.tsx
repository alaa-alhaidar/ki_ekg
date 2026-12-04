"use client";

import { useState } from "react";

const intervals = [["PQ", "pq_ms"], ["QRS", "qrs_ms"], ["QT", "qt_ms"]] as const;
const boundaries = [
  ["P-Beginn", "p_onset"], ["QRS-Beginn", "qrs_onset"],
  ["QRS-Ende", "qrs_offset"], ["T-Ende", "t_offset"],
] as const;

type IntervalKey = typeof intervals[number][1];
type BoundaryKey = typeof boundaries[number][1];
type Boundary = {
  positionMs: number | null;
  leadSpreadMs: number | null;
  splitSpreadMs: number | null;
  supportingLeads: string[];
  reason: string;
};

export type MedianBeatData = {
  sampleResolutionMs: number;
  totalBeats: number;
  selectedRPeaksMs: number[];
  differentMorphologyRPeaksMs: number[];
  incompleteWindowRPeaksMs: number[];
  originalRPeakMs?: number;
  startMs?: number;
  leads?: Record<string, { originalMv: number[]; medianMv: number[] }>;
  boundaries?: Record<BoundaryKey, Boundary>;
  intervals: Record<IntervalKey, number | null>;
};

const number = (value: number) => value.toLocaleString("de-DE");
const format = (value?: number | null) => value == null ? "–" : `${number(value)} ms`;
const boundaryReasons: Record<string, string> = {
  insufficient_clean_leads: "Zu wenige geeignete Ableitungen",
  no_multilead_consensus: "Ableitungen stimmen nicht überein",
  insufficient_lead_diversity: "Zu wenig unabhängige Ableitungen",
  ambiguous_multilead_consensus: "Mehrere konkurrierende Grenzpunkte",
  unstable_between_beat_subsets: "Teilmediane bestätigen die Grenze nicht",
};

export function MedianBeat({ beat, originalLead, single }: {
  beat: MedianBeatData;
  originalLead?: string;
  single: Partial<Record<IntervalKey, number | null>>;
}) {
  const [selected, setSelected] = useState(originalLead ?? "II");
  const leads = Object.keys(beat.leads ?? {});
  const lead = leads.includes(selected) ? selected : leads[0];
  const signal = beat.leads?.[lead];
  const start = beat.startMs ?? 0;
  const yValues = signal ? [...signal.originalMv, ...signal.medianMv] : [0];
  const low = Math.min(...yValues), high = Math.max(...yValues);
  const span = (signal ? Math.max(1, signal.medianMv.length - 1) : 1) * beat.sampleResolutionMs;
  const x = (ms: number) => 16 + (ms - start) * 568 / span;
  const y = (mv: number) => 100 - (mv - low) * 70 / Math.max(0.001, high - low);
  const trace = (values: number[]) =>
    values.map((value, i) => `${x(start + i * beat.sampleResolutionMs)},${y(value)}`).join(" ");

  return (
    <details className="median-beat">
      <summary>Median-Schlag im Vergleich</summary>
      <p className="muted">Forschungsvergleich · {beat.selectedRPeaksMs.length} von {beat.totalBeats} Schlägen im Median · {number(beat.sampleResolutionMs)} ms pro Sample</p>
      <p className="muted">{beat.differentMorphologyRPeaksMs.length} mit abweichender Form · {beat.incompleteWindowRPeaksMs.length} mit unvollständigem Ausschnitt</p>
      {signal ? <>
        <label>Ableitung <select value={lead} onChange={(event) => setSelected(event.target.value)}>
          {leads.map((name) => <option key={name}>{name}</option>)}
        </select></label>
        <figure>
          <figcaption><span className="median-original">Original bei {number((beat.originalRPeakMs ?? 0) / 1000)} s</span> · <strong>Median</strong> · R = 0 ms</figcaption>
          <svg viewBox="0 0 600 122" role="img" aria-label={`Original und Median in Ableitung ${lead}, an R ausgerichtet`}>
            <polyline points={trace(signal.originalMv)} fill="none" stroke="#64748b" strokeWidth="1.5" />
            <polyline points={trace(signal.medianMv)} fill="none" stroke="#075746" strokeWidth="2" />
            <text x={x(0)} y="116" textAnchor="middle" fontSize="12">R</text>
            {boundaries.map(([label, key], i) => {
              const time = beat.boundaries?.[key].positionMs;
              if (time == null) return null;
              const index = Math.round((time - start) / beat.sampleResolutionMs);
              return <g key={key} fill="#075746">
                <circle cx={x(time)} cy={y(signal.medianMv[index])} r="3" />
                <text x={x(time)} y={i % 2 ? 24 : 12} textAnchor="middle" fontSize="11">{label}</text>
              </g>;
            })}
          </svg>
        </figure>
      </> : <p>Zu wenige Schläge mit übereinstimmender Form für einen Median.</p>}
      <div className="median-table">
        <table>
          <thead><tr><th>Intervall</th><th>Einzelschlag-Verfahren</th><th>Median-Schätzung (Forschung)</th></tr></thead>
          <tbody>{intervals.map(([label, key]) => <tr key={key}>
            <th scope="row">{label}</th><td>{format(single[key])}</td><td>{format(beat.intervals[key])}</td>
          </tr>)}</tbody>
        </table>
        {beat.boundaries && (
          <table>
            <thead><tr><th>Messpunkt</th><th>Relativ zu R</th><th>Ableitungen</th><th>Streuung</th><th>Teilmedian-Abstand</th></tr></thead>
            <tbody>{boundaries.map(([label, key]) => {
              const point = beat.boundaries?.[key];
              return <tr key={key}>
                <th scope="row">{label}</th><td>{point?.positionMs == null
                  ? boundaryReasons[point?.reason ?? ""] ?? "Nicht zuverlässig messbar"
                  : format(point.positionMs)}</td>
                <td>{point?.supportingLeads.join(", ") || "–"}</td><td>{format(point?.leadSpreadMs)}</td>
                <td>{format(point?.splitSpreadMs)}</td>
              </tr>;
            })}</tbody>
          </table>
        )}
      </div>
      <p className="muted">– bedeutet, dass die Messqualität für einen Wert nicht ausreicht. Median-Schätzungen sind Forschungswerte und nicht zur Befundung validiert.</p>
    </details>
  );
}
