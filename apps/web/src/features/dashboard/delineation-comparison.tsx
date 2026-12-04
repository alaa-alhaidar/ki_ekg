import { intervalLabels, type IntervalValues } from "./interval-spans";

const boundaries = [
  ["P-Beginn", "p_onset"], ["P-Ende", "p_offset"], ["QRS-Beginn", "qrs_onset"],
  ["QRS-Ende", "qrs_offset"], ["T-Beginn", "t_onset"], ["T-Ende", "t_offset"],
] as const;

type Boundary = typeof boundaries[number][1];
type Measurement = {
  boundariesMs: Record<Boundary, number | null>;
  intervals: IntervalValues;
};

export type DelineationBeat = {
  rMs: number;
  status: "atypical_rhythm" | "outside_median_group" | "no_median_reference" | "local_search";
  reasons: Partial<Record<Boundary, string>>;
  before: Measurement;
  after: Measurement;
};

const statuses = {
  atypical_rhythm: "Auffälliger Schlag, NeuroKit2 beibehalten",
  outside_median_group: "Außerhalb der Median-Gruppe, NeuroKit2 beibehalten",
  no_median_reference: "Keine geeignete Median-Referenz",
  local_search: "Lokales Signal geprüft",
};

const reasons: Record<string, string> = {
  no_template_boundary: "Kein Startpunkt im Median",
  no_local_edge: "Keine eindeutige lokale Flanke. NeuroKit2 beibehalten.",
  original_close_to_local_edge: "NeuroKit2-Punkt liegt nahe an der lokalen Flanke.",
  would_conflict_with_other_wave_points: "Lokaler Punkt passt nicht zu den benachbarten Wellengrenzen.",
  local_edge: "Lokale Flanke aus dem Originalsignal verwendet.",
};

const pair = (before: number | null | undefined, after: number | null | undefined) => {
  const value = (ms: number | null | undefined) => ms == null ? "–" : ms.toLocaleString("de-DE");
  return before === after ? value(before) : `${value(before)} → ${value(after)}`;
};

export function DelineationComparison({ beats }: { beats: DelineationBeat[] }) {
  return (
    <details className="digital-rhythm">
      <summary>Wellengrenzen vor und nach der Anpassung</summary>
      <p className="muted">NeuroKit2 → lokale Schätzung. Grenzpositionen stehen in ms relativ zu R, Intervalle in ms. Ein einzelner Wert bedeutet unverändert.</p>
      <div className="median-table">
        <table>
          <thead><tr>
            <th scope="col">Schlag</th><th scope="col">Prüfung</th>
            {boundaries.map(([label, key]) => <th key={key} scope="col">{label}</th>)}
            {intervalLabels.map(([label, key]) => <th key={key} scope="col">{label}</th>)}
          </tr></thead>
          <tbody>{beats.map(({ rMs, status, reasons: why, before, after }, i) => <tr key={rMs}>
            <th scope="row">{i + 1}</th>
            <td>{statuses[status]}</td>
            {boundaries.map(([, key]) => <td key={key} title={reasons[why[key] ?? ""]}>
              {pair(before.boundariesMs[key], after.boundariesMs[key])}
            </td>)}
            {intervalLabels.map(([, key]) => <td key={key}>{pair(before.intervals[key], after.intervals[key])}</td>)}
          </tr>)}</tbody>
        </table>
      </div>
      <p className="muted">– bedeutet „Nicht bestimmbar“. Alle Angaben sind algorithmische Schätzungen.</p>
    </details>
  );
}
