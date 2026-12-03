export type MeasuredBeatData = {
  startMs: number;
  stepMs: number;
  rPeakMs?: number;
  samplesMv: number[];
  intervals: { label: string; startMs: number; endMs: number; ms: number }[];
};

export function MeasuredBeat({ beat, lead }: { beat: MeasuredBeatData; lead?: string }) {
  // SVG coordinates are nominal paper millimetres in both directions.
  const span = (beat.samplesMv.length - 1) * beat.stepMs * 0.025;
  const width = Math.max(55, Math.ceil((span + 38) / 5) * 5);
  const x = (ms: number) => (width - span) / 2 + ms * 0.025;
  const top = 10 + Math.max(0, ...beat.samplesMv) * 10;
  const waveformBottom = top - Math.min(0, ...beat.samplesMv) * 10;
  const scaleY = 5 * Math.ceil(top / 5);
  const scaleX = width - 15;
  const height = Math.ceil((waveformBottom + 5) / 5) * 5;
  const points = beat.intervals.flatMap(({ label, startMs, endMs }) => {
    if (label === "PQ") return [{ ms: startMs, letter: "P", description: "P-Beginn" }];
    if (label === "QT") return [{ ms: endMs, letter: "T", description: "T-Ende" }];
    return [];
  });
  if (beat.rPeakMs !== undefined) points.push({ ms: beat.rPeakMs, letter: "R", description: "R-Zacke" });
  const hasIntervals = beat.intervals.length > 0;

  return (
    <figure className="measured-beat">
      <figcaption>
        <strong>{hasIntervals ? "Messung am Einzelschlag" : "EKG-Einzelschlag"}</strong>
        <span className="muted">Ableitung {lead} · Ausschnitt ab {(beat.startMs / 1000).toLocaleString("de-DE")} s · 25 mm/s · 10 mm/mV</span>
      </figcaption>
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="EKG-Einzelschlag mit Buchstabenmarkierungen">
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
        <polyline fill="none" stroke="#191919" strokeWidth="0.2" points={beat.samplesMv.map(
          (sample, i) => `${x(i * beat.stepMs)},${top - sample * 10}`
        ).join(" ")} />
        {points.map(({ ms, letter, description }) => {
          const sample = beat.samplesMv[Math.round(ms / beat.stepMs)];
          if (sample === undefined) return null;
          return (
            <text key={letter} x={x(ms)} y={top - sample * 10 - 1.5} textAnchor="middle"
              fontSize="2" fontWeight="bold" fill="#075746" stroke="#fff" strokeWidth="0.35" paintOrder="stroke">
              <title>{description}</title>{letter}
            </text>
          );
        })}
        <g transform={`translate(${scaleX} ${scaleY})`} fill="#191919" fontSize="1.45">
          <path d="M0 -10V0H5 M-0.65 -10h1.3 M5 -0.65v1.3" fill="none" stroke="#191919" strokeWidth="0.2" />
          <text x="0" y="-11">10 mm / 1 mV</text>
          <text x="0" y="2.2">5 mm / 200 ms</text>
        </g>
      </svg>
    </figure>
  );
}
