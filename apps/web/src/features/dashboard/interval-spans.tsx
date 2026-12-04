export const intervalLabels = [
  ["P-Dauer", "p_duration_ms"], ["PQ", "pq_ms"], ["QRS", "qrs_ms"],
  ["T-Dauer", "t_duration_ms"], ["QT", "qt_ms"],
] as const;

export type IntervalKey = typeof intervalLabels[number][1];
export type IntervalValues = Partial<Record<IntervalKey, number | null>>;
export type IntervalSpan = { label: string; startMs: number; endMs: number; ms: number };

const styles: Record<string, { row: number; color: string }> = {
  "P-Dauer": { row: 0, color: "#0f766e" },
  PQ: { row: 1, color: "#0f766e" },
  QRS: { row: 0, color: "#a65718" },
  "T-Dauer": { row: 0, color: "#1d5e98" },
  QT: { row: 2, color: "#1d5e98" },
};

export function waveDurationLabel(letter: string, spans: IntervalSpan[]) {
  const label = { P: "P-Dauer", Pa: "P-Dauer", QRS: "QRS", T: "T-Dauer", Te: "T-Dauer" }[letter];
  const interval = spans.find((span) => span.label === label);
  return interval ? `${letter} ${interval.ms.toLocaleString("de-DE")} ms` : letter;
}

export function IntervalSpans({ spans, x, top, rowHeight }: {
  spans: IntervalSpan[];
  x: (ms: number) => number;
  top: number;
  rowHeight: number;
}) {
  const cap = rowHeight * 0.19;
  return spans.map(({ label, startMs, endMs, ms }) => {
    const style = styles[label];
    if (!style || !Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) return null;
    const start = x(startMs), end = x(endMs), y = top + rowHeight * style.row;
    const text = `${label} ${ms.toLocaleString("de-DE")} ms`;
    const fontSize = rowHeight * 0.37;
    return <g key={label} fill={style.color}>
      <title>{`${text} (geschätzt)`}</title>
      <path d={`M${start} ${y - cap}V${y}H${end}V${y - cap}`} fill="none"
        stroke={style.color} strokeWidth={rowHeight * 0.06} />
      {style.row > 0 && (
        <text x={(start + end) / 2} y={y + rowHeight * 0.55} textAnchor="middle"
          fontSize={fontSize} fontWeight="600" stroke="white" strokeWidth={fontSize * 0.25}
          paintOrder="stroke">{text}</text>
      )}
    </g>;
  });
}
