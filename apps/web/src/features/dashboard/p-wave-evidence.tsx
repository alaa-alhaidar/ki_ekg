const reasonLabels: Record<string, string> = {
  qrs_onset_not_assessed: "QRS-Beginn konnte nicht geprüft werden",
  missing_neurokit_onset: "NeuroKit meldet keinen QRS-Beginn",
  onset_outside_pre_r_window: "QRS-Kandidat außerhalb des Suchfensters",
  qrs_overlaps_p_wave: "NeuroKit-QRS-Kandidat liegt vor NeuroKits P-Ende",
  neurokit_multilead_disagreement: "QRS-Kandidat weicht von der Mehrkanal-Schätzung ab",
  no_multilead_consensus: "Ableitungen stimmen beim QRS-Beginn nicht überein",
  ambiguous_multilead_consensus: "Konkurrierende QRS-Beginne",
  insufficient_clean_leads: "Zu wenige geeignete Ableitungen für QRS",
  insufficient_lead_diversity: "Zu wenige unabhängige Ableitungen für QRS",
  invalid_rpeak: "R-Zacken-Position für QRS-Prüfung ungeeignet",
  insufficient_lead_support: "Zu wenig Mehrkanal-Evidenz für P",
  competing_p_waves: "Mehrere konkurrierende P-Kandidaten",
  p_peak_disagreement: "P-Gipfel zwischen Ableitungen uneinheitlich",
  window_unassessable: "P-Suchfenster zu kurz oder abgeschnitten",
  onset_disagreement: "P-Beginn zwischen Ableitungen uneinheitlich",
  onset_detected: "P-Beginn erkannt",
  insufficient_onset_agreement: "P-Beginn nicht ausreichend mehrkanalig gestützt",
  independent_median_unavailable: "Kein geeigneter Median aus anderen Schlägen",
  median_disagreement: "P-Beginn weicht von der Median-Schätzung ab",
  neurokit_p_onset_disagreement: "Signalbasierter P-Beginn weicht vom NeuroKit-P-Kandidaten ab",
  p_wave_overlaps_qrs: "P-Ende liegt am oder nach dem geprüften QRS-Beginn",
  pq_outside_measurement_window: "PQ außerhalb des geprüften Messfensters",
  supported: "Durch Signalprüfung gestützt",
  supported_by_leads_and_median: "Beginn durch Ableitungen und Median gestützt",
};

type PWaveBeat = {
  rMs: number;
  presence: "present" | "uncertain" | "unconfirmed";
  onsetMs: number | null;
  peakMs: number | null;
  offsetMs: number | null;
  onsetValidated: boolean;
  supportingLeads: string[];
  medianOnsetRelativeMs: number | null;
  reason: string;
  pqMs: number | null;
  pqReason: string;
};

export type PWaveReport = { beats: PWaveBeat[] };

const time = (ms: number | null) => ms === null ? "–" : `${ms.toLocaleString("de-DE")} ms`;
const reason = (key: string) => reasonLabels[key] ?? "Prüfung ohne eindeutiges Ergebnis";

export function PWaveEvidence({ report }: { report: PWaveReport }) {
  const { beats } = report;
  const presence = beats.filter((beat) => beat.presence === "present").length;
  const peak = beats.filter((beat) => beat.peakMs !== null).length;
  const onset = beats.filter((beat) => beat.onsetMs !== null).length;
  const validated = beats.filter((beat) => beat.onsetValidated).length;
  return (
    <details className="digital-rhythm">
      <summary>P-Wellen-Nachweis</summary>
      <p>{presence} von {beats.length} mit P-Wellen-Hinweis · {peak} Gipfel erkannt · {onset} Beginne erkannt · {validated} Beginne durch Signalprüfung gestützt</p>
      <p className="muted">Im II-Rhythmusstreifen stehen Pa, P und Pe für Beginn, Gipfel und Ende. Pa? kennzeichnet einen erkannten, aber unsicheren Beginn.</p>
      <p className="muted">Zeitpunkte beziehen sich auf den Aufnahmestart. Der unabhängige Median-Vergleich ist relativ zur jeweiligen R-Zacke angegeben.</p>
      <div className="median-table">
        <table>
          <thead><tr><th>R (s)</th><th>P-Welle</th><th>P-Beginn</th><th>P-Gipfel</th><th>P-Ende</th><th>Ableitungen</th><th>Median-Beginn</th><th>PQ je Schlag</th></tr></thead>
          <tbody>{beats.map((beat) => (
            <tr key={beat.rMs}>
              <th scope="row">{(beat.rMs / 1000).toLocaleString("de-DE")}</th>
              <td>{{ present: "Vorhanden (Signalhinweis)", uncertain: "Unsicher", unconfirmed: "Unbestätigt" }[beat.presence]}</td>
              <td>{time(beat.onsetMs)} · {reason(beat.reason)}</td>
              <td>{time(beat.peakMs)}</td>
              <td>{time(beat.offsetMs)}</td>
              <td>{beat.supportingLeads.join(", ") || "–"}</td>
              <td>{time(beat.medianOnsetRelativeMs)}</td>
              <td>{beat.pqMs === null ? `Unsicher · ${reason(beat.pqReason)}` : time(beat.pqMs)}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
      <p className="muted">Forschungsverfahren. Eine gestützte Signalgrenze ist kein klinisch bestätigter Messpunkt.</p>
    </details>
  );
}
