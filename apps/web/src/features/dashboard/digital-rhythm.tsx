const shapeLabels = {
  similar: "Ähnlich",
  different: "Abweichend",
  uncertain: "Unklar",
};

const pLabels = {
  present: "Hinweis",
  unconfirmed: "Unbestätigt",
  unassessable: "Nicht beurteilbar",
};

export type RhythmReport = {
  regularity: "regular" | "irregular" | "undetermined";
  pSupportedBeats: number;
  pAssessableBeats: number;
  beats: {
    rMs: number;
    rrBeforeMs: number | null;
    rrAfterMs: number | null;
    prematurityPct: number | null;
    shape: keyof typeof shapeLabels;
    discordantLeads?: string[];
    previousSimilarity: number | null;
    nextSimilarity: number | null;
    pEvidence: keyof typeof pLabels;
  }[];
};

const number = (value: number | null) => value === null ? "–" : value.toLocaleString("de-DE");

export function DigitalRhythm({ report }: { report: RhythmReport }) {
  const regularity = {
    regular: "Regelmäßige RR-Abstände",
    irregular: "Unregelmäßige RR-Abstände",
    undetermined: "Regelmäßigkeit unklar",
  }[report.regularity];
  return (
    <section className="digital-rhythm" aria-labelledby="digital-rhythm-heading">
      <h3 id="digital-rhythm-heading">Rhythmusanalyse</h3>
      <p>{regularity}</p>
      <p className="muted">P-Wellen-Hinweis in {report.pSupportedBeats} von {report.pAssessableBeats} prüfbaren Schlägen. Ein Stern an der Kurve markiert einen Schlag zur Sichtprüfung.</p>
      <details>
        <summary>Rhythmus pro Schlag</summary>
        <div className="median-table">
          <table>
            <thead>
              <tr><th scope="col">R (s)</th><th scope="col">RR davor / danach (ms)</th><th scope="col">Vorzeitigkeit (%)</th><th scope="col">QRS-Form</th><th scope="col">P-Welle</th></tr>
            </thead>
            <tbody>{report.beats.map((beat) => (
              <tr key={beat.rMs}>
                <th scope="row">{number(beat.rMs / 1000)}</th>
                <td>{number(beat.rrBeforeMs)} / {number(beat.rrAfterMs)}</td>
                <td>{number(beat.prematurityPct)}</td>
                <td>{shapeLabels[beat.shape]}{beat.previousSimilarity !== null || beat.nextSimilarity !== null
                  ? ` (${number(beat.previousSimilarity)} / ${number(beat.nextSimilarity)})` : ""}
                  {!!beat.discordantLeads?.length && <div>Formabweichung in {beat.discordantLeads.join(", ")}</div>}
                </td>
                <td>{pLabels[beat.pEvidence]}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </details>
    </section>
  );
}
