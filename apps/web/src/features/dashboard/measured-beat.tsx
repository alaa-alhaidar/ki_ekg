export type MeasuredBeatData = {
  startMs: number;
  stepMs: number;
  samplesMv: number[];
  intervals: { label: string; startMs: number; endMs: number; ms: number }[];
};

export function MeasuredBeat({ beat, lead }: { beat: MeasuredBeatData; lead?: string }) {
  // SVG coordinates are nominal paper millimetres in both directions.
  const span = (beat.samplesMv.length - 1) * beat.stepMs * 0.025;
  const width = Math.max(55, Math.ceil((span + 32) / 5) * 5);
  const x = (ms: number) => (width - span) / 2 + ms * 0.025;
  const top = 22 + Math.max(0, ...beat.samplesMv) * 10;
  const height = Math.ceil((top - Math.min(0, ...beat.samplesMv) * 10 + 14) / 5) * 5;
  const points = beat.intervals.flatMap(({ label, startMs, endMs }) => {
    if (label === "PQ") return [{ ms: startMs, label: "P-Beginn" }];
    if (label === "QRS") return [{ ms: startMs, label: "QRS-Beginn" }, { ms: endMs, label: "QRS-Ende" }];
    return [{ ms: endMs, label: "T-Ende" }];
  });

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
              <text x={end + 0.8} y={y + 0.55} fontSize="1.7" fill="#075746">{label} {ms} ms</text>
            </g>
          );
        })}
        {points.map(({ ms, label }, i) => {
          const sample = beat.samplesMv[Math.round(ms / beat.stepMs)];
          if (sample === undefined) return null;
          const px = x(ms), py = top - sample * 10;
          const labelY = py + (i % 2 ? 3 : -2);
          return (
            <g key={label} fill="#075746">
              <circle cx={px} cy={py} r="0.38" />
              <path d={`M${px} ${py}l1 ${labelY - py}`} stroke="#075746" strokeWidth="0.14" />
              <text x={px + 1.3} y={labelY} fontSize="1.55" stroke="#fff" strokeWidth="0.35" paintOrder="stroke">{label}</text>
            </g>
          );
        })}
        <g transform={`translate(${width - 13} ${height - 4})`} fill="#191919" fontSize="1.45">
          <path d="M0 -10V0H5 M-0.65 -10h1.3 M5 -0.65v1.3" fill="none" stroke="#191919" strokeWidth="0.2" />
          <text x="-0.8" y="-5" textAnchor="end">10 mm / 1 mV</text>
          <text x="2.5" y="2.2" textAnchor="middle">5 mm / 200 ms</text>
        </g>
      </svg>
    </figure>
  );
}
