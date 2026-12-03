export type MeasuredBeatData = {
  startMs: number;
  stepMs: number;
  samplesMv: number[];
  intervals: { label: string; startMs: number; endMs: number; ms: number }[];
};

export function MeasuredBeat({ beat, lead }: { beat: MeasuredBeatData; lead?: string }) {
  // SVG coordinates are nominal paper millimetres in both directions.
  const x = (ms: number) => 4 + ms * 0.025;
  const width = Math.max(45, Math.ceil(x((beat.samplesMv.length - 1) * beat.stepMs) / 5) * 5 + 5);
  const top = 20 + Math.max(0, ...beat.samplesMv) * 10;
  const height = Math.ceil((top - Math.min(0, ...beat.samplesMv) * 10 + 3) / 5) * 5;

  return (
    <figure className="measured-beat">
      <figcaption>
        <strong>Messung am Einzelschlag</strong>
        <span className="muted">Ableitung {lead} · Ausschnitt ab {(beat.startMs / 1000).toLocaleString("de-DE")} s · 25 mm/s · 10 mm/mV</span>
      </figcaption>
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Gemessener Herzschlag mit PQ-, QRS- und QT-Messgrenzen">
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
        {beat.intervals.map(({ label, startMs, endMs, ms }, i) => {
          const start = x(startMs), end = x(endMs), y = 4 + i * 5;
          return (
            <g key={label}>
              <path d={`M${start} ${y - 0.7}v1.4 M${start} ${y}H${end} M${end} ${y - 0.7}v1.4`}
                fill="none" stroke="#075746" strokeWidth="0.2" />
              <path d={`M${start} ${y + 0.7}V${top} M${end} ${y + 0.7}V${top}`}
                fill="none" stroke="#075746" opacity="0.55" strokeWidth="0.12" strokeDasharray="0.4 0.4" />
              <text x={end + 0.8} y={y + 0.55} fontSize="1.7" fill="#075746">{label} {ms} ms</text>
            </g>
          );
        })}
      </svg>
    </figure>
  );
}
