import { describe, expect, it } from "vitest";

import {
  RING_MAX_EVENTS,
  RING_PROPAGATION_SPEED,
  RING_REPEAT_PERIOD_MS,
  ringRadiusFor,
  selectRingEvents,
} from "./useEventRings.jsx";

describe("event ring sizing", () => {
  it("stays close to the marker dot even for the most important events", () => {
    // Regression: rings reached ~4.6 degrees, then 1.5 degrees, and
    // still read as giant radar sweeps. Marker dots are 0.24-0.46
    // degrees in radius; rings must stay within ~2x the dot width.
    expect(ringRadiusFor({ importance: 10 })).toBeLessThanOrEqual(0.9);
    expect(ringRadiusFor({ importance: 7 })).toBeLessThanOrEqual(0.8);
    expect(ringRadiusFor({ importance: 99 })).toBeLessThanOrEqual(0.9);
    expect(ringRadiusFor({})).toBeGreaterThan(0);
  });

  it("keeps roughly three concentric circles visible per marker", () => {
    // A ring lives for radius / speed seconds; a new one is emitted
    // every repeat period. Their ratio is the visible ring count.
    const visibleRings =
      ringRadiusFor({ importance: 10 }) /
      RING_PROPAGATION_SPEED /
      (RING_REPEAT_PERIOD_MS / 1000);
    expect(visibleRings).toBeGreaterThan(2.5);
    expect(visibleRings).toBeLessThanOrEqual(3.5);
  });
});

describe("ring event selection", () => {
  const at = (id, extra = {}) => ({ id, latitude: 1, longitude: 2, ...extra });

  it("caps simultaneous rings, arrivals first, then importance", () => {
    const events = [
      ...Array.from({ length: 20 }, (_, i) => at(`imp-${i}`, { importance: 7 + (i % 4) })),
      ...Array.from({ length: 5 }, (_, i) => at(`new-${i}`, { is_new_arrival: true })),
      at("cluster", { importance: 10, is_cluster: true }),
      at("aggregate", { importance: 10, is_country_aggregate: true }),
      at("low", { importance: 3 }),
      at("nowhere", { importance: 10, latitude: null }),
    ];
    const selected = selectRingEvents(events);
    expect(selected).toHaveLength(RING_MAX_EVENTS);
    expect(selected.slice(0, 5).every((e) => e.is_new_arrival)).toBe(true);
    expect(selected.map((e) => e.id)).not.toContain("cluster");
    expect(selected.map((e) => e.id)).not.toContain("aggregate");
    expect(selected.map((e) => e.id)).not.toContain("low");
    expect(selected.map((e) => e.id)).not.toContain("nowhere");
  });
});
