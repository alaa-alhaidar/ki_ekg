"use client";

import { useState } from "react";
import type { WaveMarker } from "./measured-beat";
import { intervalLabels, IntervalSpans, waveDurationLabel, type IntervalSpan, type IntervalValues } from "./interval-spans";

const boundaries = [
  ["P-Beginn", "p_onset"], ["P-Ende", "p_offset"], ["QRS-Beginn", "qrs_onset"],
  ["QRS-Ende", "qrs_offset"], ["T-Beginn", "t_onset"], ["T-Ende", "t_offset"],
] as const;

type BoundaryKey = typeof boundaries[number][1];
type Boundary = {
  positionMs: number | null;
  leadSpreadMs: number | null;
  supportingLeads?: string[];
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
  markers?: WaveMarker[];
  intervalSpans?: IntervalSpan[];
  intervals: IntervalValues;
};

const number = (value: number) => value.toLocaleString("de-DE");
const format = (value?: number | null) => value == null ? "Nicht bestimmbar" : `${number(value)} ms`;

export function MedianBeat({ beat, originalLead, single }: {
  beat: MedianBeatData;
  originalLead?: string;
  single: IntervalValues;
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
          <figcaption><span className="median-original">Originalschlag</span> · <strong>Median-Schlag</strong> · an R ausgerichtet</figcaption>
          <svg viewBox={`0 0 600 ${beat.intervalSpans?.length ? 150 : 122}`} role="img" aria-label={`Original und Median in Ableitung ${lead}, an R ausgerichtet`}>
            <polyline points={trace(signal.originalMv)} fill="none" stroke="#64748b" strokeWidth="1.5" />
            <polyline points={trace(signal.medianMv)} fill="none" stroke="#075746" strokeWidth="2" />
            {beat.markers?.map(({ letter, timeMs, description }) => {
              const sample = signal.medianMv[Math.round((timeMs - start) / beat.sampleResolutionMs)];
              if (sample === undefined) return null;
              return <text key={letter} x={x(timeMs)} y={y(sample) - 7} textAnchor="middle" fontSize="12"
                fontWeight="bold" fill="#075746" stroke="#fff" strokeWidth="2" paintOrder="stroke">
                <title>{description}</title>{waveDurationLabel(letter, beat.intervalSpans ?? [])}
              </text>;
            })}
            <IntervalSpans spans={beat.intervalSpans ?? []} x={x} top={105} rowHeight={16} />
          </svg>
        </figure>
      </> : <p>Zu wenige Schläge mit übereinstimmender Form für einen Median.</p>}
      <div className="median-table">
        <table>
          <thead><tr><th>Intervall</th><th>NeuroKit2-Schätzung aus Einzelschlägen</th><th>Median-Schlag-Schätzung</th></tr></thead>
          <tbody>{intervalLabels.map(([label, key]) => <tr key={key}>
            <th scope="row">{label}</th><td>{format(single[key])}</td><td>{format(beat.intervals[key])}</td>
          </tr>)}</tbody>
        </table>
        {beat.boundaries && Object.keys(beat.boundaries).length > 0 && (
          <details>
          <summary>Messpunkte und Ableitungen</summary>
          <table>
            <thead><tr><th>Geschätzter Messpunkt</th><th>Erkannt</th><th>Ableitungen</th><th>Streuung</th></tr></thead>
            <tbody>{boundaries.map(([label, key]) => {
              const point = beat.boundaries?.[key];
              return <tr key={key}>
                <th scope="row">{label}</th><td>{point?.positionMs == null ? "Nicht bestimmbar" : "Ja"}</td>
                <td>{point?.supportingLeads?.join(", ") || "–"}</td><td>{point?.leadSpreadMs == null ? "–" : format(point.leadSpreadMs)}</td>
              </tr>;
            })}</tbody>
          </table>
          </details>
        )}
      </div>
      <p className="muted">Alle Intervalle sind algorithmische Schätzungen. „Nicht bestimmbar“ bedeutet, dass ein benötigter Messpunkt fehlt oder die Punkte zeitlich nicht zusammenpassen.</p>
    </details>
  );
}
