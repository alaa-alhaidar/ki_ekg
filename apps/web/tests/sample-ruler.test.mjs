import assert from "node:assert/strict";
import test from "node:test";
import { sampleAtX, sampleDelta, sampleReading, sampleWindow } from "../src/features/dashboard/sample-ruler.ts";

test("100 and 500 Hz use exact raw sample times and signed voltage differences", () => {
  for (const stepMs of [10, 2]) {
    const values = [0.2, 0.1, -0.3, -0.8];
    const pointA = sampleReading(values, 0, 100, stepMs);
    const pointB = sampleReading(values, 3, 100, stepMs);
    assert.deepEqual(pointA, { timeMs: 100, voltageMv: 0.2 });
    assert.deepEqual(pointB, { timeMs: 100 + 3 * stepMs, voltageMv: -0.8 });
    assert.deepEqual(sampleDelta(pointA, pointB), { timeMs: 3 * stepMs, voltageMv: -1 });
    assert.deepEqual(sampleDelta(pointB, pointA), { timeMs: -3 * stepMs, voltageMv: 1 });
    assert.equal(sampleDelta(null, pointB), null);
  }
});

test("zoom and panning preserve sample identity, including on another lead", () => {
  const normal = sampleWindow(101, 1, 0);
  const zoomed = sampleWindow(101, 4, 20);
  assert.deepEqual(zoomed, { first: 20, last: 45, maxOffset: 75 });
  const atDefaultZoom = sampleAtX(23.17, 7, 0.5, normal.first, normal.last);
  const atZoom = sampleAtX(31.3, 7, 2, zoomed.first, zoomed.last);
  assert.equal(atDefaultZoom, 32);
  assert.equal(atZoom, 32);
  assert.equal(sampleAtX(4, 7, 2, zoomed.first, zoomed.last), null);
  const leadII = sampleReading(Array.from({ length: 101 }, (_, i) => i / 100), atZoom, 500, 2);
  const leadV1 = sampleReading(Array.from({ length: 101 }, (_, i) => -i / 100), atZoom, 500, 2);
  assert.equal(leadII.timeMs, leadV1.timeMs);
  assert.equal(leadII.voltageMv, -leadV1.voltageMv);
});
