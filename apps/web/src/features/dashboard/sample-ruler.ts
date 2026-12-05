export function sampleWindow(length: number, zoom: number, offset: number) {
  const count = Math.max(2, Math.floor((length - 1) / zoom) + 1);
  const maxOffset = Math.max(0, length - count);
  const first = Math.max(0, Math.min(offset, maxOffset));
  return { first, last: Math.min(length - 1, first + count - 1), maxOffset };
}

export function sampleAtX(x: number, firstX: number, spacing: number, first: number, last: number) {
  const index = first + Math.round((x - firstX) / spacing);
  return index < first || index > last ? null : index;
}

export function sampleReading(values: number[], index: number | null, startMs: number, stepMs: number) {
  if (index === null || values[index] === undefined) return null;
  return { timeMs: startMs + index * stepMs, voltageMv: values[index] };
}

export function sampleDelta(a: ReturnType<typeof sampleReading>, b: ReturnType<typeof sampleReading>) {
  return a && b ? { timeMs: b.timeMs - a.timeMs, voltageMv: b.voltageMv - a.voltageMv } : null;
}
