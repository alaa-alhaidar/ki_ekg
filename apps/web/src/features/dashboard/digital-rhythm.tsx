const beatLabels = {
  possible_pvc: "V? · VES-Verdacht",
  possible_pac: "S? · SVES-Verdacht",
  premature_uncertain: "E? · Vorzeitig, Ursprung unklar",
  atypical_qrs: "? · Abweichende QRS-Form",
  unremarkable: "Ähnlich zu Nachbarschlägen",
  uncertain: "Nicht eindeutig beurteilbar",
};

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
  rateFlag: "slow" | "fast" | "neither";
  atrialPattern: "sinus_compatible" | "possible_af" | "undetermined";
  pSupportedBeats: number;
  pAssessableBeats: number;
  patterns: { kind: "bigeminy" | "trigeminy"; startMs: number; endMs: number }[];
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
    kind: keyof typeof beatLabels;
  }[];
};

const number = (value: number | null) => value === null ? "–" : value.toLocaleString("de-DE");

export function DigitalRhythm({ report }: { report: RhythmReport }) {
  const regularity = {
    regular: "Regelmäßige RR-Abstände",
    irregular: "Unregelmäßige RR-Abstände",
    undetermined: "Regelmäßigkeit unklar",
  }[report.regularity];
  const rate = {
    slow: "Bradykarder Frequenzbereich",
    fast: "Tachykarder Frequenzbereich",
    neither: "",
  }[report.rateFlag];
  const atrial = {
    sinus_compatible: "P-Wellen-Muster mit Sinusrhythmus vereinbar",
    possible_af: "Verdacht auf Vorhofflimmern · EKG visuell prüfen",
    undetermined: "Vorhofrhythmus unklar",
  }[report.atrialPattern];
  const flags = (["possible_pvc", "possible_pac", "premature_uncertain", "atypical_qrs"] as const)
    .map((kind) => ({ kind, count: report.beats.filter((beat) => beat.kind === kind).length }))
    .filter(({ count }) => count > 0);

  return (
    <section className="digital-rhythm" aria-labelledby="digital-rhythm-heading">
      <h3 id="digital-rhythm-heading">Rhythmusanalyse</h3>
      <p>{[regularity, rate, atrial].filter(Boolean).join(" · ")}</p>
      <p className="muted">P-Wellen-Hinweis in {report.pSupportedBeats} von {report.pAssessableBeats} prüfbaren Schlägen. Forschungsprototyp · Auffälligkeiten visuell prüfen.</p>
      {flags.length > 0 && (
        <p>{flags.map(({ kind, count }) => `${beatLabels[kind]} (${count})`).join(" · ")}</p>
      )}
      {report.patterns.map(({ kind, startMs, endMs }) => (
        <p key={`${kind}-${startMs}`}>{kind === "bigeminy" ? "Bigeminus-" : "Trigeminus-"}Musterverdacht, {number(startMs / 1000)}–{number(endMs / 1000)} s</p>
      ))}
      <details>
        <summary>Rhythmus pro Schlag</summary>
        <div className="median-table">
          <table>
            <thead>
              <tr><th scope="col">R (s)</th><th scope="col">RR davor / danach (ms)</th><th scope="col">Vorzeitigkeit (%)</th><th scope="col">QRS-Form</th><th scope="col">P-Welle</th><th scope="col">Beurteilung</th></tr>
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
                <td>{beatLabels[beat.kind]}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </details>
    </section>
  );
}
