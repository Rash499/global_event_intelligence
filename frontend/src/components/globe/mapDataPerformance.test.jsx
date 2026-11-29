import { describe, expect, it } from "vitest";

import { makeEvent } from "../../test/factories";
import { clusterMapPoints } from "./mapClustering.jsx";
import { normalizeMapPoint } from "./mapPoints.jsx";

/**
 * Performance smoke tests for map data preparation (Phase 3).
 * Tripwires with generous bounds — they catch pathological
 * regressions (e.g. quadratic clustering), not benchmark noise.
 */
describe("map data preparation performance", () => {
  it("normalizes and clusters 5000 events well within budget", () => {
    const events = Array.from({ length: 5000 }, (_, index) =>
      makeEvent({
        id: index + 1,
        latitude: -55 + (index % 120),
        longitude: -170 + (index % 340),
        severity: 2 + (index % 8),
        importance: 1 + (index % 10),
      }),
    );

    const started = performance.now();
    const points = events.map(normalizeMapPoint).filter(Boolean);
    const clusters = clusterMapPoints(points);
    const elapsed = performance.now() - started;

    expect(points).toHaveLength(5000);
    expect(clusters.length).toBeGreaterThan(0);
    expect(clusters.length).toBeLessThanOrEqual(5000);
    expect(elapsed).toBeLessThan(5000);
  });

  it("clustering drops points without finite coordinates instead of plotting them", () => {
    const points = [
      makeEvent({ id: 1, latitude: Number.NaN, longitude: 10 }),
      makeEvent({ id: 2, latitude: 35.6, longitude: 139.7 }),
      makeEvent({ id: 3, latitude: 35.6, longitude: undefined }),
    ].map(normalizeMapPoint);

    const clustered = clusterMapPoints(points);

    expect(clustered).toHaveLength(1);
    expect(clustered[0].id).toBe(2);
  });

  it("normalization coerces missing scores to null, never to zero", () => {
    const point = normalizeMapPoint(
      makeEvent({ id: 9, severity: undefined, importance: undefined, confidence: undefined }),
    );

    expect(point.severity).toBeNull();
    expect(point.importance).toBeNull();
    expect(point.confidence).toBeNull();
  });
});
